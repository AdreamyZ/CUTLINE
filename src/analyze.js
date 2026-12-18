/* Offline waveform, spectrogram and musical onset suggestions. Classic script.
   Input is the decoded project AudioBuffer; seconds always refer to that exact buffer. */
(() => {
  'use strict';

  // This function is also serialized into a self-contained Worker by the wrapper below.
  async function analyze(x, sr, duration, progress, cooperative) {
    const {max, min, abs, round, floor, ceil, sqrt, exp, log, PI} = Math;
    const wait = () => new Promise(resolve => setTimeout(resolve, 0));
    const clip = x => min(1, max(0, x));
    const meanTable = data => {
      const sum = new Float64Array(data.length + 1);
      for (let i = 0; i < data.length; i++) sum[i + 1] = sum[i] + data[i];
      return (a,b) => {
        a = max(0, round(a)); b = min(data.length, round(b));
        return b > a ? (sum[b]-sum[a])/(b-a) : 0;
      };
    };
    const quantile = (sorted, p) => sorted[floor(p * (sorted.length - 1))] || 0;
    const bin = max(1, round(sr / 200));
    const peakRate = sr / bin;
    const peaks = new Float32Array(ceil(x.length / bin));
    for (let i = 0; i < peaks.length; i++) {
      const a = i * bin, b = min(a + bin, x.length);
      let peak = 0, sum = 0;
      for (let j = a; j < b; j++) {
        const v = x[j];
        peak = max(peak, abs(v));
        sum += v*v;
      }
      // Keep percussive attacks and sustained notes distinct, including on mastered tracks.
      peaks[i] = .68 * peak + .32 * sqrt(sum/(b-a));
    }
    let sorted = peaks.slice().sort();
    const ref = max(.00001, quantile(sorted, .998), .55 * sorted[sorted.length-1]);
    for (let i = 0; i < peaks.length; i++) peaks[i] = clip((peaks[i]/ref) ** .76);
    progress(.08);
    if (cooperative) await wait();

    // Short-time Fourier transform at ~100 fps, 43 ms Hann window at 24 kHz.
    const n = sr > 34000 ? 2048 : sr >= 16000 ? 1024 : 512;
    const half = n >> 1, hop = max(1, round(sr/100)), specRate = sr / hop;
    const frames = ceil(x.length / hop), bands = 72;
    const spec = new Uint8Array(frames * bands);
    const bass = new Float32Array(frames), high = new Float32Array(frames);
    const energy = new Float32Array(frames), flux = new Float32Array(frames);
    const powers = new Float32Array(bands), edges = new Int32Array(bands+1);
    const c = new Float32Array(half), s = new Float32Array(half);
    const win = new Float32Array(n), rev = new Int32Array(n);
    const r = new Float32Array(n), im = new Float32Array(n);
    const lags = [new Float32Array(half),new Float32Array(half)];
    for (let i = 0; i < n; i++) {
      rev[i] = (rev[i>>1] >> 1) + (i & 1) * half;
      win[i] = (.5 - .5 * Math.cos(2*PI*i/n)) * 4 / n / ref;
    }
    for (let k = 0; k < half; k++) {
      c[k] = Math.cos(-2*PI*k/n); s[k] = Math.sin(-2*PI*k/n);
    }
    // Monotonic quasi-log bands; at least one physical bin per band.
    edges[0] = 1;
    for (let b = 1; b <= bands; b++)
      edges[b] = max(edges[b-1]+1, round(1+(half-1)*(exp(3.8*b/bands)-1)/(exp(3.8)-1)));
    const lowCut = max(2,round(145*n/sr)), highCut = round(2200*n/sr);
    let stamp = performance.now();
    function pair(j) {
      const start = j*hop-half;
      for (let t=0; t<n; t++) {
        const at = start+t;
        r[rev[t]] = at >= 0 && at < x.length ? x[at]*win[t] : 0;
        im[rev[t]] = at+hop >= 0 && at+hop < x.length ? x[at+hop]*win[t] : 0;
      }
      for (let h = 1; h < n; h <<= 1) {
        const step = half / h;
        for (let p = 0; p < n; p += 2*h) {
          for (let a = p, k = 0; a < p+h; a++, k += step) {
            const b = a + h;
            const xr = c[k]*r[b] - s[k]*im[b], xi = c[k]*im[b] + s[k]*r[b];
            r[b] = r[a] - xr; im[b] = im[a] - xi;
            r[a] += xr; im[a] += xi;
          }
        }
      }
    }
    function measure(j,sign) {
      powers.fill(0);
      const lag = lags[j & 1];
      let e = 0, lo = 0, hi = 0, onset = 0, b = 0;
      for (let k = 1; k < half; k++) {
        if (k >= edges[b+1]) b++;
        // Real-valued frames A and B are paired as A + iB before the FFT.
        // Recover their positive-frequency powers by conjugate symmetry.
        const mirror = n-k;
        const u = r[k] + sign * r[mirror];
        const q = im[k] - sign * im[mirror];
        const p = (u*u+q*q)*.25;
        e += p;
        if (k < lowCut) lo += p;
        if (k > highCut) hi += p;
        powers[b] = max(powers[b],p);
        // Positive spectral flux, compressed to keep quieter attacks audible.
        const v = log(1+900*sqrt(p));
        onset += max(0, v-lag[k]);
        lag[k] = v;
      }
      for (b = 0; b < bands; b++) {
        // Roughly -84 dB to -10 dB with a gentle high-frequency lift.
        const val = (84 + 4.342945 * log(powers[b]+1e-12) + 10*b/bands)/74;
        spec[j*bands+b] = round(255 * clip(val));
      }
      energy[j] = sqrt(e);
      high[j] = sqrt(hi);
      bass[j] = sqrt(lo);
      flux[j] = j > 1 ? onset / half : 0;
    }
    for (let j=0; j<frames; j+=2) {
      pair(j);
      measure(j,1);
      if (j+1 < frames) measure(j+1,-1);
      if ((j & 127) === 0 && performance.now()-stamp > (cooperative ? 12 : 50)) {
        progress(.08+.69*j/frames);
        if (cooperative) await wait();
        stamp = performance.now();
      }
    }
    progress(.78);
    if (cooperative) await wait();
    const result = {peaks, peakRate, spec, bands, specRate, beats:[], bpm:0, candidates:[]};
    if (!x.length || !duration || duration < .3) return result;
    sorted = flux.slice().sort();
    const upper = quantile(sorted,.99);
    const threshold = max(.006, upper*.016);
    const E = meanTable(energy), L = meanTable(bass), H = meanTable(high), F = meanTable(flux);
    const scale = specRate;
    const pulse = new Float32Array(frames);
    const norm = new Float32Array(frames);
    let salient = 0;
    for (let i = 0; i < frames; i++) {
      if (flux[i] < .006) continue;
      if (flux[i] > flux[i-1] && flux[i] >= flux[i+1] && flux[i] > 1.55 * F(i-scale,i+scale)) salient++;
      const env = F(i-2*scale,i+2*scale);
      const local = F(i-.14*scale,i+.14*scale);
      norm[i] = min(6, max(0, flux[i]-.8*local) / max(threshold,env*.6 + .042*upper));
    }
    for (let i = 1; i < frames-1; i++) pulse[i] = .25*(norm[i-1]+2*norm[i]+norm[i+1]);
    // Fit a dominant pulse, scoring several harmonics to reduce double-time errors.
    const minLag = floor(60*scale/184), maxLag = ceil(60*scale/56);
    const lagLimit = min(maxLag*6+5, floor(frames/2));
    const corr = new Float32Array(lagLimit+1);
    const mean = meanTable(pulse)(0,frames);
    const centered = pulse.map(v=>v-mean);
    let power = 0;
    for (let i=0;i<frames;i++) power += centered[i]*centered[i];
    if (power > .02 && duration >= 4 && salient >= min(18, duration*.6)) {
      for (let lag = minLag-2; lag <= lagLimit; lag++) {
        let v = 0;
        for (let i=lag;i<frames;i++) v += centered[i]*centered[i-lag];
        corr[lag] = v/power;
        if (cooperative && (lag & 63)===0 && performance.now()-stamp>12) {await wait();stamp=performance.now()}
      }
      const ac = lag => {
        let a = floor(lag);
        if (a <= 0 || a >= lagLimit) return 0;
        return (corr[a]+(corr[a+1]-corr[a])*(lag-a))*(1+.4*lag/frames);
      };
      let best = 0, period = 0;
      for (let j = minLag*32; j <= maxLag*32; j++) {
        const d = j/32;
        const weight = exp(-.5*(log(60*scale/d/108)/.59)**2);
        const strength = ac(d) + .74*ac(2*d)+.28*ac(3*d)+.52*ac(4*d)+.17*ac(6*d);
        // Reject a missing fundamental and an obvious half-tempo pick.
        const missing = ac(d) < .25*ac(d*2);
        const halfTime = ac(d*.5)>.80*ac(d) && ac(d*.5)>.65;
        const value = strength * weight * (missing ? .6 : 1) * (halfTime ? .55 : 1);
        if (value > best) { best=value; period=d }
      }
      if (best > .16 && period > 0) {
        result.bpm = round(600 * scale / period)/10;
        // Dynamic beat tracking lets the onset nearest each expected beat shift a little.
        const score = new Float32Array(frames), prev = new Int32Array(frames);
        let last = 0;
        for (let i = 0; i < frames; i++) {
          let val = 0, parent = -1;
          for (let d=round(period*.79); d<=min(i,period*1.23); d++) {
            const q = score[i-d] - 68*(d/period-1)**2;
            if(q>val){val=q; parent=i-d}
          }
          score[i] = val + pulse[i] + .09;
          prev[i] = parent;
          if(score[i]>score[last]) last=i;
        }
        for (let j=last;j>=0;j=prev[j]) result.beats.push(j/scale);
        result.beats.reverse();
        result.beats = result.beats.filter(t=>E(t*scale-20,t*scale+20)>.0004);
      }
    }
    progress(.91);
    if (cooperative) await wait();

    // Rate transient clarity, contrast across phrases and agreement with the pulse.
    const possible = [];
    const beats = result.beats;
    let beat = 0;
    const accent = new Float64Array(4);
    for (let i=0;i<beats.length;i++) {
      const j = round(beats[i]*scale);
      accent[i%4] += pulse[j] + 2 * L(j,j+12);
    }
    const phase = accent.indexOf(max(...accent));
    for (let j=2;j<frames-2;j++) {
      const t = j / scale;
      if (t < .28 || duration-t < .35 || flux[j] < threshold ||
          norm[j] < .28 || flux[j] <= flux[j-1] || flux[j] < flux[j+1]) continue;
      // For unmetered audio, only offer distinct attacks above the local noise floor.
      if (!beats.length && flux[j] < 1.55 * F(j-scale, j+scale)) continue;
      const before = E(j-42,j-4), after = E(j+2,j+35);
      const peak = E(j,j+9);
      if(peak < .002) continue;
      const rise = clip((after-before)/(.01+max(after,before)));
      const change = abs(after-before)/(.01+max(after,before));
      const tone = (source,a,b) => source(a,b)/(.01+E(a,b));
      const lowRise = tone(L,j,j+16) - tone(L,j-40,j-3);
      const hfRise = tone(H,j,j+20) - tone(H,j-38,j-3);
      const shift = clip(abs(lowRise)+1.55*abs(hfRise));
      const contrast = clip((rise*.55+change*.45)*.9+shift*.6);
      const strength = clip(.56 * norm[j]/5 + .44 * flux[j]/max(.00001,upper));
      if(strength < .064 && contrast < .3) continue;
      while(beat+1<beats.length && abs(beats[beat+1]-t)<abs(beats[beat]-t)) beat++;
      const near = beats.length ? exp(-(((beats[beat]-t)/.066)**2)) : 0;
      const metric = ((beat+4-phase)%4===0 ? 1 : (beat+4-phase)%2===0 ? .6 : .2);
      const beatScore = near*(.60+.4*metric);
      const score = clip(.10 + .45*strength + .30*contrast + .19*beatScore);
      let reason;
      if (rise>.64 && before<.05) reason='停顿后重新起音';
      else if (rise>.45 && hfRise>.075) reason='音色变亮，力度上扬';
      else if (lowRise>.21 && L(j,j+12)>.065) reason='低频重音进入';
      else if (rise>.45) reason='音量明显抬升';
      else if (shift>.31) reason='前后音色变化明显';
      else if (after<before*.58) reason='重音后力度回落';
      else if (near>.62 && strength>.56) reason='强起音与节拍重合';
      else if (near>.64) reason='清晰的节拍起点';
      else if (hfRise>.06) reason='高频起音突出';
      else reason='局部起音明显';
      possible.push({time:t,score,reason});
    }
    // Non-maximum suppression favors the most meaningful event within a short window.
    const radius = result.bpm ? min(1.65,max(1.32,120/result.bpm + .045)) : 1.48;
    const taken = new Uint8Array(frames);
    possible.sort((a,b)=>b.score-a.score);
    for (const event of possible) {
      const j = round(event.time * scale);
      if (taken[j]) continue;
      const r = round(radius * scale);
      taken.fill(1, max(0,j-r), j+r+1);
      result.candidates.push({time:round(event.time*10000)/10000,score:round(event.score*1000)/1000,reason:event.reason});
    }
    result.candidates.sort((a,b)=>a.time-b.time);
    return result;
  }

  window.analyzeMusic = async function analyzeMusic(buffer, progress = () => {}) {
    // Never transfer or mutate the user's Web Audio channel data.
    progress(0);
    const rate = buffer.sampleRate;
    const decimation = Math.max(1, Math.floor(rate / 21000));
    const sr = rate / decimation;
    const left = buffer.getChannelData(0);
    const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
    const n = buffer.length;
    const out = new Float32Array(Math.ceil(n / decimation));
    let l=0, r=0, lr=0;
    for (let i=0; i<n; i+=79) {
      l += left[i]**2; r += right[i]**2; lr += (left[i]+right[i])**2;
    }
    // Preserve anti-phase stereo transients rather than canceling the entire song.
    const a = lr < .045*(l+r) && r>l ? right : left;
    const b = lr < .045*(l+r) ? a : right;
    if (decimation === 2) {
      for (let i=0, j=0;i+1<n;i+=2,j++) out[j]=.25*(a[i]+a[i+1]+b[i]+b[i+1]);
      if(n%2) out[out.length-1]=.5*(a[n-1]+b[n-1]);
    } else if (decimation===1) {
      for (let i=0; i<n; i++) out[i]=.5*(a[i]+b[i]);
    } else {
      for (let j=0,i=0; i<n; j++) {
        let sum=0;
        const end=Math.min(n,i+decimation), count=end-i;
        for (;i<end;i++) sum+=a[i]+b[i];
        out[j]=.5*sum/count;
      }
    }
    progress(.03);
    const duration = buffer.duration;
    let worker, url, result;
    try {
      const code = 'const run='+analyze.toString()+';self.onmessage=async({data})=>{try{const ret=await run(data.x,data.sr,data.duration,p=>postMessage(p),false);postMessage(ret,[ret.peaks.buffer,ret.spec.buffer]);}catch(e){postMessage({error:String(e)})}}';
      url = URL.createObjectURL(new Blob([code],{type:'application/javascript'}));
      worker = new Worker(url);
      result = await new Promise((resolve,reject)=>{
        worker.onmessage = ({data}) => {
          if (typeof data==='number') { progress(data); return; }
          if (data.error) reject(new Error(data.error)); else resolve(data);
        };
        worker.onerror = e => {e.preventDefault();reject(new Error(e.message||'Worker unavailable'))};
        worker.postMessage({x:out,sr,duration});
      });
    } catch(err) {
      // Some embedded file viewers disallow Blob workers.
      result = await analyze(out,sr,duration,progress,true);
    } finally {
      if(worker) worker.terminate();
      if(url) URL.revokeObjectURL(url);
    }
    progress(1);
    return result;
  };
})();
