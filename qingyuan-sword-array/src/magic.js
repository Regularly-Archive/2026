// In the plane of the spell. All points in these effects are local to the focus.
function makeMagic(C, image, circle, glint, reduced){
  const {sin,cos,PI,min,max}=Math, tau=2*PI;
  const green=Art.lights[0],gold=Art.gold,blue=Art.lights[2];
  const violet=document.createElement('canvas');
  violet.width=violet.height=160;
  const m=violet.getContext('2d'),g=m.createRadialGradient(80,80,0,80,80,80);
  g.addColorStop(0,'#ffbcff');g.addColorStop(.24,'#ad49efcc');g.addColorStop(1,'#4000ac00');
  m.fillStyle=g;m.fillRect(0,0,160,160);
  const sparks=new Map();
  const prn=i=>{const n=sin(i*124.81)*514.3;return n-Math.floor(n)};
  const stroke=(col,width,alpha)=>{
    C.globalAlpha=min(1,max(0,alpha));C.lineWidth=width;C.strokeStyle=col;C.stroke();
  };
  // Lightning follows the same channel for several frames. Forks start on its actual path.
  function arc(x0,y0,x1,y1,t,alpha,seed=0,fork=true){
    if(alpha<.015)return;
    const tick=Math.floor(t*(reduced.matches?1.4:7)),key=tick*199+seed*13;
    const dx=x1-x0,dy=y1-y0,d=Math.hypot(dx,dy);
    if(d<1)return;
    const n=fork?29:11;
    let last=0;
    C.beginPath();C.moveTo(x0,y0);
    const sub=[];
    for(let j=1;j<=n;j++){
      const a=j/n;
      const z=sin(a*PI)*min(40,d*.17)*(prn(key+j)-.5+.42*sin(14*a+key));
      const u=x0+dx*a-dy*z/d,v=y0+dy*a+dx*z/d;
      C.lineTo(u,v);
      if(fork&&(j===9||j===17)){
        const r=(z>=last?1:-1)*.24;
        sub.push([u,v,u+dx*.19-dy*r,v+dy*.19+dx*r]);
      }
      last=z;
    }
    stroke('#ffab31',fork?11:4,alpha*.12);
    stroke('#ffac22',fork?3.5:1.8,alpha*.51);
    stroke('#ffefba',fork?1.38:.84,alpha*.96);
    for(const [x,y,X,Y] of sub)arc(x,y,X,Y,t,alpha*.62,seed+3,false);
  }
  function thunder(t,q,blast,fade){
    C.save();C.globalCompositeOperation='lighter';
    const energy=.38+q*.62+blast*.77;
    const extent=360+blast*420;
    image(gold,0,-157,350,145,fade*(.31+q*.5));
    for(let i=0;i<7;i++){
      const dir=i%2?1:-1,a=t*(.6+.11*i)+i*2.5;
      const px=dir*(i*34+24+sin(a)*34);
      const py=-extent*cos(.45*i+.23);
      const intensity=(.62+.38*sin(t*3.1+i*2.4)) * energy*fade;
      arc(0,-156,px,py,t,intensity,i);
      image(gold,px,py,64,64,intensity);
    }
    if(blast>.01){
      for(let i=-1;i<2;i++)arc(0,-132,i*362,-682,t,blast*1.55,i+32);
      image(Art.white,0,-300,24,523,.51*blast);
      image(gold,0,0,600,700,.37*blast);
    }
    for(let i=0;i<3;i++){
      const a=i*tau/3+t;
      glint(228*cos(a),-202+54*sin(a),43,gold,.65+q*.25);
    }
    C.restore();
  }
  // Spatial cage in three planes. Its bronze threads rotate out of phase and
  // converge on the seal instead of detonating outwards.
  function net(t,q,blast,full,fade){
    C.save();C.globalCompositeOperation='lighter';
    const R=(full?261:240)*(1-.61*q-.14*blast);
    const n=full?24:12;
    for(let j=0;j<3;j++){
      C.save();C.rotate(j*PI/3+t*.105);
      const tilt=.41+.12*sin(t*.4+j),a0=t*(j===1?-.69:.63)+j*2;
      circle(R,R*tilt,0,'#ffc566',.7*fade,1.15);
      circle(R+5,R*tilt+5,0,'#ffd480',.31*fade,.7);
      for(let i=0;i<n;i++){
        const a=a0+i*tau/n, b=a+PI*(.72+.12*sin(t*.9+j));
        const ax=R*cos(a),ay=R*tilt*sin(a);
        C.beginPath();C.moveTo(ax,ay);
        C.quadraticCurveTo(-R*.12*sin(a),R*.12*cos(b),R*cos(b),R*tilt*sin(b));
        stroke('#ffcc73',.86+q*.6,(.18+.4*q+.19*cos(a)*cos(a)+blast)*fade);
        image(gold,ax,ay,13,13,.86*fade);
      }
      C.restore();
    }
    C.restore();
  }
  // Project a wireframe half-sphere onto the protective field.
  function shield(t,q,impact,fade){
    C.save();C.globalCompositeOperation='lighter';
    const R=227+q*52+impact*24;
    const alpha=(.45+q*.38+impact*.34)*fade;
    const glow=C.createRadialGradient(0,0,0,0,0,R);
    glow.addColorStop(0,'#10105000');glow.addColorStop(.68,'#0059b82d');
    glow.addColorStop(.96,'#2d89ea66');glow.addColorStop(1,'#65daffb0');
    C.fillStyle=glow;C.globalAlpha=min(1,alpha);C.beginPath();C.arc(0,0,R,0,tau);C.fill();
    circle(R,R,0,'#99edff',alpha,2);
    C.rotate(.42);C.beginPath();
    const turn=t*.33;
    for(let j=0;j<12;j++){
      const a=j*PI/12+turn;
      C.moveTo(R*sin(a),0);C.ellipse(0,0,Math.abs(R*sin(a)),R,0,0,tau);
    }
    for(let i=-7;i<=7;i++){
      const a=i*PI/16;C.moveTo(-cos(a)*R,sin(a)*R);C.lineTo(cos(a)*R,sin(a)*R);
    }
    stroke('#98e5ff',1,.21*alpha);
    for(let i=0;i<6;i++){
      const a=t*.47+i*tau/6;
      glint(R*cos(a),R*sin(a),45,blue,alpha);
    }
    C.restore();
  }
  function talisman(x,y,t,active,selected=false){
    C.save();C.translate(x,y);C.globalCompositeOperation='source-over';
    C.fillStyle=active?'#074941':'#152329';C.globalAlpha=.93;
    C.beginPath();C.arc(0,0,39,0,tau);C.fill();
    C.globalCompositeOperation='lighter';
    const hue=active?'#8fffde':'#ffd78a',shine=active?green:gold;
    image(shine,0,0,142,142,.32);
    circle(39,39,0,hue,.84,1.35);
    circle(34,34,0,hue,.5,.93);
    const s=(t*.68)%1;
    if(!active)circle(42+23*s,42+23*s,0,hue,(1-s)*.73,1.6);
    for(let i=0;i<4;i++)circle(46,46,0,hue,.91,2,t+i*PI/2,t+i*PI/2+.42);
    C.rotate(PI/4);C.globalAlpha=.7;C.strokeStyle=hue;C.lineWidth=1.5;
    C.strokeRect(-19,-19,38,38);
    C.rotate(-PI/4);
    C.beginPath();C.moveTo(0,-20);C.lineTo(8,1);C.lineTo(0,20);C.lineTo(-8,1);C.closePath();
    C.fillStyle=hue;C.globalAlpha=.85;C.fill();
    if(selected||active)glint(0,0,active?45:27,shine);
    C.restore();
  }
  function miasma(x,y,r,t,amount=1){
    C.save();C.translate(x,y);C.scale(r/100,r/100);
    C.globalCompositeOperation='source-over';
    const v=C.createRadialGradient(0,0,12,0,0,125);
    v.addColorStop(0,'#100526');v.addColorStop(.54,'#2b0e44e0');v.addColorStop(1,'#1b032b00');
    C.globalAlpha=amount;C.fillStyle=v;C.fillRect(-130,-130,260,260);
    C.globalCompositeOperation='lighter';
    image(violet,0,0,180,180,.48*amount);
    for(let i=0;i<26;i++){
      const a=i*2.4+t*(i%3===0?-.9:.77),r=54+18*sin(i*80+t);
      const X=cos(a)*r,Y=sin(a)*r;
      image(violet,X,Y,96,34,.34*amount,a+.87);
      C.beginPath();C.moveTo(X,Y);
      C.quadraticCurveTo(-Y*1.93,X*1.93,-X*.71,-Y*.71);
      stroke('#d179ff',.6+prn(i)*2,.41*amount);
    }
    image(violet,0,0,110,110,amount);
    glint(0,0,45,violet,amount);
    C.restore();
  }
  function leaves(t,w,h,blow){
    C.save();
    for(let i=0;i<26;i++){
      const z=prn(i+55),u=prn(i*9),a=t*(.4+z*.37)+i*14;
      let x=((u+t*(.016+z*.008))%1)*w+sin(a)*40;
      let y=((z+t*(.03+u*.023))%1)*h;
      x+=(x-w/2)*.33*blow;y+=(y-h*.4)*.36*blow;
      C.save();C.translate(x,y);C.rotate(.6+1.4*cos(a));
      C.scale(.35+.77*z,sin(a*2.7)*(.5+.8*z));
      C.globalAlpha=.21+.34*z;
      C.fillStyle=i%5?'#61b6a0':'#ebbf6b';
      C.beginPath();C.moveTo(-14,0);C.quadraticCurveTo(-2,-7,16,0);C.quadraticCurveTo(-1,2,-14,0);C.fill();
      C.restore();
    }
    C.restore();
  }
  return {arc,thunder,net,shield,talisman,miasma,violet,leaves};
}
