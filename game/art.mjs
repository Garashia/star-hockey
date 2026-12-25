// All the rink artwork is generated once, in table coordinates.
const tau = 2 * Math.PI;
const team = ['#25e7ff', '#ff3795'];
const light = ['#c0ffff','#ffd0ed'];
const dark = ['#0079ff','#fc0876'];
const lerp = (a,b,t) => a+(b-a)*t;
function layer(w, h, scale) {
  const c=document.createElement('canvas');
  c.width=w*scale; c.height=h*scale;
  const ctx=c.getContext('2d');
  ctx.scale(scale,scale);
  return ctx;
}
function stops(g, colors) {
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
  return g;
}
function rad(c,x,y,r,...colors) {
  return stops(c.createRadialGradient(x,y,0,x,y,r),colors);
}
function line(c,x,y,x2,y2,color,w=1){
  c.beginPath(); c.moveTo(x,y); c.lineTo(x2,y2); stroke(c,color,w);
}
function stroke(c,color,w){
  c.strokeStyle=color;c.lineWidth=w;c.stroke();
}
function disk(c,x,y,r,color,w=0){
  c.beginPath();c.arc(x,y,r,0,tau);
  if(w) stroke(c,color,w); else {c.fillStyle=color;c.fill()}
}
function poly(c,points,color,w=0) {
  c.beginPath(); for(const p of points)c.lineTo(...p); c.closePath();
  if(w) stroke(c,color,w); else {c.fillStyle=color;c.fill()}
}
function gloss(c,x,y,r,color){
  disk(c,x,y,r,rad(c,x,y,r,color+'ff',color+'50',color+'10',color+'00'));
}
export function makeTable(){
  const c=layer(1080,620,2);
  c.translate(40,40);
  const grad=(...colors)=>stops(c.createLinearGradient(0,0,1000,0),colors);
  const neon=grad('#03dfff','#32dcff','#6987ff','#a17bff','#ff469d','#ff268b','#ff2994');
  const bright=grad('#d0ffff','#aeffff','#e4caff','#ffb7db','#ffd1ea');
  const outline=(inset=0)=>{
    c.beginPath();c.roundRect(inset,inset,1000-2*inset,540-2*inset,70-inset);
  };
  // Subtle colour wash on a translucent star field.
  c.save();outline();c.clip();
  c.fillStyle=grad('#041329ee','#071a37ed','#0a1030ef','#220d31ed','#280d2ced');
  c.fillRect(0,0,1000,540);
  for(let i=0;i<2;i++){
    const x=i*1000;
    disk(c,x,270,535,rad(c,x,270,535,dark[i]+'3e',dark[i]+'15',dark[i]+'00'));
  }
  // Faint honeycomb etched into the glass.
  c.beginPath();
  const size=16;
  for(let row=-1;row<22;row++)for(let col=-1;col<44;col++){
    let x=500+1.5*size*(col-20), y=270+(row-10+Math.abs(col%2)*.5)*size*Math.sqrt(3);
    c.moveTo(x+size,y);
    for(let j=1;j<4;j++)c.lineTo(x+size*Math.cos(j*tau/6),y+size*Math.sin(j*tau/6));
  }
  stroke(c,grad('#4cb6ff24','#60b8ff12','#98adff10','#db87ff12','#fe64a626'),.76);
  let seed=187;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let j=0;j<1000;j++){
    const x=random()*1000,y=random()*540,r=.3+random()**4*.95;
    c.globalAlpha=.15+random()*.55;
    disk(c,x,y,r,'#cbddff');
    if(j%27===0){
      gloss(c,x,y,r*9,'#879aff');
      line(c,x-r*4,y,x+r*4,y,'#c6ceff',.7);
      line(c,x,y-r*4,x,y+r*4,'#c6ceff',.7);
    }
  }
  c.globalAlpha=1;
  // Baseline, goal creases and face-off markings.
  for(let i=0;i<2;i++){
    c.save(); if(i){c.translate(1000,0); c.scale(-1,1)}
    c.translate(0,270);
    disk(c,0,0,194,team[i]+'07');
    disk(c,0,0,194,team[i]+'68',1.9);
    c.setLineDash([4,7]);disk(c,0,0,182,team[i]+'59',1);
    c.setLineDash([]);disk(c,0,0,202,team[i]+'34',.8);
    for(const s of [-1,1]){
      line(c,0,s*145,87,s*145,team[i]+'44',1.3);
      line(c,0,s*149,55,s*149,team[i]+'24',1);
      for(let k=0;k<3;k++){
        const x=65+k*9;
        line(c,x,s*212,x+6,s*204,team[i]+'65',3);
      }
      // Small face-off spots in each quadrant.
      c.save();c.translate(278,s*154);
      disk(c,0,0,4,team[i]+'66');
      disk(c,0,0,27,team[i]+'3e',1.2);
      for(let n=0;n<4;n++){
        line(c,22,0,33,0,team[i]+'74',1.4);c.rotate(tau/4);
      }
      c.restore();
    }
    for(let n=-15;n<=15;n++){
      c.save();c.rotate(n*.091);
      line(c,194,0,n%5?199:205,0,team[i]+'7a',n%5?1:2);
      c.restore();
    }
    c.restore();
  }
  c.save();c.translate(500,270);
  for(let s of [-1,1]){
    for(let j=116;j<268;j+=21)line(c,0,s*j,0,s*(j+11),'#c3b6ff8a',2.4);
    line(c,0,s*270,0,s*247,'#e4d9ff',3);
    for(let j=0;j<3;j++){
      const x=s*(128+j*15);
      poly(c,[[x,0],[x+11*s,-11],[x+17*s,-11],[x+6*s,0],[x+17*s,11],[x+11*s,11]],s<0?'#63dfff34':'#ff70bf34');
    }
  }
  const split=stops(c.createLinearGradient(-103,0,103,0),['#52dfff','#b89cff','#ff6ab0']);
  c.globalAlpha=.61;disk(c,0,0,103,split,2);
  c.globalAlpha=.28;disk(c,0,0,96,split,1);
  c.globalAlpha=.45;
  for(let n=0;n<72;n++){
    c.save(); c.rotate(n*tau/72);
    line(c,94,0,n%3===0?86:91,0,'#b6bcff',n%3===0?1.6:1);c.restore();
  }
  c.globalAlpha=.78;
  for(let n=0;n<4;n++){
    c.beginPath();c.arc(0,0,103,n*tau/4-.1,n*tau/4+.1);stroke(c,split,4);
  }
  c.restore(); c.restore();
  // Machined metal perimeter, light pipes and joints.
  const edge=(inset,w,color,blur=0,shadow='#576dff')=>{
    outline(inset); c.shadowColor=shadow; c.shadowBlur=blur*2;
    stroke(c,color,w);c.shadowBlur=0;
  };
  edge(-9,22,'#02051d',14,'#000014');
  edge(-9,19,grad('#2b90c9','#536baa','#823d77','#dd528e'));
  edge(-9,17,grad('#0b2341','#0e1237','#191136','#380f34'));
  edge(-14,4,grad('#0d5c85','#293360','#77315e','#8a1b57'));
  edge(-14,1.5,neon,6);
  edge(-9,4,'#020921');
  edge(-5,4,grad('#137fbc','#3d427e','#aa2869'));
  for(let i=0;i<2;i++){
    c.save(); if(i){c.translate(1000,0);c.scale(-1,1)}
    for(const top of [true,false]){
      c.save(); if(!top){c.translate(0,540);c.scale(1,-1)}
      c.lineJoin='round';c.lineCap='round';
      for(const [x,length] of [[104,80],[329,100]]){
        poly(c,[[x-16,-18],[x+length+16,-18],[x+length+6,-6],[x-6,-6]],'#070d26');
        line(c,x-6,-10,x+length+6,-10,dark[i],4);
        c.shadowColor=team[i]; c.shadowBlur=16;
        line(c,x,-11,x+length,-11,light[i],3.2);c.shadowBlur=0;
      }
      for(let j=0;j<7;j++){
        line(c,229+j*8,-7,234+j*8,-13,team[i]+'a0',1.7);
      }
      for(const x of [73,208,303,455]){
        disk(c,x,-10,3.8,'#03081a');disk(c,x,-10,2,'#abbde0');
        line(c,x-1,-9,x+1,-11,'#192651',1);
      }
      c.beginPath(); c.arc(70,70,80,Math.PI+.22,Math.PI*1.5-.22);
      stroke(c,team[i],5);stroke(c,light[i],2);
      line(c,-10,100,-10,166,team[i],5);line(c,-10,102,-10,164,light[i],2.3);
      c.restore();
    }
    for(let j=0;j<12;j++){
      line(c,-13,201+12*j,-7,201+12*j,team[i]+'88',4);
    }
    c.restore();
  }
  edge(0,8,neon,14,'#7750ff');
  edge(0,5,neon,7,'#6ac9ff');
  edge(0,2.4,bright);
  edge(6,1,grad('#14dfff90','#8077ff45','#ff299490'));
  for(const y of [0,540]){
    c.save();c.translate(500,y);if(y)c.scale(1,-1);
    poly(c,[[-35,-19],[35,-19],[22,-3],[-22,-3]],'#090e24');
    poly(c,[[-32,-18],[32,-18],[21,-6],[-21,-6]],'#39406b');
    poly(c,[[-28,-16],[28,-16],[19,-8],[-19,-8]],'#171535');
    for(let n=-1;n<=1;n++)line(c,n*8,-14,n*8,-10,'#c7bbff',3);
    c.restore();
  }
  return c.canvas;
}

