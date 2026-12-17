// All luminous surfaces are pre-rendered once, in the local coordinates of the object.
const Art = (() => {
  const tau = Math.PI * 2;
  const mint = ['#0edb96','#57ffbe','#b6ffe3','#eafff6','#026951','#062e36'];
  const sun = ['#f9962e','#ffcd59','#feeca6','#fff8dd','#a25b1d','#3c2122'];
  const ice = ['#1694fb','#67ceff','#b3eaff','#f0ffff','#124e89','#132b52'];
  function bitmap(width,height,paint){
    const image = document.createElement('canvas');
    image.width=width; image.height=height;
    const c=image.getContext('2d'); c.translate(width/2,height/2);
    paint(c);
    return image;
  }
  function path(c,d,fill,stroke,w=1){
    const shape=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(shape)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(shape)}
  }
  function gradient(c,x1,y1,x2,y2,colors){
    const g=c.createLinearGradient(x1,y1,x2,y2);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function glow(color){
    return bitmap(160,160,c=>{
      const g=c.createRadialGradient(0,0,0,0,0,80);
      for(const [k,v] of [[0,'ff'],[.12,'cf'],[.3,'75'],[.6,'27'],[1,'00']])g.addColorStop(k,color+v);
      c.fillStyle=g;c.fillRect(-80,-80,160,160);
    });
  }
  function blade(p,hero){
    const [a,b,m,lit,deep,night]=p;
    const scale=hero?3:1;
    return bitmap(180*scale,480*scale,c=>{
      c.scale(scale,scale);
      const gold=gradient(c,-45,-126,48,-96,['#964614','#ffdc84','#fff9c4','#c47c2a','#ffea8c','#fff6bb','#ae6121']);
      const metal=gradient(c,-10,0,10,0,['#ffefaf','#a16222','#4f2a15','#dda449','#fff2b0','#b66e1b']);
      const body=hero?'M0 212 L-11 167 L-15 -54 L-19 -69 L-12 -97 L12 -97 L19 -69 L15 -54 L11 167Z':'M0 212 L-16 149 L-20 -87 L-14 -103 L14 -103 L20 -87 L16 149Z';
      const shine=gradient(c,0,-92,0,212,[deep,a,m,b,lit]);
      const sheen=gradient(c,0,-92,0,212,[night,deep,a,deep,b]);
      // Faceted translucent blade with a narrow ridge and luminous cutting edges.
      c.shadowColor=a; c.shadowBlur=scale*(hero?14:23);
      path(c,body,shine,lit,hero?1.7:4);
      c.shadowBlur=0;
      c.save();c.clip(new Path2D(body));
      path(c,'M0 212V-110H-26V-61Z',sheen);
      path(c,'M0 212L-14 167L-19 -65L-9 -58Z',m);
      path(c,'M0 212L11 142L18 -73L10 -60Z',lit);
      path(c,'M0 212L-3 -87H2Z',lit);
      path(c,'M0 197L-1 -110H3Z',hero?'#ffeb9e':lit);
      if(hero){
        for(let side of [-1,1]){
          c.save();c.scale(side,1);
          path(c,'M0 -21L11 -53L9 50L3 86L4 -9L1 2Z',deep+'bf');
          path(c,'M1 -56L11 -69L7 -42L7 7L4 28L4 -39L0 -28M1 70L7 48L5 74L1 86',null,'#fced9a',.9);
          path(c,'M13 -32L11 93L5 160L6 71Z',m+'c0');
          c.restore();
        }
        for(let i=0;i<6;i++){
          c.save();c.translate(0,-22+i*17);c.scale(.9-i*.055,.95);
          path(c,'M0 -6L4 0L0 6L-4 0Z',night,'#feeb9d',1);
          path(c,'M0 -3L1 0L0 3L-1 0Z',lit);
          c.restore();
        }
      }
      c.restore();
      path(c,body,null,lit,hero?1.15:3.6);
      // Wrapped grip, stepped bronze ferrules and split jade finial.
      path(c,'M-9 -174L-8 -121L8 -121L9 -174Z',night,gold,2);
      path(c,'M0 -179V-118',null,a,3);
      for(let y=-169;y<-121;y+=7){
        path(c,'M-8 '+y+'l8 5 8 -5',null,gold,hero?1.6:3);
      }
      for(let y of [-180,-175,-126,-121])path(c,'M-12 '+y+'h24v4h-24Z',metal,'#ffebbc',.8);
      path(c,'M0 -212Q6 -190 14 -187L9 -179L0 -175L-9 -179L-14 -187Q-6 -190 0 -212Z',gold,'#ffe0a1',1);
      path(c,'M0 -203L7 -187L0 -181L-7 -187Z',deep,night,1);
      path(c,'M0 -199L3 -187L0 -184L-3 -187Z',m);
      // Mirrored cloud-scroll quillons around an illuminated stone.
      for(let side of [-1,1]){
        c.save();c.scale(side*(hero?1:1.16),1);
        path(c,'M0 -125Q14 -120 32 -105Q42 -97 61 -105Q55 -90 38 -89Q28 -88 22 -93L14 -78L0 -54Z',gold,'#fff3b8',1.3);
        path(c,'M0 -118Q22 -103 37 -99L48 -99Q34 -90 20 -98L13 -85L0 -68Z',night);
        path(c,'M3 -113L18 -102L10 -92L6 -102Z',a);
        if(hero){
          path(c,'M8 -116Q24 -117 37 -107Q50 -96 65 -115Q60 -98 47 -99Q37 -100 28 -106L20 -99Z',gold,'#fff1bc',1);
          path(c,'M15 -97Q35 -84 48 -91Q41 -80 30 -81Q25 -76 23 -65Q11 -84 15 -97Z',gold,'#fff5bd',1);
          path(c,'M18 -92Q24 -86 36 -86Q25 -85 22 -76Z',deep);
          path(c,'M5 -112Q44 -91 53 -101M13 -115L34 -105',null,'#fff3ac',1.4);
          path(c,'M0 -91L19 -104L11 -65L0 -42',metal,'#ffdc78',1);
          path(c,'M0 -92L12 -95L6 -66L0 -55',night);
        }
        c.restore();
      }
      path(c,'M0 -124L17 -102L0 -68L-17 -102Z',gold,'#ffeb9e',1);
      path(c,'M0 -117L12 -102L0 -78L-12 -102Z',night,'#7d4723',1);
      c.shadowColor=b;c.shadowBlur=8*scale;
      path(c,'M0 -112L8 -101L0 -85L-8 -101Z',b,m,2);
      path(c,'M0 -111L-7 -101L0 -86Z',deep);
      path(c,'M0 -109L3 -101L0 -93L-3 -101Z',lit);
    });
  }
  function circle(c,r,color,w=1,lo=0,hi=tau){
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.arc(0,0,r,lo,hi);c.stroke();
  }
  function seal(p){
    const [,b,m]=p;
    return bitmap(1120,1120,c=>{
      c.scale(2.5,2.5);
      const gold='#ffd585',ivory='#fff1ba';
      // Concentric rings, radial engraving and eight rotating trigrams.
      for(const [r,a,w] of [[94,'68',.8],[97,'af',1],[135,'a6',1],[140,'90',.55],[144,'df',1.35],[168,'96',.8],[171,'e8',1.15],[177,'64',.8],[187,'5a',.7]]){
        circle(c,r,(r<140?b:gold)+a,w);
      }
      c.save();c.setLineDash([1,3]);circle(c,173.7,gold+'ad',2);c.restore();
      for(let i=0;i<8;i++){
        c.save();c.rotate(i*tau/8);
        circle(c,183,gold+'99',.8,.03,.23);
        circle(c,183,gold+'99',.8,.555,.755);
        for(let j=0;j<3;j++){
          const y=-162+j*5;
          c.fillStyle=ivory;
          if([7,3,5,1,0,4,2,6][i] & (1<<j))c.fillRect(-12,y,24,2.3);
          else{c.fillRect(-12,y,10,2.3); c.fillRect(2,y,10,2.3)}
        }
        path(c,'M0 -189L5 -182L0 -176L-5 -182Z',gold+'bc',ivory,.6);
        path(c,'M0 -144L7 -135L0 -128L-7 -135Z',null,gold,1);
        path(c,'M0 -142V-94M-5 -139L0 -121L5 -139',null,m+'93',.8);
        c.rotate(tau/16);
        path(c,'M-7 -156L0 -165L7 -156L0 -147Z',null,gold,.9);
        path(c,'M-3 -156L0 -159L3 -156L0 -153Z',gold);
        for(let j of [-1,1]){
          c.save();c.scale(j,1);
          path(c,'M11 -156Q26 -157 40 -152M14 -153Q24 -154 30 -152M13 -159Q26 -159 33 -157',null,gold+'bf',.8);c.restore();
        }
        c.restore();
      }
      for(let i=0;i<2;i++){
        c.beginPath();
        for(let j=0;j<=8;j++){
          const a=(i*.5+j)*tau/8;
          c.lineTo(Math.cos(a)*134,Math.sin(a)*134);
        }
        c.strokeStyle=m+'7a';c.lineWidth=.85;c.stroke();
      }
      for(let i=0;i<96;i++){
        c.rotate(tau/96);
        c.fillStyle=m+'9c'; c.fillRect(-.55,-117,1.1,i%3?4:8);
      }
    });
  }
  const palettes=[mint,sun,ice];
  const lights=palettes.map(p=>glow(p[0]));
  // Pre-filter thin gold lines for small projections. A single bilinear resize
  // from full resolution would make the engraving flicker while turning.
  function levels(img){
    const result=[img];
    while(img.height>90){
      const source=img;
      img=bitmap(Math.round(source.width/2),Math.round(source.height/2),ctx=>{
        const {width:w,height:h}=ctx.canvas;
        ctx.drawImage(source,-w/2,-h/2,w,h);
      });
      result.push(img);
    }
    return result;
  }
  const small=palettes.map(p=>levels(blade(p,false)));
  const large=palettes.map(p=>levels(blade(p,true)));
  const seals=palettes.map(p=>levels(seal(p)));
  return {palettes,lights,small,large,seals,white:glow('#edfff1'),gold:glow('#ffba4b')};
})();
