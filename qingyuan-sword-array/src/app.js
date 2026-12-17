(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const forms=JSON.parse($('forms-data').textContent);
  function setIcon(element,name){
    element.querySelector('use').setAttribute('href','#icon-'+name);
  }
  let current=0,automatic=false,camPhase='off',clean=false,toastTimer,lastHand=0;
  function toast(msg){
    clearTimeout(toastTimer);
    $('toast').textContent=msg;$('toast').style.opacity=1;
    toastTimer=setTimeout(()=>$('toast').style.opacity=0,2800);
  }
  const stage=$('stage'),scene=createScene(stage,$('lake'));
  const atlas=$('atlas'),audioPanel=$('audio-panel');
  const sound=createSound(({playing,track,fileName,volume})=>{
    $('music').classList.toggle('playing',playing);
    const play=$('play');
    setIcon(play,playing?'pause':'play');
    play.querySelector('span').textContent=playing?'暂停':'播放';
    for(const b of $('tracks').children){
      b.setAttribute('aria-pressed',String(b.dataset.track===track));
      if(b.dataset.track==='local'){
        b.hidden=!fileName;b.querySelector('b').textContent=fileName;b.title=fileName;
      }
    }
    document.querySelector('output').textContent=Math.round(volume*100)+'%';
  },toast);
  function setAuto(v){
    automatic=v;scene.auto(v);$('auto').setAttribute('aria-pressed',String(v));
  }
  function caption(name,epithet,mark){
    $('name').textContent=name;$('epithet').textContent=epithet;
    $('seal').textContent=mark;
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
      $('name').animate([{opacity:0,filter:'blur(6px)'},{opacity:1,filter:'blur(0px)'}],{duration:520});
    }
  }
  function choose(index,source='manual'){
    if(trial.active&&source!=='trial')return;
    if(source!=='cycle')setAuto(false);
    if(source==='manual')scene.center();
    if(index===current&&source!=='restore')return;
    current=index;
    const [name,epithet]=forms[index];
    if(source!=='trial')caption(name,index===2&&scene.full?'七十二剑全阵':epithet,'壹贰叁肆伍'[index]+'式');
    document.querySelectorAll('[data-mode]').forEach(btn=>btn.setAttribute('aria-pressed',String(+btn.dataset.mode===index)));
    scene.set(index);sound.cue(index);
  }
  scene.next=()=>choose((current+1)%5,'cycle');
  const trial=createTrial({scene,sound,select:choose,reset,caption,restore:i=>choose(i,'restore'),toast});
  scene.attach(trial);
  function startTrial(){
    if(atlas.open)atlas.close();
    musicPanel(false);setAuto(false);
    if(clean)toggleClean();
    document.activeElement?.blur();
    trial.start(current);
  }
  $('enter').onclick=$('guide-trial').onclick=startTrial;
  for(const button of document.querySelectorAll('[data-mode]')){
    button.onclick=()=>{
      choose(Number(button.dataset.mode));
      if(atlas.open)atlas.close();
      button.blur();
    };
  }
  function musicPanel(open){
    $('music').setAttribute('aria-expanded',String(open));audioPanel.hidden=!open;
    if(open)audioPanel.style.right=Math.max(14,innerWidth-$('music').getBoundingClientRect().left-172)+'px';
  }
  $('music').onclick=()=>musicPanel(audioPanel.hidden);
  document.addEventListener('pointerdown',e=>{
    if(!audioPanel.hidden&&!audioPanel.contains(e.target)&&!$('music').contains(e.target))musicPanel(false);
  });
  $('play').onclick=()=>sound.toggle();
  for(const el of $('tracks').children)el.onclick=()=>sound.select(el.dataset.track);
  document.querySelector('.volume input').oninput=e=>sound.volume(e.target.value/100);
  $('import').onclick=()=>$('file').click();
  $('file').onchange=e=>{sound.load(e.target.files[0]);e.target.value=''};
  const touch=matchMedia('(pointer:coarse)').matches;
  const hint=$('hint'), [controlHint,chargeHint]=hint.querySelectorAll('span');
  if(touch)controlHint.textContent='滑动御剑';
  const cam=createGesture({
    video:$('cam-video'), canvas:$('cam-overlay'),
    status(phase,label){
      camPhase=phase;trial.hand=phase==='active';
      if(phase!=='off')setAuto(false);
      const text={off:'开启手势',loading:'取消加载',active:'关闭手势'}[phase];
      $('camera').setAttribute('aria-pressed',String(phase!=='off'));
      $('camera').setAttribute('aria-label',text);
      $('camera').querySelector('span').textContent=text;
      $('camera').title=label?text+' · '+label:text;
      $('cam-wrap').hidden=phase==='off';$('cam-label').textContent=label;
      const handActive=phase==='active';
      setIcon(hint,handActive?'hand':'mouse');
      controlHint.textContent=handActive?'掌心御剑':touch?'滑动御剑':'移动御剑';
      chargeHint.textContent=handActive?'捏合蓄力':'长按蓄力';
      if(phase==='off'){lastHand=0;scene.center()}
    },
    point(a,b){lastHand=performance.now();scene.point(a,b)},
    pinch(state){
      pinching=state==='start';
      if(pinching)begin();
      else release(state==='cancel');
    },
    choose(i){choose(i,'gesture')},error(msg){if(clean)toggleClean();toast(msg)}
  });
  $('camera').onclick=()=>cam.toggle();
  $('stop-cam').onclick=()=>cam.stop();
  $('auto').onclick=()=>{
    if(!automatic&&camPhase!=='off')cam.stop();
    setAuto(!automatic);toast(automatic?'自动演阵 · 每十秒换一式':'已停止演阵');
    scene.center();
  };
  function toggleClean(){
    clean=!clean;musicPanel(false);
    $('hud').inert=clean;$('hud').setAttribute('aria-hidden',String(clean));
    $('restore').hidden=!clean;
  }
  $('restore').onclick=$('clean').onclick=toggleClean;
  async function full(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{toast('当前浏览器不支持全屏，可点右下角隐去界面')}
  }
  $('fullscreen').onclick=full;
  document.addEventListener('fullscreenchange',()=>{
    const flag=!!document.fullscreenElement;
    setIcon($('fullscreen'),flag?'exit':'full');
    $('fullscreen').title=flag?'退出全屏 (F)':'全屏 (F)';
    $('fullscreen').setAttribute('aria-label',flag?'退出全屏':'全屏');
  });
  $('capture').onclick=()=>{
    stage.toBlob(blob=>{
      if(!blob)return toast('留影失败，请重试');
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='御剑灵阵 · '+forms[current][0]+' '+Date.now()+'.png';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
      toast('已生成留影 · '+forms[current][0]);
    });
  };
  function guide(){musicPanel(false);reset();atlas.showModal()}
  $('guide').onclick=guide;
  $('close').onclick=()=>atlas.close();
  atlas.onclick=e=>{
    if(e.target!==atlas)return;
    const r=atlas.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)atlas.close();
  };
  let pointer=null,keyboard=false,pinching=false;
  function begin(){
    if(trial.press()){scene.hold();sound.charge(true)}
  }
  function aim(e){
    if(performance.now()-lastHand<480&&lastHand&&pointer===null)return;
    scene.point(e.clientX/innerWidth,e.clientY/innerHeight);
  }
  stage.onpointermove=e=>{if(e.isPrimary&&(e.movementX||e.movementY||e.pointerType!=='mouse'))aim(e)};
  stage.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||pointer!==null)return;
    pointer=e.pointerId;stage.setPointerCapture(pointer);
    const wasPicking=trial.picking;
    document.activeElement?.blur();aim(e);if(!wasPicking)begin();
  };
  function release(cancel){
    if(pinching||keyboard||pointer!==null)return;
    const allowed=trial.release(cancel);
    const result=scene.release(cancel||!allowed);
    if(result)sound.burst(current,result.full);
    else sound.charge(false);
  }
  stage.onpointerup=stage.onlostpointercapture=stage.onpointercancel=e=>{
    if(e.pointerId!==pointer)return;
    pointer=null;release(e.type!=='pointerup');
  };
  stage.oncontextmenu=e=>e.preventDefault();
  function reset(){keyboard=pinching=false;pointer=null;release(true)}
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',reset);
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||atlas.open||$('victory').open)return;
    if(e.key==='Escape'){
      if(!audioPanel.hidden)musicPanel(false);else if(trial.active)trial.quit();else if(clean)toggleClean();
      return;
    }
    if(e.target.matches('input'))return;
    if(e.code==='Space'){
      if(e.target.matches('button:focus-visible'))return;
      e.preventDefault();if(!e.repeat){keyboard=true;begin()}return;
    }
    if(e.repeat)return;
    if(e.key.toLowerCase()==='f'){full();return}
    if(trial.active){
      if(/^[1-3]$/.test(e.key))trial.key(+e.key-1);
      return;
    }
    if(e.key.toLowerCase()==='t')startTrial();
    else if(/^[1-5]$/.test(e.key))choose(+e.key-1);
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')choose((current+(e.key==='ArrowLeft'?4:1))%5);
    else if(e.key.toLowerCase()==='h')toggleClean();
    else if(e.key==='?')guide();
  });
  document.addEventListener('keyup',e=>{
    if(e.code==='Space'&&keyboard){keyboard=false;release(false)}
  });
})();
