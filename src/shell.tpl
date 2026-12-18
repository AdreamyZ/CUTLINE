<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CUTLINE v0.1.0 音乐分镜工作台</title>
<style>/* STYLE */</style></head>
<body class="noProject">
<div id="projectBar" aria-label="工程管理">
 <div class="brand" title="CUTLINE v0.1.0 · 音乐分镜工作台"><svg viewBox="0 0 40 32" width="40" height="32" aria-hidden="true"><path d="M0 29 13 3h8L8 29Z"/><path d="M12 29 25 3h8L20 29Z"/><path fill="#ffda00" d="M24 29 37 3h3v11L33 29Z"/></svg><strong>CUTLINE</strong><span class="appVersion">v0.1.0</span></div>
 <button class="icon" id="tabLeft" title="向左浏览标签" data-i="ChevronLeft" hidden></button>
 <div id="projectTabs" role="tablist" aria-label="已打开的工程"></div>
 <button class="icon" id="tabRight" title="向右浏览标签" data-i="ChevronRight" hidden></button>
 <button class="newProjectButton" id="addProject" title="新建或打开工程" data-i="Plus">新建</button>
 <button id="recentProjects" data-i="Clock3" title="打开最近的工程">最近工程</button>
<span class="space"></span> <button id="folderProjects" data-i="FolderOpen" title="查看或设置工程文件夹">工程文件夹<i data-i="ChevronDown"></i></button>
</div>
<header>
<nav aria-label="工作区"><div id="workspaceModes">
 <button id="workTab" class="tab active" data-i="PenLine">脚本编辑</button>
 <button id="reviewTab" class="tab" data-i="BookOpen">脚本审阅</button>
 </div><button class="tab" id="allTab" data-i="LayoutGrid">分镜总览</button></nav>
<i class="vr"></i><button id="layoutBtn" type="button" data-i="SquareSplitHorizontal" title="工作区布局 · 显示、隐藏与排列面板" aria-haspopup="true" aria-expanded="false">布局<i data-i="ChevronDown"></i></button>
<div class="space"></div>
<button class="icon" data-i="Undo2" id="undo" title="撤销  Ctrl Z" disabled></button><button class="icon" data-i="Redo2" id="redo" title="重做  Ctrl Shift Z" disabled></button>
<i class="vr"></i><button class="icon" id="help" data-i="Keyboard" title="快捷键与使用帮助  ?"></button>
<span id="saved" class="muted" role="status"></span>
<button class="normal" id="quickSave" data-i="Save" title="保存新的编号工程，不覆盖旧版本  Ctrl S" aria-keyshortcuts="Control+S">存新版本</button>
<button class="normal" id="files">工程<i data-i="ChevronDown"></i></button>
<button class="normal" id="exportBtn" data-i="ArrowDownToLine">导出</button>
<button id="returnEdit" class="dark" data-i="CornerDownLeft" hidden>返回编辑</button>
</header>
<main id="projectHome" hidden></main>
<main id="desk" hidden>

<section id="upper">
<aside id="storyPanel" data-pane="story" aria-label="脚本">
 <div id="scriptNav" class="dockBar"><i class="dockGrip" data-i="GripVertical" aria-hidden="true"></i><b>脚本</b><span id="scriptCount"></span><span class="space"></span>
 <button id="findScript" class="icon" title="搜索脚本"></button>
 <button id="currentScript" class="icon" title="定位到当前镜头" data-i="MapPin"></button>
 <button class="icon dockHide" id="foldStory" data-i="X" title="隐藏脚本 · 可在顶部布局中恢复"></button></div>
 <div id="scriptFilter" hidden><input type="search" placeholder="搜索镜号、幕名、图文或动作" aria-label="搜索脚本" id="scriptQuery"><button class="icon" id="closeFilter" data-i="X"></button></div>
 <div id="scriptList"></div>
