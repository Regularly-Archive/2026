function createScene(canvas, lake){
  const C=canvas.getContext('2d',{alpha:false});
  const sky=document.createElement('canvas'),bg=sky.getContext('2d',{alpha:false});
  const TAU=2*Math.PI, {sin,cos,pow,exp,PI,min,max}=Math;
  const clamp=(a,l=0,h=1)=>max(l,min(h,a));
  const mix=(a,b,t)=>a+(b-a)*t;
  const dim=matchMedia('(prefers-reduced-motion: reduce)');
  const magic=makeMagic(C,image,circle,glint,dim);
  const tools={magic,glint,image,circle};
  const light=['#4affe1','#ffbd63','#6ec6ff'];
  let w,h,dpr,k,homeX,homeY,water,compact=false;
  let x=0,y=0,targetX=0,targetY=0,idle=10;
  let clock=0,mode=0,tint=0,change=8,auto=false,holding=false,charge=0,age=10,power=0;
  let activeTime=0, lastFrame=0,raf=0,holdSince=0;
  let trial=null;
  let seed=771;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  const grains=Array.from({length:360},()=>[rand(),rand(),rand(),rand()]);
  const blades=Array.from({length:144},(_,i)=>({i,q:rand(),r:rand(),u:rand(),v:rand(),pos:null,start:null}));
  const trail=Array.from({length:96},()=>({x:0,y:0}));
  let trailDt=0;
  function paintSky(){
    bg.setTransform(dpr,0,0,dpr,0,0);
    bg.fillStyle='#051822';bg.fillRect(0,0,w,h);
    if(!lake.naturalWidth)return;
    // Fit the complete valley on wide screens. Narrow screens keep the moon and the distant pavilion.
    const width=h*lake.naturalWidth/lake.naturalHeight;
    if(width>w)bg.drawImage(lake,Math.max(w-width,w*.82-width*.785),0,width,h);
    else bg.drawImage(lake,0,0,w,h);
    let shade=bg.createLinearGradient(0,0,0,h);
    for(let [v,a] of [[0,.56],[.17,.11],[.46,.12],[.67,.12],[.77,.27],[.9,.78],[1,.96]]){
      shade.addColorStop(v,'rgba(0,10,19,'+a+')');
    }
    bg.fillStyle=shade;bg.fillRect(0,0,w,h);
    let side=bg.createLinearGradient(0,0,w,0);
    for(let [v,a] of [[0,.55],[.13,.34],[.35,0],[.75,0],[1,.28]]){
      side.addColorStop(v,'rgba(0,11,20,'+a+')');
    }
    bg.fillStyle=side;bg.fillRect(0,0,w,h);
  }
  function resize(){
    w=innerWidth;h=innerHeight;
    if(!w||!h)return;
    compact=matchMedia('(max-aspect-ratio:1/1)').matches;
    const short=h<541&&w>h;
    dpr=min(max(devicePixelRatio||1,w<1100?1.5:1),2,Math.sqrt(3400000/(w*h)));
    sky.width=canvas.width=Math.round(w*dpr);
    sky.height=canvas.height=Math.round(h*dpr);
    homeX=w*.5;homeY=h*(compact?.477:short?.415:w<1170?.436:.414);
    k=compact?min(w/738,h/1430):min(h/(short?1010:w<1170?1010:960),w/1135);
    water=h*.752;
    x=targetX=homeX;y=targetY=homeY;
    trail.forEach(p=>{p.x=x;p.y=y});
    paintSky();
  }
  function image(img,x,y,w,h,opacity=1,angle=0){
    if(opacity<.003||!w||!h)return;
    if(Array.isArray(img)){
      const desired=1.55*h*k*dpr;
      let i=0;
      while(i+1<img.length && img[i].height>desired)i++;
      img=img[i];
    }
    C.globalAlpha=clamp(opacity);
    if(!angle)C.drawImage(img,x-w/2,y-h/2,w,h);
    else {C.save();C.translate(x,y);C.rotate(angle);C.drawImage(img,-w/2,-h/2,w,h);C.restore()}
  }
  function streak(x,y,w,h,color,opacity,angle=0){
    image(color,x,y,w,h,opacity,angle);
  }
  function circle(rx,ry,angle,col,alpha,thick=1,from=0,to=TAU){
    C.beginPath();C.ellipse(0,0,rx,ry,angle,from,to);C.lineWidth=thick;
    C.globalAlpha=clamp(alpha);C.strokeStyle=col;C.stroke();
  }
  function glint(x,y,size,c,alpha=1){
    image(c,x,y,size,size,alpha*.8);
    image(Art.white,x,y,size*1.7,size*.047,alpha);
    image(Art.white,x,y,size*.061,size*.87,alpha);
  }
  function ambient(t){
    C.globalCompositeOperation='lighter';
    for(let i=0;i<166;i++){
      let [u,v,s,r]=grains[i];
      const a=.18+.7*pow(.5+.5*sin(t*(.6+u*1.6)+s*97),3);
      const px=(u*w+sin(t*.21+s*90)*18);
      const py=(v*h+5*h-(t*(r*9+2))%h)%h;
      if(py>h*.9)continue;
      const radius=(i%8?1.3:3)*(.45+s);
      C.globalAlpha=a; C.fillStyle=i%3?'#ffe1a2':'#71ffe8';
      C.beginPath();C.arc(px,py,radius*.46,0,TAU);C.fill();
      if(i%4===0)image(i%3?Art.gold:Art.lights[0],px,py,radius*6,radius*6,a*.65);
    }
    // Faint intermittent shooting stars.
    for(let i=0;i<2;i++){
      const p=(t+9*i+5)%18/1.5;
      if(p<1){
        const sx=w*(.33+i*.49-p*.21),sy=h*(.04+p*.24);
        image(Art.white,sx,sy,w*.12,1.8,sin(PI*p)*.75,-.48);
      }
    }
  }
  function reflection(t){
    const px=mix(homeX,x,.86), py=water+max(0,(y-homeY)*.35);
    const glow=Art.lights[tint];
    C.save();C.translate(px,py);C.scale(k,k);
    image(glow,0,0,660,64,.32);
    image(glow,0,20,185,208,.19);
    image(Art.white,0,1,290,4,.6);
    for(let i=0;i<116;i++){
      const [u,v,s,r]=grains[i];
      const X=(u-.5)*(45+v*370)+sin(t*s+i)*14;
      const Y=pow(v,1.6)*151-9+sin(t*1.2+r*151)*2;
      const a=(1-v)*(.15+.5*pow(sin(t*.85+20*r),2));
      image(i%7===0?Art.gold:i%3?glow:Art.white,X,Y,6+s*98,1+r*3,a);
    }
    for(let i=0;i<4;i++){
      const r=(i*.25+t*.19)%1;
      circle(8+275*r,2+r*21,0,light[tint],.43*pow(1-r,1.7),1.3);
    }
    C.restore();
  }
  function bolt(r,start,end,t,weight){
    let a=start,rad=r;
    C.beginPath();C.moveTo(r*cos(a),r*sin(a));
    for(let j=1;j<=24;j++){
      a=mix(start,end,j/24);
      rad=r+sin(j*75.85+t*1.5)*sin(j*1.27+t)*11;
      C.lineTo(rad*cos(a),rad*sin(a));
    }
    C.strokeStyle='#ffc256';C.lineWidth=4;C.globalAlpha=weight*.25;C.stroke();
    C.strokeStyle='#ffebb0';C.lineWidth=1.25;C.globalAlpha=weight;C.stroke();
  }
  function aura(t,appear){
    const glow=Art.lights[tint],col=light[tint];
    const q=charge,fade=appear*(1-q*.45);
    image(glow,0,0,748,748,.14);
    image(glow,0,0,211,436,.25+q*.22);
    if(mode===0||mode===4){
      const R=mode===0?1:.84;
      image(Art.seals[tint],0,0,448*R,448*R,fade,-t*.083);
      circle(87,87,0,col,.48*fade,.9);
      circle(79,79,0,col,.28*fade,1);
      for(let i=0;i<10;i++){
        const a=i*TAU/10+t*.24;
        circle(194,194,0,col,.35*fade,.85,a,a+.21);
        circle(190,190,0,col,.47*fade,.9,-a,-a+.04);
        glint(172*cos(a),172*sin(a),17,Art.gold,fade*(.6+.4*sin(t+i)));
      }
      if(mode===0){
        for(let j=0;j<24;j++){
          const a=j*TAU/24-t*.09;
          image(glow,197*cos(a),197*sin(a),147,94,.16*fade,a);
          image(Art.gold,160*cos(a),160*sin(a),65,65,.13*fade);
        }
        for(let i=0;i<18;i++){
          const a=i*2.40+t*(.22+i*.005);
          const r=209+54*sin(t*.41+i*7);
          circle(r,r,0,i%4?col:'#ffcf6b',(.21+.17*sin(t+i))*fade,.95,a,a+.7);
          image(i%4?glow:Art.gold,r*cos(a),r*sin(a),4,35,.79*fade,a);
        }
      }
    }else if(mode===2){
      image(Art.seals[1],0,0,390,390,.67*fade,t*.16);
      magic.net(t,q,clamp(1-age),api.full,fade);
    }else if(mode===1){
      streams(t,fade);
    }else if(mode===3){
      C.save();C.translate(0,-199);C.scale(1,.248);
      image(Art.seals[1],0,0,680,680,.98*fade,t*.18);
      C.restore();
      image(Art.gold,0,-195,510,82,.41*fade);
      image(Art.white,0,-195,580,5,.6*fade);
      magic.thunder(t,q,clamp(1-age)*power,fade);
    }
    if(mode===4)magic.shield(t,q,trial?.active?trial.impact:clamp(1-age),fade);
    if(mode===0||mode===3){
      for(let j=0;j<4;j++){
        const a=t*.25+j*1.62,tick=Math.floor(t*12);
        const energy=dim.matches?0:pow((sin(t*3-j*5)+1)*.5,3)*fade;
        if(energy>.03)bolt(223+13*sin(a*5),a,a+1.12,tick+j,energy*.93);
      }
    }
    for(let j=0;j<146;j++){
      const [u,v,s,r]=grains[j+170];
      const p=(r+t*(.08+s*.12))%1;
      const a=u*TAU+t*(s-.5)*.29;
      const radius=(80+260*p)*(1-.45*q);
      const px=radius*cos(a),py=radius*sin(a);
      const alpha=sin(PI*p)*(.24+.5*v);
      image(j%3?glow:Art.gold,px,py,4+v*6,4+v*6,alpha);
      if(j%7===0)glint(px,py,9+v*16,Art.gold,alpha);
      if(mode===0||q>.25){
        image(j%6?glow:Art.gold,px,py,90+120*s,1.3+2.6*v,alpha*(.52+.45*q),a);
      }
    }
  }
  // A travelling helix with the input history as its moving axis.
  function dragon(f,t,lane){
    const sample=trail[Math.min(95,Math.floor(f*95))];
    const size=min(1.1,w/k/1050);
    const a=f*TAU*1.08-t*.95;
    const twist=f*16-t*2.1+lane*TAU/3;
    const radius=sin(f*PI)*(lane===0?6:lane>2?70:47);
    const active=clamp((3-idle)*1.35);
    const X=(sample.x-x)/k+(300-710*f)*size*(1-active*.75);
    const Y=(sample.y-y)/k+sin(a)*154*(1-active*.77);
    const angle=Math.atan2(-cos(a)*1045,710*size);
    return {X:X-sin(angle)*cos(twist)*radius,Y:Y+cos(angle)*cos(twist)*radius,
      Z:sin(twist)*radius,ang:angle-PI/2};
  }
  function streams(t,fade){
    for(let i=0;i<15;i++){
      C.beginPath();
      const lane=i%3+(i%5)*.05;
      for(let j=0;j<96;j++){
        const f=j/95;
        const p=dragon(f,t,lane+.23*sin(i+t+f*6));
        C.lineTo(p.X+sin(i*56)*9,p.Y+cos(i*56)*8);
      }
      C.strokeStyle=i%4?'#77ffe3':'#ffd985';
      C.lineWidth=i%3?.9:4.5;C.globalAlpha=fade*(i%3?.43:.085);C.stroke();
    }
  }
  // x/y are local to the moving focus, z controls projection and occlusion.
  function layout(b,t){
    const {i,q,r,u,v}=b;
    let X=0,Y=0,Z=0,ang=0,len=0,wid=.68,alpha=1,palette=tint;
    if(mode===0){
      const outer=i<48;
      if(i>=72)return null;
      const a=outer?i*TAU/48+t*.116-PI/2:i*TAU/24-t*.17;
      len=outer?(i%3===0?143:i%3===1?104:104):(i%2===0?66:54);
      let R=(outer?187:67)+len/2+sin(t*1.6+i*.52)*4;
      Z=sin(a*2+t*.4)*(outer?28:12);
      X=R*cos(a);Y=R*sin(a)*.989;
      ang=a-PI/2+(outer?.025:-.103);
      wid=outer?(i%3===0?.74:.70):.8;
      alpha=outer?(i%3===0?1:.91):.84;
    }else if(mode===1){
      const f=.062+.938*i/144,lane=i%4;
      ({X,Y,Z,ang}=dragon(f,t,lane));
      len=(50+49*v)*(1-.45*f);
      alpha=(1-f*.49)*(lane===0?1:.59);
      palette=lane===0?0:q>.3?2:0;
    }else if(mode===2){
      const n=api.full?24:12,j=i%3;
      if(i>=n*3)return null;
      const a=Math.floor(i/3)*TAU/n+t*(j===1?-.69:.63)+j*2;
      const R=api.full?261:240,tilt=.41+.12*sin(t*.4+j),rot=j*PI/3+t*.105;
      Z=sin(a)*85;
      const radial=R*(1-Z/1050);
      X=radial*(cos(a)*cos(rot)-tilt*sin(a)*sin(rot));
      Y=radial*(cos(a)*sin(rot)+tilt*sin(a)*cos(rot));
      ang=Math.atan2(Y,X)+PI/2;
      len=(api.full?80:112)*(1-charge*.58);
      alpha=.99-charge*.6;palette=1;
    }else if(mode===3){
      if(i>=72)return null;
      const p=(u+t*(.25+.32*q))%1;
      Z=r*320-160;
      X=(v-.5)*(min(w/k*.88,1010))*(1-.45*p);
      Y=(1-p)*495-185+sin(v*TAU)*26;
      ang=PI+X/1040;
      len=70+79*q;alpha=pow(sin(PI*p),.64);palette=i%8?1:0;
    }else{
      if(i>=72)return null;
      const j=i%3,n=(i-j)/3;
      const a=n*TAU/24+t*(j===1?-.83:.74);
      const rx=j===1?196:282,ry=j===1?180:115,phi=j===1?-.3:j===0?.57:-.57;
      X=rx*cos(a)*cos(phi)-ry*sin(a)*sin(phi);
      Y=rx*cos(a)*sin(phi)+ry*sin(a)*cos(phi);
      Z=sin(a)*(j===1?72:195);
      ang=phi+Math.atan2(ry*cos(a),-rx*sin(a))-PI/2+(j===1?PI:0);
      len=j===1?63:80;alpha=.85;palette=j===1?0:j===0?2:0;
    }
    return {X,Y,Z,ang,len,wid,alpha,palette};
  }
  function swords(t,flare){
    const drawn=[];
    for(let b of blades){
      const next=layout(b,t);
      const s=b.start;
      if(!next&&!s){b.pos=null;continue}
      let f=clamp((change-.2*b.q)/.85);
      f=f*f*(3-2*f);
      if(f<1){
        const from=s||{...next,X:0,Y:0,Z:0,alpha:0};
        const to=next||{...s,X:0,Y:0,Z:0,alpha:0};
        const curl=sin(f*PI)*52;
        b.pos={X:mix(from.X,to.X,f)+cos(b.i*9)*curl,Y:mix(from.Y,to.Y,f)+sin(b.i*9)*curl,
          Z:mix(from.Z,to.Z,f),ang:from.ang+f*Math.atan2(sin(to.ang-from.ang),cos(to.ang-from.ang)),
          len:mix(from.len,to.len,f),wid:mix(from.wid,to.wid,f),alpha:mix(from.alpha,to.alpha,f),
          palette:f>.5?to.palette:from.palette};
      }else {b.pos=next;b.start=null}
      if(b.pos)drawn.push(b.pos);
    }
    drawn.sort((a,b)=>a.Z-b.Z);
    C.save();
    const spread=mode===2?1-charge*.61-clamp(1-age)*.14:
      mode===4?1+charge*.08+flare*.15:1-charge*.59+flare*.43;
    if(mode===0||mode===4)C.rotate(charge*.65+flare*.21);
    for(const s of drawn){
      const {X,Y,Z,ang,len,wid,alpha,palette}=s;
      const proj=1050/(1050-Z);
      const px=X*proj*spread,py=Y*proj*spread;
      const length=len*proj*(1-charge*.28+flare*.16);
      const bright=alpha*clamp(.97+Z/540,.23,1);
      C.globalCompositeOperation='lighter';
      image(Art.lights[palette],px,py,length*.43,length*1.87,bright*.42,ang);
      if((mode!==0&&mode!==2)||flare>.05){
        image(Art.lights[palette],px+sin(ang)*length*.75,py-cos(ang)*length*.75,
          length*.086,length*2.65,bright*.54,ang);
      }
      C.globalCompositeOperation='source-over';
      image(Art.small[palette],px,py,length*.425*wid,length*1.132,bright,ang);
    }
    C.restore();
  }
  function mainSword(t,flare){
    const heroSize=[287,165,244,335,237][mode];
    const head=mode===1?dragon(0,t,0):null;
    const offset=head?.X??0;
    const height=head?.Y??sin(t*1.38)*6;
    const angle=head?.ang??(mode===3?PI:0);
    const L=heroSize*(1+charge*.17+flare*.16);
    C.save();C.translate(offset,height);C.rotate(angle);
    C.globalCompositeOperation='lighter';
    image(Art.lights[tint],0,0,L*.47,L*1.68,.47);
    image(Art.white,0,0,L*.14,L*1.55,.43);
    image(Art.gold,0,-L*.24,L*.6,L*.6,.45);
    C.globalCompositeOperation='source-over';
    image(Art.large[tint],0,0,L*.425,L*1.132,1);
    C.globalCompositeOperation='lighter';
    glint(0,-L*.24,41,Art.lights[tint],.76);
    glint(0,L*.496,61+10*sin(t*2),Art.lights[tint],.95);
    image(Art.white,0,L*.5,183,2.4,.7);
    C.restore();
  }
  function effects(t,flare){
    C.globalCompositeOperation='lighter';
    const glow=Art.lights[tint];
    if(charge>.01&&!(trial.active&&trial.page===2)){
      const r=345-charge*72;
      circle(r,r,0,'#ffe798',.27*charge,1);
      circle(r,r,0,'#ffe798',.97,2.3,-PI/2,-PI/2+TAU*charge);
      glint(r*sin(TAU*charge),-r*cos(TAU*charge),54,Art.gold);
      image(glow,0,0,410,410,.6*charge);
    }
    if(age<1.3){
      const f=age/1.3,wave=(1-pow(1-f,3))*power;
      circle(16+wave*590,16+wave*590,0,light[tint],.84*(1-f)**2,2);
      circle(12+wave*580,12+wave*580,0,'#fff1bc',.81*(1-f)**3,.8);
      image(glow,0,0,830*power,830*power,flare*.48);
      for(let i=0;i<104;i++){
        const [u,v,s]=grains[i];
        const r=(125+wave*(360+420*u)),a=i*2.4+v;
        streak(r*cos(a),r*sin(a),48+196*v,2+5*s,i%4?glow:Art.gold,(1-f)**2,a);
      }
    }
  }
  function render(ms){
    const elapsed=lastFrame?(ms-lastFrame)*.001:.016;
    const dt=min(.096,elapsed);
    lastFrame=ms;idle+=dt;age+=dt;change+=dt*(dim.matches?4:1);
    clock+=dt*(dim.matches?.22:1)*(1+charge*.85);
    const t=clock;
    if(trial.active)trial.update(min(.25,elapsed));
    charge=trial.active&&!trial.passed?(trial.page===2?(trial.down?.8:0):trial.growth)
      :holding?clamp((performance.now()-holdSince)*.00093):max(0,charge-dt*4.6);
    const flare=age<1.3?sin(min(PI,age*5.6))*exp(-age*2.3)*power:0;
    if(idle>2.6&&!holding){
      targetX=homeX+(auto?sin(t*.66)*k*88:0);
      targetY=homeY+(auto?cos(t*.78)*k*38:0);
    }
    const follow=1-exp(-dt*(idle>2.6?2.3:9.5));
    x+=(targetX-x)*follow;y+=(targetY-y)*follow;
    trailDt+=dt;
    while(trailDt>1/55){
      const tip=trail.pop();tip.x=x;tip.y=y;trail.unshift(tip);trailDt-=1/55;
    }
    C.setTransform(1,0,0,1,0,0);C.globalAlpha=1;C.globalCompositeOperation='source-over';
    C.drawImage(sky,0,0);C.setTransform(dpr,0,0,dpr,0,0);
    ambient(t);magic.leaves(t,w,h,flare);reflection(t);
    C.save();C.translate(x,y);C.scale(k,k);
    const p=trial.page;
    const bamboo=p===0&&!trial.passed;
    const guide=p===1&&!trial.passed;
    const emerging=p===0?clamp(trial.winTime*1.65):1;
    if(!bamboo&&!guide&&emerging>0){
      C.save();
      if(emerging<1)C.scale(emerging,emerging);
      if(p===4&&trial.picking)C.scale(.66,.66);
      if(p===3)C.scale(.82,.82);
      if(p===2)C.scale(.83,.83);
      aura(t,clamp(change*1.4));swords(t,flare);
      if(p!==4||trial.passed)mainSword(t,flare);
      effects(t,flare);
      C.restore();
    }
    if(trial.active)trial.paint(C,tools,t);
    C.restore();
    if(auto&&(activeTime+=elapsed)>=10){activeTime=0; api.next()}
    raf=requestAnimationFrame(render);
  }
  const api={
    full:false,
    attach(value){trial=value},
    point(a,b){
      if(trial.active){trial.point((a*w-homeX)/k,(b*h-homeY)/k);return}
      idle=0;
      targetX=homeX+(a-.5)*w*(compact?.69:.85);
      targetY=homeY+(b-homeY/h)*h*(compact?.55:.71);
    },
    center(){
      idle=20;targetX=homeX;targetY=homeY;
      if(trial.active){x=homeX;y=homeY;charge=0;age=10;holding=false;trail.forEach(p=>{p.x=x;p.y=y})}
    },
    set(n){
      if(n===mode)return;
      for(let b of blades)b.start=b.pos;
      mode=n;tint=[0,0,1,1,2][n];change=0;activeTime=0;
    },
    hold(){if(!holding)holdSince=performance.now();holding=true},
    release(cancel=false){
      if(!holding)return false;
      holding=false;
      if(cancel){charge=0;return false}
      charge=trial.active?1:clamp((performance.now()-holdSince)*.00093);
      power=(.53+.76*charge)*(dim.matches?.6:1);age=0;
      return {full:charge>=.99};
    },
    auto(v){auto=v;activeTime=0},
    next(){}
  };
  resize();if(!lake.complete)lake.addEventListener('load',paintSky);
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(raf);lastFrame=0;
    if(!document.hidden)raf=requestAnimationFrame(render);
  });
  raf=requestAnimationFrame(render);
  return api;
}
