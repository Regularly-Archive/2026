// Original cultivation vignette. The jade vessel, leaves and engraved pool
// are static paintings. Only the joints, liquid and charged air are animated.
const paintBamboo = (() => {
  const { PI, cos, sin, min, max, floor } = Math, tau = PI * 2;
  const sat = x => max(0, min(x, 1));
  function ease(x) { x = sat(x); return x * x * (3 - 2 * x); }
  function tile(w, h, paint) {
    const img = document.createElement('canvas');
    img.width = w * 2; img.height = h * 2;
    const c = img.getContext('2d');
    c.scale(2,2); c.translate(w / 2,h / 2);
    paint(c);
    return img;
  }
  function shape(c, d, fill, stroke, width = 1) {
    const p = new Path2D(d);
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p); }
  }
  function stops(g, colors) {
    colors.forEach((color,i)=>g.addColorStop(i / (colors.length-1),color));
    return g;
  }
  function line(c,x,y,X,Y,...colors) {
    return stops(c.createLinearGradient(x,y,X,Y),colors);
  }
  function dot(c,x,y,w,h,color) {
    const p = new Path2D(); p.ellipse(x,y,w,h,0,0,tau); c.fillStyle=color; c.fill(p);
  }
  function halo(color) {
    return tile(90,90,c=>dot(c,0,0,45,45,
      stops(c.createRadialGradient(0,0,0,0,0,45),['#ffffeb',color+'c9',color+'5a',color+'1a',color+'00'])));
  }
  function vessel(c) {
    c.translate(0,25);
    const inlay = line(c,-44,-16,40,16,'#ad752c','#fff9bb','#bf7f2f','#ffed97','#ae6c21','#fff9d1');
    const rim = line(c,-21,0,21,0,'#87521a','#eed577','#fff8bf','#9e5c17','#e9b454','#fff3ac','#704420');
    const glass = 'M-16 -108C-10 -63 -14 -51 -33 -39C-64 -18 -54 26 -28 39Q0 53 28 39C54 26 64 -18 33 -39C14 -51 10 -63 16 -108Z';
    const body = stops(c.createRadialGradient(9,-9,3,0,-4,55),
      ['#ccffab','#68e999','#12ba87','#017662','#013f39','#0fb483','#a8ffcd']);
    c.shadowColor = '#0cf5aa'; c.shadowBlur = 22;
    shape(c,glass,'#017c5c','#cdfcdf',1.2); c.shadowBlur=0;
    c.save(); c.clip(new Path2D(glass));
    c.fillStyle=body; c.fillRect(-54,-109,108,158);
    shape(c,'M-25 -111H26V-39Q7 -25 -25 -39Z',
      line(c,-17,0,17,0,'#b8fff0','#0e6f66','#013a37','#22a572','#6bfabd','#156956','#efffd9'));
    shape(c,'M-51 4C-39 -38 14 -11 32 -42C24 -13 -30 -24 -51 4M-23 42Q26 14 50 -29Q41 21 -23 42','#9cfff32c');
    for (let i=0;i<90;i++) {
      dot(c,45*sin(i*82),40*cos(i*9.8),.35+i%4*.13,.5,'#d1ffb960');
    }
    c.restore();
    for (const sign of [-1,1]) {
      c.save(); c.scale(sign,1);
      // Petals carved into the shoulder and around the base.
      shape(c,'M0 -35Q22 -36 25 -46Q26 -36 38 -32C26 -34 21 -12 5 -17Q16 -22 10 -29L0 -27Z',
            '#075445',inlay,1.25);
      shape(c,'M10 -21Q17 -21 23 -36Q25 -28 10 -21M26 -22Q42 -32 43 -18Q38 -25 26 -22',inlay);
      shape(c,'M0 45Q19 23 49 11Q44 36 20 42Z','#08583f',inlay);
      shape(c,'M0 40Q15 31 19 16Q22 23 17 30Q28 18 38 16Q34 22 21 29Q34 25 34 28Q15 30 0 40',inlay);
      shape(c,'M6 -9C16 -20 30 -7 30 8C29 19 39 13 43 0M28 -8Q35 -6 37 -13M2 26Q9 18 21 15',
            null,inlay,.95);
      shape(c,'M17 -12Q33 -19 37 -10Q28 -7 17 -12M30 6Q30 -6 44 -10Q41 0 30 6M19 2Q22 7 29 10Q18 13 19 2',inlay);
      c.restore();
    }
    shape(c,'M0 30Q-4 17 -13 7Q-16 -2 0 -17Q16 -2 13 7Q4 17 0 30Z','#075747',inlay,1.4);
    shape(c,'M0 17Q-18 1 0 -10Q18 1 0 17',body,'#ffed9b',1.2);
    shape(c,'M0 -10V16M-2 6L-7 1M1 9L8 -1',null,'#fff3a9',.8);
    shape(c,'M-21 40Q0 36 21 40L23 46Q0 50 -23 46Z',rim,'#ffe5ab',.9);
    for (const y of [-96,-66,-60]) {
      shape(c,'M-16 '+y+'q16 -3 32 0l1 3q-17 -3 -34 0Z',rim,'#ebd281',.75);
    }
    shape(c,'M-19 -110H19V-101Q0 -105 -19 -101Z',rim,'#f9f0af',1);
    dot(c,0,-110,19,5.3,rim); dot(c,0,-110,14.5,3.5,'#032227'); dot(c,-1,-111,11,1.7,'#31cd91');
    shape(c,'M8 -97Q6 -82 8 -69Q12 -74 10 -97M17 -38Q46 -30 47 -5Q37 -27 17 -38M-48 -16Q-47 17 -23 37Q-53 23 -48 -16',
          '#d2ffddad');
    dot(c,35,-23,3.8,2.1,'#ffffffc2'); dot(c,32,-18,1.1,1.1,'white');
  }
  function leaf(c,gold) {
    c.translate(-43,0);
    const edge=gold?'#ffe28b':'#94ffce';
    const light=gold?'#fff1a0':'#aeffaa';
    const base=gold?'#9a5626':'#005a47';
    const mid=gold?'#f0a932':'#1fc482';
    shape(c,'M0 0Q32 -22 82 9Q32 -4 0 0',line(c,0,0,82,9,base,mid,light),edge,.7);
    shape(c,'M0 0Q24 -6 82 9Q50 16 0 0',line(c,0,0,76,0,base,base,mid),edge,.45);
    shape(c,'M3 0Q30 -4 66 6',null,edge,.75);
  }
  function shaft(c,gold) {
    const band=gold?['#ffd35f','#97571a','#e19924','#ffea77','#ffffd0','#b46819','#ffe292']
                   :['#80ffb9','#035249','#0b9b64','#5be393','#cdfdb4','#179277','#74ffaf'];
    const surface=line(c,-10,0,10,0,...band);
    shape(c,'M-10 -34Q-7 -8 -10 34H10Q7 0 10 -34Z',surface,band[0],.85);
    shape(c,'M-10 -34Q0 -37 10 -34L12 -30Q0 -27 -12 -30Z',surface,'#efffb5',.9);
    shape(c,'M-10 -27Q-1 -24 10 -27M-6 -22L-7 28',null,band[1],.8);
    shape(c,'M-9 -32Q-1 -31 12 -32',null,'#fffeca',1.5);
  }
  function pool(c) {
    c.scale(1,.215);
    for(const r of [76,85,143,149,211,218,248]){
      c.beginPath(); c.arc(0,0,r,0,tau);
      c.strokeStyle = r%2 ? '#ffdf92b8' : '#9bffcee5';
      c.lineWidth=r===143?3.2:1.6; c.stroke();
    }
    for (let i=0;i<24;i++){
      c.rotate(tau/24);
      shape(c,'M0 -148Q-28 -167 0 -211Q28 -167 0 -148','#0ad3a020','#8decc7aa',1.8);
      shape(c,'M0 -160L-4 -174L0 -194L4 -174Z','#acffcebe');
      shape(c,'M0 -218L-8 -233L0 -247L8 -233Z',i%3?'#ffe8a33a':'#fff1a3','#ffe395',1.1);
    }
  }
  let ink;
  function palettes() {
    return { jar: tile(130,194,vessel), base: tile(508,116,pool),
      foliage: [false,true].map(g=>tile(92,34,c=>leaf(c,g))),
      poles: [false,true].map(g=>tile(26,76,c=>shaft(c,g))),
      mist: halo('#30f9ab'), light: halo('#ffb638') };
  }
  return function paintBamboo(c,t,progress,finished=0) {
    ink ||= palettes();
    c.save();
    const g=sat(progress), gild=ease((g-.44)*1.95), baseAlpha=c.globalAlpha;
    c.lineCap='round';
    const alpha = a=>c.globalAlpha=baseAlpha*sat(a);
    const glow = (x,y,w,h,a,hot=false)=>{
      alpha(a); c.drawImage(hot?ink.light:ink.mist,x-w/2,y-h/2,w,h);
    };
    const spark = (x,y,s,a,hot)=>{
      glow(x,y,s,s,a,hot); glow(x,y,1.5*s,.052*s,a); glow(x,y,.05*s,1.2*s,a);
    };
    c.globalCompositeOperation='lighter';
    glow(0,224,564,117,.45,gild>.58); glow(0,218,270,35,.7);
    alpha(.9); c.drawImage(ink.base,-254,166,508,116);
    for(let i=0;i<10;i++){
      const a=i*tau/10+t*.22;
      spark(cos(a)*217,224+sin(a)*47,14+sin(t+i)*6,.92,i%2);
    }
    glow(0,70,384,469,.16);
    glow(0,-55,420,550,gild*.23,true);

    // The bottle pivots about its rounded lower chamber. Locate the dripping
    // rim in world coordinates so motion never separates it from the fluid.
    const tilt=2.08+g*.32+.055*cos(t*1.3);
    const bx=-152-g*57, by=-169+sin(t*1.55)*7;
    const lipX=bx+110*sin(tilt), lipY=by-110*cos(tilt);
    const jarAlpha=1-ease(finished*2);
    glow(bx,by,281,253,.37*jarAlpha);
    for (let i=0;i<32;i++){
      const p=(i*.398+t*.22)%1;
      const a=i*25.8+t*.5;
      glow(bx+(59+106*p)*cos(a),by+(58+75*p)*sin(a),7,7,jarAlpha*sin(p*PI),i%4===0);
    }
    c.save(); c.translate(bx,by); c.rotate(tilt);
    c.globalCompositeOperation='source-over'; alpha(jarAlpha);
    c.drawImage(ink.jar,-65,-122,130,194); c.restore();
    glow(lipX,lipY,44,44,jarAlpha*.77);
    const fall=(p,s)=>[lipX+(p*15+s)*sin(PI*p)+(-10-lipX)*p,lipY+(218-lipY)*p*p];
    if(g>.01){
      for(let j=-1;j<=1;j++){
        const stream=new Path2D();
        for(let i=0;i<=24;i++)stream.lineTo(...fall(i/24,j*3+3*sin(t*4+i*.53)));
        alpha((j?.27:.67)*jarAlpha*sat(g*9)); c.lineWidth=j?1:2;
        c.strokeStyle='#92ffd5'; c.stroke(stream);
      }
    }
    for(let i=0;i<9;i++){
      const p=(t*1.25+i*.331)%1;
      const [x,y]=fall(p,i?sin(i*69)*11:0);
      const a=jarAlpha*(i?sat(g*5)*.77:1);
      glow(x,y,24,34,a);
      alpha(a); dot(c,x,y,i?1.45:3,i?2:4.7,'#bcffe2');
    }

    function branch(j,side,extent,density,hue) {
      c.save(); c.scale(side*extent,extent); c.rotate(.047*sin(t*1.3+j));
      alpha(density); shape(c,'M0 0Q48 -29 111 -30M36 -18Q45 -42 80 -51M71 -27Q94 -17 120 -17',
        null,hue>.6?'#f3c974':'#a3e8ac',1.9);
      const leaves=[[25,-13,-1.35,.87],[40,-22,-1,.97],[51,-35,-.74,.85],
        [71,-48,-.36,.93],[54,-22,.9,.91],[77,-27,.44,1.12],
        [98,-18,.75,1.12],[105,-30,-.16,1.06],[111,-28,.21,1.17]];
      for(let i=0;i<leaves.length;i++){
        const [x,y,a,k]=leaves[i];
        c.save(); c.translate(x,y); c.rotate(a+.085*sin(t*1.8+i+j)); c.scale(k,k);
        const gold=ease((hue-i*.025)*1.36);
        if(gold<1){alpha(density); c.drawImage(ink.foliage[0],-3,-17,92,34)}
        if(gold>0){alpha(density*gold);c.drawImage(ink.foliage[1],-3,-17,92,34)}
        c.restore();
      }
      c.restore();
    }
    function bamboo(side,angle,height,scale) {
      c.save(); c.translate(side*14,221); c.rotate(angle+.014*sin(t+side*3)); c.scale(scale,scale);
      const density=side?.81:1;
      for(let j=0;j<7;j++){
        const p=sat(height-j);
        if (!p) break;
        const hue=sat(gild*1.35-j*.055);
        const width=1-j*.055;
        c.globalCompositeOperation='source-over';
        const y=-j*65-p*65;
        alpha(density); c.drawImage(ink.poles[0],-13*width,y-4*p,26*width,76*p);
        if(hue>0){alpha(density*hue);c.drawImage(ink.poles[1],-13*width,y-4*p,26*width,76*p)}
        c.save(); c.translate(0,y);
        const direction=side||((j%2===0)?1:-1);
        if(p>.17&&(!side||j%2===1)){
          const spread=side?.81:.94;
          branch(j+side,direction,ease((p-.17)/.83)*(spread+.12*sin(j*3+2)),density,hue);
        }
        c.restore();
        c.globalCompositeOperation='lighter'; glow(1,y,49,20,.49*p,hue>.65);
      }
      c.translate(0,-height*65);
      c.globalCompositeOperation='source-over';
      for(let j=-1;j<2;j++){
        c.save(); c.rotate(-1.36+.41*j); c.scale(j?.75:1,1);
        alpha(1); c.drawImage(ink.foliage[0],-3,-17,92,34);
        alpha(gild); c.drawImage(ink.foliage[1],-3,-17,92,34); c.restore();
      }
      c.restore();
    }
    bamboo(-1,-.5,1.92+g*2.07,.75);
    bamboo(1,.54,2.22+g*2.39,.8);
    bamboo(0,.092,3.25+g*2.96,1);
    // Thin forked arcs are rooted at the nodes of the golden bamboo.
    const charge=sat((g-.52)*2.2);
    if(charge>0){
      c.save(); c.translate(0,221); c.rotate(.092);
      for(let j=0;j<5;j++){
        const f=j%2?1:-1, tick=floor(t*10)+j*33;
        const a=charge*(.62+.31*sin(t*6+j));
        const arc=new Path2D();
        for(let i=0;i<=24;i++){
          const p=i/24, jitter=sin(tick*19+i*67.3)*9;
          arc.lineTo(sin(PI*p)*(82+39*sin(j+j*t*.34)+jitter)*f,-65*(j+p)+sin(i*tick)*7);
        }
        c.strokeStyle='#ffb319'; alpha(a*.19); c.lineWidth=7; c.stroke(arc);
        c.strokeStyle='#fff3b4'; alpha(a);c.lineWidth=1.55;c.stroke(arc);
        spark(0,-65*(j+1),46,a,true);
      }
      c.restore();
    }
    for(let i=0;i<66;i++){
      const p=(t*(.085+.03*cos(i))+i*.733)%1;
      const x=(206-105*p)*cos(i*4+t*.45)+48*sin(t*.77+i*7);
      const y=230-p*(314+g*184);
      const size=(i%6===0?14:6)+3*sin(t*3+i);
      glow(x,y,size,size,sin(p*PI)*.96,i%2===1||gild>.68);
    }
    spark(-10,221,69,.89,g>.63);
    glow(0,222,529,6,.89,g>.63);
    if(finished>0)glow(0,12,220+finished*546,690,.66*sin(PI*finished),true);
    c.restore();
  };
})();