</aside>
<div class="screen" id="screenPanel" data-pane="screen" aria-label="画面预览">
<div id="previewNav" class="dockBar"><i class="dockGrip" data-i="GripVertical" aria-hidden="true"></i><b>画面预览</b><span class="space"></span>
<button class="icon" id="guideBtn" data-i="Scan" title="构图辅助线  G"></button>
<button id="showNotes" aria-pressed="true" title="显示或隐藏所有镜头的画面说明" data-i="Eye">画面说明</button>
<button class="icon dockHide" id="hideScreen" data-i="X" title="隐藏画面预览 · 可在顶部布局中恢复"></button></div>
<div id="stage">
<div class="mat"><span></span><span></span><span></span><span></span></div>
<div class="film" id="film"><canvas width="1920" height="1080" id="preview" aria-label="分镜画布"></canvas>
<canvas id="handles" aria-hidden="true"></canvas><div id="penHints" hidden></div>
<div id="monitor"><b id="shotBug">S01</b><span id="shotCaption" hidden></span></div>
<div id="guides" hidden></div>
<div id="drop" aria-hidden="true"></div>
</div></div>
<div id="transport">
<div class="tc"><b id="now">00:00.00</b><span>/</span><button id="total" type="button" title="点击修改项目时长" aria-label="修改项目时长">04:01.02</button><input id="durationInput" hidden aria-label="项目总时长，输入秒数或分:秒" maxlength="24" autocomplete="off" spellcheck="false"></div>
<div class="playgroup">
<button class="icon" id="prev" data-i="SkipBack" title="上一个已切点  ↑" aria-keyshortcuts="ArrowUp"></button>
<button class="icon" id="back" data-i="StepBack" title="上一帧  ←"></button>
<button id="play" title="播放或暂停  空格" aria-label="播放或暂停" data-i="Play"></button>
<button class="icon" id="forward" data-i="StepForward" title="下一帧  →"></button>
<button class="icon" id="next" data-i="SkipForward" title="下一个已切点  ↓" aria-keyshortcuts="ArrowDown"></button></div>
<div class="aux"><button class="icon" id="speed" title="播放速度">1×</button><button class="icon" data-i="Repeat" id="loop" title="循环当前镜头或选段  L"></button><button class="icon" id="mute" data-i="Volume2" title="静音"></button><button class="icon" id="full" data-i="Maximize" title="全屏预览  F"></button></div>
</div>
</div>
<aside id="artPanel" data-pane="art" aria-label="画面内容">
 <div id="artBody"></div>
</aside>
<aside id="inspector" data-pane="side" aria-label="镜头编辑与转场设计"><div id="panelNav" class="dockBar"><i class="dockGrip" data-i="GripVertical" aria-hidden="true"></i><button class="tab active" id="shotTab">镜头编辑</button><button class="tab" id="transTab">转场设计</button><span class="space"></span><button class="icon" id="lshot" data-i="ChevronLeft" title="上一镜"></button><button class="icon" id="rshot" data-i="ChevronRight" title="下一镜"></button><button id="hideInspector" class="icon dockHide" data-i="X" title="隐藏镜头编辑与转场设计 · 可在顶部布局中恢复"></button></div>
<div id="props"></div></aside>
<div id="dockBlank" hidden></div>
<div id="splitStory" class="splitter dockSplit" role="separator" tabindex="0" aria-orientation="vertical"></div>
<div id="splitArt" class="splitter dockSplit" role="separator" tabindex="0" aria-orientation="vertical"></div>
<div id="splitSide" class="splitter dockSplit" role="separator" tabindex="0" aria-orientation="vertical"></div>
<div id="dockTarget" hidden aria-hidden="true"></div>
<div id="dockGhost" hidden aria-hidden="true"></div>
</section>
<section id="timeline">
<div id="splitTime" class="splitter" role="separator" tabindex="0" aria-orientation="horizontal" aria-label="调整时间轴高度" aria-controls="timeline" title="上下拖动调整时间轴高度 · 双击复原"></div>

<div id="tools">
<button id="cut" class="tool" data-i="Scissors" title="C 切镜头 · Shift + C 切音频">切镜<kbd>C</kbd></button>
<button id="mark" class="tool" data-i="DiamondPlus" title="记录镜头内的动作">动作点<kbd>M</kbd></button>
<i class="vr"></i>
<div id="recTools">
<button class="tool" id="suggest" data-i="Sparkles" title="按 R 显示或隐藏推荐切点，点击调整推荐选项" aria-keyshortcuts="R">推荐切点<kbd>R</kbd><i data-i="ChevronDown"></i></button>
<button id="prevRec" class="icon" data-i="ChevronLeft" title="上一个推荐切点  Shift + ↑" aria-keyshortcuts="Shift+ArrowUp"></button>
<button id="nextRec" class="icon" data-i="ChevronRight" title="下一个推荐切点  Shift + ↓" aria-keyshortcuts="Shift+ArrowDown"></button>
</div>
<i class="vr"></i>
<div id="clipTools">
 <button id="appendAudio" data-i="FileAudio2" title="添加音频，可多选 · 也可拖入时间轴">添加音频</button>