export function makePad(i){
  const c=layer(140,140,4);
  c.translate(70,70);
  const deep=i?'#9f0048':'#0048a2', mid=i?'#f20c71':'#008aff', pale=i?'#ff84b6':'#68ffff';
  const linear=(...a)=>stops(c.createLinearGradient(-18,-32,17,32),a);
  gloss(c,0,0,68,dark[i]);gloss(c,0,0,54,team[i]);
  c.shadowColor='#00061c';c.shadowBlur=20;c.shadowOffsetY=18;
  disk(c,0,0,35,'#040526'); c.shadowBlur=c.shadowOffsetY=0;
  disk(c,0,0,34,linear(pale,deep,mid,deep,'#220b49',mid));
  disk(c,0,0,34,team[i],1.6);
  disk(c,0,-1.5,32,linear('#ffffff',pale,team[i],mid));
  disk(c,0,-1.5,30.5,linear(pale,mid,deep,mid));
  disk(c,0,-2,28,'#080e29');
  disk(c,0,-2,26.5,linear(mid,deep,mid,deep));
  disk(c,0,-2,25,linear('#182956','#040723','#101036'));
  c.save();c.translate(0,-2);
  for(let j=0;j<24;j++){
    c.rotate(tau/24);
    line(c,26.5,0,30.5,0,j%3?'#0d133f7a':light[i],j%3?1:1.7);
  }
  c.restore();
  c.shadowColor=team[i];c.shadowBlur=16;
  disk(c,0,-2,24,light[i],2.2);c.shadowBlur=0;
  disk(c,0,-2,21,linear(pale,mid,deep,'#030728'));
  disk(c,0,-2,18.5,rad(c,-6,-12,34,pale,team[i],mid,deep));
  disk(c,0,-2,18,team[i],1.1);
  c.save();c.translate(0,-2);if(i)c.scale(-1,1);
  c.shadowColor=deep;c.shadowBlur=9;c.lineJoin='round';
  for(let j of [-7,2]){
    c.beginPath();c.moveTo(j,-8);c.lineTo(j+6.4,0);c.lineTo(j,8);stroke(c,'#fff',3.6);
  }
  c.restore();
  return c.canvas;
}
export function makeGlow(color){
  const c=layer(160,160,1);
  gloss(c,80,80,80,color);return c.canvas;
}
export function makeStar(){
  const c=layer(96,96,5);c.translate(48,48);
  const pts=Array.from({length:10},(_,j)=>{
    const a=j*tau/10,r=j%2?15.7:30;
    return [Math.sin(a)*r,-Math.cos(a)*r];
  });
  function shape(){
    c.beginPath();
    pts.forEach(([x,y],i)=>{
      const [u,v]=pts[(i+9)%10],[a,b]=pts[(i+1)%10],t=i%2?.095:.15;
      c.lineTo(lerp(x,u,t),lerp(y,v,t));
      c.quadraticCurveTo(x,y,lerp(x,a,t),lerp(y,b,t));
    });
    c.closePath();
  }
  c.lineJoin='round';c.save();c.translate(0,2);shape();
  c.shadowBlur=35;c.shadowColor='#ff8a00';stroke(c,'#ff8300',4);
  c.restore();shape();stroke(c,'#ffdd51',4);
  c.fillStyle='#ffda22';c.fill();
  c.save();c.clip();
  const colors=['#fffba0','#ffbf0a','#ffed4b','#ff9f00','#ffdf16','#ffb000','#ffe843','#ffba00','#ffffa3','#ffec30'];
  pts.forEach((p,i)=>poly(c,[[0,-2],p,pts[(i+1)%10]],colors[i]));
  disk(c,-3,-4,20,rad(c,-3,-4,20,'#fffec6b3','#ffff9400'));c.restore();
  shape();stroke(c,'#ffffb3',2.5);
  return c.canvas;
}
