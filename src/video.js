/* Offline storyboard export. Requires the bundled Mp4Muxer and WebMMuxer. */
(() => {
  'use strict';

  const usec = (n, rate) => Math.round((n * 1_000_000) / rate);
  const yieldUI = () => window.scheduler?.yield
    ? window.scheduler.yield()
    : new Promise(resolve => setTimeout(resolve, 0));
  function check(signal) {
    if (signal?.aborted) throw new DOMException('已取消视频导出', 'AbortError');
  }

  // Await a browser codec without keeping a cancelled exporter alive indefinitely.
  async function until(promise, signal, timeout = 60000) {
    let timer, abort;
    const guard = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('浏览器编码器响应超时')), timeout);
      abort = () => reject(new DOMException('已取消视频导出', 'AbortError'));
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
    });
    try {
      return await Promise.race([promise, guard]);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  // A bounded input queue keeps canvas frames from filling GPU or system memory.
  async function drain(encoder, limit, signal) {
    if (encoder.encodeQueueSize < limit) return;
    let advance;
    const pending = new Promise(resolve => { advance = resolve; });
    encoder.addEventListener('dequeue', advance, { once: true });
    try {
      await until(pending, signal, 15000);
    } finally {
      encoder.removeEventListener('dequeue', advance);
    }
  }

  function encodingOptions({width, height, fps, buffer}, mp4) {
    const sampleRate = mp4 && buffer.sampleRate === 44100 ? 44100 : 48000;
    const numberOfChannels = Math.min(2, buffer.numberOfChannels);
    const video = {
      codec: mp4 ? (height > 720 && fps > 30 ? 'avc1.42002a' : 'avc1.420028') : 'vp8',
      width, height, framerate: fps,
      bitrate: Math.round((height > 720 ? 6100000 : 3400000) * (fps > 30 ? 1.28 : 1)),
      latencyMode: 'quality',
      ...(mp4 ? { avc: { format: 'avc' } } : {})
    };
    const audio = {
      codec: mp4 ? 'mp4a.40.2' : 'opus', sampleRate, numberOfChannels,
      bitrate: numberOfChannels === 2 ? 192000 : 96000
    };
    return {video, audio};
  }

  class DrawingError extends Error {}

  async function encode(settings, mp4) {
    const {buffer, start, end, fps, width, height, draw, progress = () => {}, signal} = settings;
    const {video, audio} = encodingOptions(settings, mp4);
    const {numberOfChannels, sampleRate} = audio;
    const trackFrames = end - start;
    const totalSamples = Math.round(trackFrames * sampleRate / fps);
    const ext = mp4 ? 'mp4' : 'webm';
    const lib = mp4 ? window.Mp4Muxer : window.WebMMuxer;
    if (!lib) throw new Error('缺少 ' + ext.toUpperCase() + ' 封装模块');
    const configs = await until(Promise.all([
      VideoEncoder.isConfigSupported(video), AudioEncoder.isConfigSupported(audio)
    ]), signal);
    if (!configs.every(c => c.supported)) throw new Error('浏览器不支持 ' + ext.toUpperCase() + ' 编码');
    check(signal);

    // The audio and video both use the range's first frame as their time origin.
    // Keep ordinary stereo files in place. Only resample/downmix when necessary.
    let pcm = buffer;
    let offset = Math.round(start * buffer.sampleRate / fps);
    if (buffer.sampleRate !== sampleRate || buffer.numberOfChannels !== numberOfChannels) {
      progress(.01, '正在转换音频采样率');
      const context = new OfflineAudioContext(numberOfChannels, totalSamples, sampleRate);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(0, offset / buffer.sampleRate);
      pcm = await until(context.startRendering(), signal);
      offset = 0;
    }
    check(signal);
    const planes = Array.from({length: numberOfChannels}, (_, c) => pcm.getChannelData(c));
    const target = new lib.ArrayBufferTarget();
    const muxer = new lib.Muxer({
      target,
      video: {codec: mp4 ? 'avc' : 'V_VP8', width, height, frameRate: fps},
      audio: {codec: mp4 ? 'aac' : 'A_OPUS', sampleRate, numberOfChannels},
      ...(mp4 ? { fastStart: {
        expectedVideoChunks: trackFrames,
        expectedAudioChunks: Math.ceil(totalSamples / 1024) + 8
      }} : {})
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', {alpha: false});
    if (!ctx) throw new Error('无法创建视频画布');
    let failure, videoEncoder, audioEncoder;
    let videoCount = 0, audioCount = 0, sample = 0;
    let lastYield = performance.now(), lastReport = 0;
    const error = err => { failure ??= err; };
    const validate = () => {
      check(signal);
      if (failure) throw failure;
    };
    try {
      videoEncoder = new VideoEncoder({
        error,
        output(chunk, meta) {
          try {
            // H.264 Baseline and VP8 both deliver frames in presentation order.
            const time = usec(videoCount, fps);
            if (Math.abs(time - chunk.timestamp) > 2) throw new Error('编码器输出了不连续的视频帧');
            muxer.addVideoChunk(chunk, meta, time);
            videoCount++;
          } catch (e) { error(e); }
        }
      });
      audioEncoder = new AudioEncoder({
        error,
        output(chunk, meta) {
          try {
            // AAC frames carry 1024 samples. Do not extend the movie for final padding.
            if (mp4) {
              const first = audioCount * 1024;
              if (first >= totalSamples) return;
              const data = new Uint8Array(chunk.byteLength);
              chunk.copyTo(data);
              const time = usec(first, sampleRate);
              const duration = usec(Math.min(first + 1024, totalSamples), sampleRate) - time;
              muxer.addAudioChunkRaw(data, chunk.type, time, duration, meta);
            } else {
              muxer.addAudioChunk(chunk, meta);
            }
            audioCount++;
          } catch (e) { error(e); }
        }
      });
      videoEncoder.configure(video);
      audioEncoder.configure(audio);
      for (let frame = 0; frame < trackFrames; frame++) {
        validate();
        // Interleave the two tracks, sending 80-85 ms audio blocks. Zero padding
        // is needed only when the source ends before the last picture frame.
        while (sample < Math.round((frame + 1) * sampleRate / fps)) {
          await drain(audioEncoder, 8, signal);
          validate();
          const count = Math.min(totalSamples - sample, mp4 ? 4096 : 3840);
          const data = new Float32Array(count * numberOfChannels);
          for (let c = 0; c < numberOfChannels; c++) {
            data.set(planes[c].subarray(offset + sample, offset + sample + count), c * count);
          }
          const block = new AudioData({
            format: 'f32-planar', sampleRate, numberOfChannels, numberOfFrames: count,
            timestamp: usec(sample, sampleRate), data
          });
          try { audioEncoder.encode(block); } finally { block.close(); }
          sample += count;
        }
        await drain(videoEncoder, 6, signal);
        validate();
        try {
          if (ctx.isContextLost?.()) throw new Error('绘图资源不足，请降低导出分辨率');
          draw(ctx, start + frame);
        } catch (err) {
          throw new DrawingError('无法绘制第 ' + (start + frame) + ' 帧，' + (err?.message || err));
        }
        const time = usec(frame, fps);
        const picture = new VideoFrame(canvas, {
          timestamp: time, duration: usec(frame + 1, fps) - time
        });
        try {
          videoEncoder.encode(picture, {keyFrame: frame % Math.round(fps * 2) === 0});
        } finally { picture.close(); }

        const now = performance.now();
        if (now - lastReport > 100 || frame === 0) {
          progress(.02 + .94 * (frame + 1) / trackFrames,
            '正在编码 ' + ext.toUpperCase() + ' · ' + (frame + 1) + ' / ' + trackFrames + ' 帧');
          lastReport = now;
        }
        if (now - lastYield > 12) {
          await yieldUI();
          lastYield = performance.now();
        }
      }
      validate();
      progress(.97, '正在同步画面与音乐');
      await until(Promise.all([videoEncoder.flush(), audioEncoder.flush()]), signal);
      validate();
      if (videoCount !== trackFrames || !audioCount) throw new Error('编码结果缺少音频或视频帧');
      progress(.99, '正在封装 ' + ext.toUpperCase());
      await yieldUI();
      validate();
      muxer.finalize();
      const blob = new Blob([target.buffer], {type: 'video/' + ext});
      progress(1, '编排稿已生成');
      return {blob, ext};
    } finally {
      if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close();
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
      canvas.width = canvas.height = 0;
    }
  }

  window.exportMovie = async settings => {
    const {start, end, fps, signal, buffer} = settings;
    check(signal);
    if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start || start < 0 ||
        !Number.isFinite(fps) || fps <= 0 || !buffer || start / fps >= buffer.duration) {
      throw new Error('请检查导出范围、项目帧率和音乐');
    }
    if (!window.VideoEncoder || !window.AudioEncoder) {
      throw new Error('此浏览器没有可用的视频或音频编码器，请用新版 Edge 或 Chrome 打开本地文件');
    }
    settings.progress?.(0, '正在检查视频编码器');
    try {
      return await encode(settings, true);
    } catch (err) {
      check(signal);
      // If the platform cannot initialise H.264 / AAC, use local WebM instead.
      // A drawing error is independent of codecs and must be surfaced as-is.
      if (err instanceof DrawingError) throw err;
      if (err.name === 'SecurityError') throw new Error('无法读取画面，请重新导入本地参考图');
      console.warn('MP4 编码不可用', err);
      settings.progress?.(0, 'MP4 编码不可用，正在使用 WebM');
      try { return await encode(settings, false); }
      catch (fallback) {
        check(signal);
        throw new Error('无法导出视频。MP4：' + err.message + '。WebM：' + fallback.message);
      }
    }
  };
})();