</div>
<i class="vr"></i>
<button class="tool" id="groupBtn" data-i="Layers" title="选择相邻镜头打组或编辑当前组  Ctrl + G" aria-keyshortcuts="Control+G"><span>打组</span><b hidden></b></button>
<button id="delete" class="icon" data-i="Trash2" title="移除切点并合并镜头  Delete"></button>
<span class="space"></span>
<div id="modeSel"><button id="modeButton" data-i="AudioWaveform" aria-haspopup="true" aria-expanded="false" title="切换波形或频谱">波形<i data-i="ChevronDown"></i></button><div id="modeOptions" class="seg" hidden><button class="active" data-i="AudioWaveform" id="wave" title="单边波形 · 拖动下边缘调整高度">波形</button><button data-i="ChartNoAxesColumn" id="spec" title="展开频谱">频谱</button></div></div>
<button class="tool" id="snap" title="播放头吸附镜头、音频边缘与可见推荐，切线吸附节拍与建议  S 开关 · Alt 暂停吸附" data-i="Magnet">吸附</button><i class="vr"></i>
<div class="zoom"><button class="icon" id="minus" data-i="Minus" title="缩小"></button><input type="range" min="0" max="1000" id="zoom" title="缩放时间线"><button class="icon" id="plus" data-i="Plus" title="放大"></button><button class="icon" id="fit" data-i="ScanLine" title="查看全部或还原缩放"></button></div>
</div>
<div id="trackRow">
<div id="trackNames">
 <b class="trackName">时间轴</b>
 <button id="song" title="项目设置与工程操作"><span class="album" data-i="AudioLines"></span><strong id="songTitle">未命名工程</strong><span id="soundCount" hidden></span><span id="artist"></span><i data-i="ChevronDown"></i></button>
 <span class="groupName">分组</span>
 <span class="filmName" data-i="Film">镜头</span>
 <span class="reviewName" data-i="AudioLines">片段</span>
</div>
<div id="tracks">
<div id="axis"><canvas id="waveform"></canvas><div id="audioLane" aria-label="音频波形与剪辑" tabindex="-1"></div><div id="cues"></div></div>
<div class="splitter" id="splitTracks" role="separator" aria-orientation="horizontal" aria-label="调整波形和画面轨的高度比例" aria-controls="axis strip" tabindex="0" title="上下拖动调整波形和画面的比例 · 双击复原"></div>
<div id="groupLane" aria-label="镜头组"></div>
<div id="strip"></div><div id="edges"></div>
<button id="projectEnd" type="button" role="slider" aria-label="项目时长" aria-orientation="horizontal" title="拖动调整项目时长，仅改变最后一个镜头"></button>
<div id="audioDrop" hidden><b></b></div><div id="selection"></div><div id="audioRangeBar" hidden role="group" aria-label="编辑选定音频">
 <strong id="rangeDuration"></strong>
 <button id="silenceRange" data-i="VolumeX" title="移除选区内的声音，后面的音频留在原位 · Delete">留静音</button>
 <button id="rippleRange" class="primary" data-i="Scissors" title="删除并前移同一行的后续音频 · Shift + Delete">删除并接上</button>
 <button id="clearSoundRange" class="icon" data-i="X" aria-label="取消选段" title="取消选段 · Esc"></button>
</div><div id="head"><i title="拖动播放头，贴近两侧可持续平移 · Alt 暂停吸附"></i><span hidden></span></div>
</div></div>
<div class="overview" id="overview"><canvas id="mini"></canvas><div id="window"><i></i><i></i></div><b></b></div>
<div id="status"><span class="stat" id="stats"></span><div class="space"></div>
<span class="tips" title="Shift 连选镜头 · Ctrl + G 打组 · [ ] 逐点跳转">滚轮平移　·　Ctrl + 滚轮缩放　·　Shift + ↑ / ↓ 跳到推荐点</span>
<span id="toolHint" hidden></span>
<div class="space"></div>
<button id="region" title="设置入点和出点  I / O"></button>
<i class="vr"></i><button class="small" id="fps" title="项目设置 · 修改分辨率、帧率与总时长">30 FPS</button></div>
</section>
</main>
<main id="board" hidden></main>
<div id="pop" hidden></div>
<dialog id="dlg"></dialog><div id="toast" role="status" hidden></div>
<input type="file" id="audioIn" multiple accept="audio/*,.flac,.m4a,.wav,.mp3,.ogg,.aac,.opus" hidden>
<input type="file" id="audioAdd" multiple accept="audio/*,.flac,.m4a,.wav,.mp3,.ogg,.aac,.opus" hidden>
<input type="file" id="projectIn" accept=".cutline,.zip" multiple hidden>
<input type="file" id="imageIn" accept="image/*" multiple hidden>
<div class="loading" id="loading"><div><b>CUTLINE</b><progress></progress><span>正在打开工作台…</span></div></div>
<div id="scriptPeek" hidden aria-hidden="true"><canvas width="640" height="360"></canvas><div><b></b><span></span></div></div>
<!-- JS --></body></html>
