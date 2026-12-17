// Five original exercises. A hand, a pointer and the keyboard all feed the same state.
function createTrial({scene,sound,select,reset,caption,restore,toast}){
  const $=id=>document.getElementById(id);
  const chapters=[
    // free-play effect index, title, margin inscription, success
    [0,'催生金雷竹','小瓶灵液','金雷竹大成，七十二口本命飞剑出世'],
    [1,'剑影分光','青元剑诀','三道剑影已经相连'],
    [4,'护体剑盾','凝芒护体','剑盾已挡下三道魔气'],
    [3,'辟邪神雷','金雷破魔','魔气消散，庚精现世'],
    [2,'大庚剑阵','庚精入剑','金丝合围，剑阵已成']
  ];
  const {PI,cos,sin,max,min}=Math, tau=2*PI;
  const clamp=n=>max(0,min(1,n));
  const names=['养竹','分光','御盾','引雷','合阵'];
  const nodes=[[-211,92],[0,-165],[211,92]];
  const clouds=[[-212,47],[210,-33]];
  const attacks=[-.66,PI+.56,PI/2-.58];
  const vict=$('victory');
  let page=-1,passed=false,elapsed=0,winTime=0,growth=0,down=false;
  let hits=[],count=0,flight=0,impact=0,blast=-1,flash=0,selected=-1;
  let px=0,py=0,hand=false,fault='',expires=0,holdingTime=0,lastTask='',lastTip='',previous=0;
  const particles=Array.from({length:70},(_,i)=>[sin(i*17)*28,cos(i*31)*27,i*2.41]);
  let unlocked=false;
  try{unlocked=localStorage.getItem('qingyuan.full.v1')==='1'}catch{}
  scene.full=unlocked;
  function text(){
    let task,tip='',p=0;
    const act=hand?'捏合':'长按';
    const hold=hand?'拇指与食指捏合，其余三指伸直':'可按住画面任意处或空格键';
    const ready=growth>=1;
    if(passed){
      task=chapters[page][3];tip=page===4?'七十二剑全阵已解锁':'即将进入下一关';p=1;
    }else if(page===0){
      task=ready?'松开，让金雷竹化为飞剑':act+'催动小瓶，滴下灵液';
      tip=hold;p=growth;
    }else if(page===1||page===4&&count<3){
      task=(page===1?'引剑影穿过三枚金印':'收集三枚庚精，布下剑阵')+'　'+count+' / 3';
      tip=hand?'移动掌心，让剑光触碰金印':'移过或点亮金印，也可按 1、2、3';p=count/(page===1?3:4);
    }else if(page===2){
      task=(down?'维持剑盾':'持续'+act+'撑起剑盾')+'　'+count+' / 3';
      tip=down?'挡下三道魔气后即可松开':hold;p=count/3;
    }else if(page===3){
      task=(ready?'松开引雷，驱散魔气':act+'蓄满金环，松开引雷')+'　'+count+' / 2';
      tip=hand?'移动掌心可选中魔气':'自动锁定最近的魔气，逐团驱散';p=(count+growth)/2;
    }else{
      task=ready?'松开，金丝合围':act+'收拢金丝，封住阵眼';
      tip='三十六口飞剑已入阵';p=.75+growth*.25;
    }
    if(expires>elapsed&&!passed)tip=fault;
    if(task!==lastTask)$('task').textContent=lastTask=task;
    if(tip!==lastTip)$('advice').textContent=lastTip=tip;
    $('progress').style.transform='scaleX('+clamp(p)+')';
    $('progress').classList.toggle('ready',ready||passed);
  }
  function enter(n){
    reset();
    page=n;passed=down=false;hits=[];growth=elapsed=winTime=flight=impact=flash=expires=count=0;
    selected=blast=-1;px=0;py=65;holdingTime=0;
    const [mode,title,sub]=chapters[n];
    scene.full=false;
    select(mode,'trial');scene.center();
    caption(title,sub,'壹贰叁肆伍'[n]+'关');
    $('steps').innerHTML=names.map((name,i)=>'<span class="'+(i===n?'now':i<n?'lit':'')+'">'+name+'</span>').join('');
    text();
  }
  function layout(active){
    document.body.classList.toggle('trial',active);
    $('lesson').hidden=$('leave').hidden=!active;
    for(const id of ['forms','enter','auto','hint','clean','guide'])$(id).hidden=active;
  }
  function start(mode){
    previous=mode;layout(true);enter(0);
  }
  function quit(claim=false){
    reset();
    if(vict.open)vict.close();
    layout(false);
    page=-1;down=false;
    scene.full=unlocked;scene.center();restore(claim?2:previous);
  }
  function win(){
    passed=true;winTime=0;down=false;sound.charge(false);
    if(page===4){
      unlocked=true;scene.full=true;
      try{localStorage.setItem('qingyuan.full.v1','1')}catch{}
      sound.complete();
    }else sound.cue(chapters[page][0]);
    text();
  }
  function picking(){
    return !passed&&(page===1||page===4&&count<3);
  }
  function collect(i){
    if(!picking()||hits[i])return;
    hits[i]=true;count++;impact=1;
    if(count===3&&page===1)win();
    else {sound.cue(i);text()}
  }
  function point(x,y){
    if(page<0||passed)return;
    px=x;py=y;
    if(picking())nodes.forEach(([a,b],i)=>{
      if(Math.hypot(x-a,y-b)<55)collect(i);
    });
  }
  function closest(){
    let index=-1,best=Infinity;
    clouds.forEach(([a,b],i)=>{
      const d=Math.hypot(px-a,py-b);
      if(d<best&&!hits[i]){best=d;index=i}
    });
    return index;
  }
  function press(){
    if(page<0)return true;
    if(passed||picking()||flash>.14)return false;
    down=true;expires=0;
    holdingTime=performance.now();
    return true;
  }
  function release(cancel){
    if(page<0)return true;
    if(!down)return false;
    if(!cancel)fill();
    down=false;
    if(cancel||page===2||passed){growth=0;return false}
    if(growth<1){
      fault='还差一点，保持到进度条亮起再松开';expires=elapsed+1.55;
      growth=0;text();return false;
    }
    if(page===3){
      blast=closest();hits[blast]=true;count++;flash=1;growth=0;
      if(count===2)win();
    }else win();
    text();return true;
  }
  function fill(){
    const duration=page===0?2200:page===4?1700:1075;
    growth=clamp((performance.now()-holdingTime)/duration);
  }
  function update(dt){
    elapsed+=dt;
    flash=max(0,flash-dt*1.75);impact=max(0,impact-dt*1.93);
    if(passed){
      winTime+=dt;
      if(winTime>(page===0?2.95:page===4?2.35:1.75)){
        if(page===4){if(!vict.open)vict.showModal()}
        else enter(page+1);
      }
      return;
    }
    if(page===2){
      flight+=dt*.78;
      if(flight>=1){
        flight=0;
        if(down){impact=1;sound.cue(4);if(++count===3)win()}
        else{fault='魔气穿过了阵心，持续'+(hand?'捏合':'长按')+'即可抵挡';expires=elapsed+1.15}
      }
    }else if(down)fill();
    if(page===3)selected=closest();
    text();
  }
  function paint(C,tools,t){
    const {magic,glint,image,circle}=tools;
    C.save();
    if(page===0){
      C.globalAlpha=1-clamp(winTime*.83);
      if(C.globalAlpha>0)paintBamboo(C,t,passed?1:growth,clamp(winTime/1.6));
    }
    if(page===1||page===4){
      C.globalCompositeOperation='lighter';
      for(let i=0;i<3;i++){
        const [x,y]=nodes[i],j=(i+1)%3;
        if(hits[i]&&hits[j]){
          C.beginPath();C.moveTo(x,y);C.lineTo(...nodes[j]);
          C.strokeStyle='#fff1a7';C.lineWidth=1.6;C.globalAlpha=.76;C.stroke();
        }
        if(count<3||page===1)magic.talisman(x,y,t+i,!!hits[i]);
      }
      if(count<3){
        const [x,y]=[max(-318,min(318,px)),max(-261,min(246,py))];
        glint(x,y,51,Art.lights[0]);
        for(let j=0;j<3;j++){
          const a=j*tau/3+t*2;
          image(Art.small[0],x+cos(a)*31,y+sin(a)*31,21,72,.97,a-PI/2);
        }
      }
      if(page===4&&!passed){
        magic.miasma(0,0,96-growth*48,t,.95);
        if(count===3){
          C.save();C.scale(1-growth*.48,1-growth*.48);
          image(Art.gold,0,0,203,203,growth*.43);
          C.restore();
        }
      }
    }
    if(page===2){
      const a=attacks[Math.min(count,2)],r=465-232*flight;
      if(!passed){
        const x=r*cos(a),y=r*sin(a);
        C.globalCompositeOperation='lighter';
        image(magic.violet,x+cos(a)*54,y+sin(a)*54,58,240,.8,a-PI/2);
        magic.miasma(x,y,45,t);
      }
      if(impact>0){
        const b=attacks[count-1];
        C.globalCompositeOperation='lighter';
        glint(cos(b)*232,sin(b)*232,124,Art.lights[2],impact);
        circle(243,243,0,'#e8ffff',impact,6,b-.69,b+.69);
      }
    }
    if(page===3){
      clouds.forEach(([x,y],i)=>{
        if(hits[i]&&i!==blast)return;
        if(!hits[i]){
          magic.miasma(x,y,86,t);
          if(selected===i){
            C.save();C.translate(x,y);C.globalCompositeOperation='lighter';
            for(let j=0;j<4;j++)circle(94,94,0,'#ffdb82',.95,2,t+j*PI/2,t+j*PI/2+.74);
            C.restore();
          }
        }else if(flash>0){
          C.globalCompositeOperation='lighter';
          for(let j=0;j<4;j++)magic.arc(j*66-80,-520,x,y,t,flash,j*17);
          glint(x,y,230,Art.gold,flash);
          for(let [a,b,p] of particles){
            const r=(1-flash)*185;
            image(Art.gold,x+a+r*cos(p),y+b+r*sin(p),26,3,flash,p);
          }
        }
      });
    }
    C.restore();
  }
  $('leave').onclick=()=>quit();
  $('claim').onclick=()=>quit(true);
  $('again').onclick=()=>{vict.close();enter(0)};
  vict.oncancel=e=>{e.preventDefault();quit(true)};
  return {
    start,quit,press,release,point,update,paint,
    get active(){return page>=0},get page(){return page},get passed(){return passed},
    get growth(){return growth},get down(){return down},get winTime(){return winTime},
    get picking(){return picking()},get impact(){return impact},
    set hand(val){hand=val},
    key(i){if(picking()){point(...nodes[i])}}
  };
}
