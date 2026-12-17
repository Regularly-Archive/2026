<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#05151c">
<title>御剑灵阵 · 青元剑诀</title>
<style>
/*FONT*/
/*STYLE*/
</style>
</head>
<body>
{{symbols}}
<canvas id="stage" aria-label="月夜湖上，跟随鼠标、触摸或手势移动的飞剑阵。按数字键 1 至 5 选择剑阵，按住空格蓄力。" role="img"></canvas>
<div id="hud">
  <header>
    <div class="brand">
      {{icon:brand}}
      <h1>御剑灵阵</h1><span class="edition">青元剑诀</span>
    </div>
    <nav class="utilities" aria-label="工具">
      <button class="orb" id="music" aria-label="音乐设置" aria-controls="audio-panel" aria-expanded="false" title="音乐设置">{{icon:music}}</button>
      <button class="orb" id="capture" aria-label="留影" title="留影 · 保存无界面画面">{{icon:photo}}</button>
      <button class="orb" id="fullscreen" aria-label="全屏" title="全屏 (F)">{{icon:full}}</button>
      <i class="divider"></i>
      <button class="wide" id="guide" aria-label="剑诀图鉴" title="剑诀图鉴 (?)">{{icon:book}}<span>剑诀图鉴</span></button>
      <button class="wide" id="camera" aria-pressed="false" aria-label="开启手势">{{icon:hand}}<span>开启手势</span></button>
    </nav>
  </header>
  <aside id="audio-panel" class="panel" hidden aria-label="音乐设置">
    <div class="audio-title"><h2>听风</h2><button id="play" class="mini">{{icon:play}}<span>播放</span></button></div>
    <div id="tracks">
      <button data-track="mist" aria-pressed="true">松风入弦<span>琴箫</span></button>
      <button data-track="pulse" aria-pressed="false">灵阵电音<span>律动</span></button>
      <button data-track="local" aria-pressed="false" hidden><b></b><span>本地</span></button>
    </div>
    <label class="volume">{{icon:volume}}<input type="range" min="0" max="100" value="55" aria-label="音量"><output>55%</output></label>
    <button id="import">{{icon:upload}}导入本地音乐</button>
    <input type="file" accept="audio/*" hidden id="file">
  </aside>
  <section class="legend" aria-live="polite" aria-atomic="true">
    <h2 id="name">青竹蜂云剑</h2>
    <div class="verse"><span id="seal">壹式</span><span id="epithet">本命七十二剑</span><i></i></div>
  </section>
  <div id="toast" role="status"></div>
  <div id="cam-wrap" hidden>
    <video id="cam-video" muted playsinline></video><canvas id="cam-overlay"></canvas>
    <div id="cam-label">等待手势</div>
    <button id="stop-cam" aria-label="关闭摄像头">{{icon:close}}</button>
  </div>
  <footer>
    <div id="hint">{{icon:mouse}}<span>移动御剑</span><em></em><span>长按蓄力</span></div>
    <nav id="forms" aria-label="选择剑诀">{{forms}}</nav>
    <section id="lesson" hidden>
      <div id="steps" aria-hidden="true"></div>
      <p id="task" role="status"></p>
      <div class="measure"><span id="progress"></span></div>
      <p id="advice"></p>
    </section>
    <div class="actions">
      <button id="enter" title="青元试炼 (T)">{{icon:bottle}}<span>青元试炼</span><i></i></button>
      <button id="auto" aria-label="自动演阵" aria-pressed="false" title="自动演阵 · 每隔 10 秒换阵">{{icon:cycle}}</button>
      <button id="clean" aria-label="隐去界面" title="隐去界面 (H)">{{icon:eye}}</button>
      <button id="leave" class="wide" hidden>{{icon:close}}退出试炼</button>
    </div>
  </footer>
</div>
<button id="restore" hidden aria-label="显示界面" title="显示界面 (H)" class="orb">{{icon:hidden}}</button>
<dialog id="atlas" class="panel" aria-labelledby="guide-title">
  <button id="close" aria-label="关闭图鉴">{{icon:close}}</button>
  <h2 id="guide-title">青元剑诀</h2>
  <p>移动鼠标或滑动屏幕御剑。长按待金环合拢，松开施法。点选下方招式，或按数字键换阵。</p>
  <div id="catalog">{{catalog}}</div>
  <p>开启手势后，单手入镜，保持姿势片刻即可换阵。拇指与食指捏成圆环、其余三指伸直即可蓄力，松开指尖释放。视频仅在本机处理。</p>
  <button id="guide-trial">进入青元试炼</button>
  <div class="shortcuts"><kbd>←</kbd><kbd>→</kbd> 切换 <kbd>空格</kbd> 蓄力 <kbd>H</kbd> 隐藏界面 <kbd>F</kbd> 全屏</div>
  <small>取意《凡人修仙传》动画。五关试炼与通关奖励为原创演绎。</small>
</dialog>
<dialog id="victory" class="panel" aria-labelledby="reward">
  <div id="crown">{{icon:form-2}}</div>
  <p>青 元 试 炼　 ·　 五 关 俱 破</p>
  <h2 id="reward">大庚剑阵</h2>
  <p>庚精入剑，七十二口飞剑悉数归位。<br>已解锁全阵，长按可收拢金丝。</p>
  <button id="claim">施展全阵</button>
  <button id="again">重入试炼</button>
</dialog>
<script type="application/json" id="forms-data">{{forms-data}}</script>
<img id="lake" src="LAKE_IMAGE" hidden alt="">
<script>
/*SCRIPTS*/
</script>
</body>
</html>
