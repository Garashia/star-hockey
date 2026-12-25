import * as T from 'three';
import {makeHole} from './holes.mjs';
import {makeTable, makePad, makeStar, makeGlow} from './art.mjs';
import {GOAL_TIME} from './physics.mjs';

const W=1080,H=620, PI=Math.PI, TAU=2*PI;
const color=['#42f3ff','#ff4da1'], ice=['#b7fbff','#ffadd4'];
const clamp=(t)=>Math.max(0,Math.min(t,1));
const unit=new T.PlaneGeometry(1,1);
const FALL_TIME=.40, TRAIL_SAMPLES=65;

function sparkTexture(){
  const el=document.createElement('canvas');
  el.width=el.height=64;
  const ctx=el.getContext('2d');
  const g=ctx.createRadialGradient(32,32,0,32,32,32);
  for(const [s,c] of [[0,'#fff'],[.22,'#fff'],[.38,'#ffffffaa'],[.6,'#ffffff35'],[1,'#ffffff00']]) g.addColorStop(s,c);
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return el;
}
function texture(canvas){
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return map;
}
// The entire layout follows the camera. Physics never changes coordinate systems.
export class Arena {
  constructor(canvas) {
    this.canvas=canvas;
    this.items=[];
    this.parts=[];
    this.trail=[];
    this.angle=0;
    this.flare=[0,0];
    this.scene=new T.Scene();
    this.cam=new T.OrthographicCamera(-540,540,310,-310,.1,500);
    this.cam.position.z=200;
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
    if(gl){
      this.renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:false});
      this.renderer.setClearColor(0x000000,0);
    }else{
      this.ctx=canvas.getContext('2d');
    }
    this.put(makeTable(),500,270,W,H);
    this.holes=[0,1].map(i=>this.put(makeHole(i)));
    this.beams=[0,1].map(i=>this.put(makeGlow(color[i])));
    this.sparks=sparkTexture();
    if(gl) {
      // All orbiting dust, impacts, guides and the comet tail in one draw call.
      const mat=new T.MeshBasicMaterial({map:texture(this.sparks),transparent:true,
        blending:T.AdditiveBlending,depthWrite:false,depthTest:false});
      const cloud=this.cloud=new T.InstancedMesh(unit,mat,720);
      cloud.renderOrder=this.items.length;cloud.instanceMatrix.setUsage(T.DynamicDrawUsage);
      cloud.frustumCulled=false;this.scene.add(cloud);
      this.matrix=new T.Matrix4();this.tint=new T.Color();
    }
    this.pads=[0,1].map(i=>this.put(makePad(i),0,0,140,140));
    this.glow=this.put(makeGlow('#ffb70d'));
    this.star=this.put(makeStar(),500,270,96,96);
    this.t=0;
  }

  put(img,x=0,y=0,w=1,h=w){
    const obj={img,x,y,w,h,angle:0,alpha:1};
    if(this.renderer){
      const mat=new T.MeshBasicMaterial({map:texture(img),transparent:true,depthWrite:false,depthTest:false});
      obj.node=new T.Mesh(unit,mat);
      obj.node.renderOrder=this.items.length+(this.cloud?1:0);
      this.scene.add(obj.node);
    }
    this.items.push(obj);return obj;
  }
  resize(vertical,width,height){
    this.vertical=vertical;
    this.w=vertical?H:W;this.h=vertical?W:H;
    this.cam.left=-this.w/2;this.cam.right=this.w/2;
    this.cam.top=this.h/2;this.cam.bottom=-this.h/2;
    this.cam.rotation.z=vertical?-PI/2:0;
    this.cam.updateProjectionMatrix();
    const ratio=Math.min(2,window.devicePixelRatio||1,2048/Math.max(width,height));
    width=Math.round(width*ratio);height=Math.round(height*ratio);
    if(this.renderer) this.renderer.setSize(width,height,false);
    else {this.canvas.width=width;this.canvas.height=height}
  }
  point(x,y) {
    return this.vertical?[(y+40)/H,1-(x+40)/W]:[(x+40)/W,(y+40)/H];
  }
  fromScreen(x,y){
    const r=this.canvas.getBoundingClientRect();
    const u=(x-r.left)/r.width,v=(y-r.top)/r.height;
    return this.vertical?[(1-v)*W-40,u*H-40]:[u*W-40,v*H-40];
  }
  place(el,x,y){
    const p=this.point(x,y);
    el.style.left=(p[0]*100)+'%';el.style.top=(p[1]*100)+'%';
  }
  clear(){
    this.trail.length=this.parts.length=0;this.angle=0;this.flare=[0,0];this.infall=null;
  }
  burst(type,data) {
    const n=type==='goal'?90:type==='hit'?25:13;
    if(type==='hit') this.flare[data.i]=1;
    if(type==='goal'){
      this.flare[data.conceded]=1;
      const q=data.entry,dx=q.x-data.x,dy=q.y-data.y;
      this.infall={r:Math.hypot(dx,dy),a:Math.atan2(dy,dx),
        spin:Math.sign(dx*q.vy-dy*q.vx)||-1};
    }
    for(let i=0;i<n;i++){
      const a=Math.random()*TAU;
      const speed=(Math.random()*.8+.2)*(n===90?470:320);
      const life=(Math.random()*.6+.4)*(n===90?.86:.43);
      this.parts.push({x:data.x,y:data.y,vx:speed*Math.cos(a),vy:speed*Math.sin(a),angle:a,
        color:i%3===0?'#fffad6':i%3===1?'#ffbc23':color[data.i??data.conceded??+(data.x>500)],life,ttl:life});
    }
  }
  // Once the goal has been counted, continue from the actual point of
  // entry, preserving the direction of the star's angular momentum.
  starPose(game){
    const p=game.puck;
    if(game.state!=='goal'||!this.infall)return {x:p.x,y:p.y,scale:game.state==='over'?0:1};
    const f=clamp((GOAL_TIME-game.timer)/FALL_TIME);
    const a=this.infall.a+this.infall.spin*(2.1*f+3.2*f*f);
    const r=this.infall.r*(1-f);
    return {x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r,scale:1-f};
  }
  sample(game){
    if(game.state!=='play'&&game.state!=='goal'){this.trail.length=0;return}
    const p=game.puck,q=this.starPose(game);
    if(!q.scale){this.trail.length=0;return}
    this.trail.unshift(q);
    if(this.trail.length>TRAIL_SAMPLES)this.trail.pop();
    this.angle+=Math.sign(p.vx||1)*Math.hypot(p.vx,p.vy)/23000;
    if(game.state==='goal')this.angle+=this.infall.spin*.09;
  }
  // Draw the exact past path at fixed physics intervals. The trail has a
  // maximum length as well as a lifetime, so fast returns stay legible.
  drawTrail(scale){
    let distance=0;
    for(let k=1;k<this.trail.length;k++){
      const p=this.trail[k-1],q=this.trail[k],dx=p.x-q.x,dy=p.y-q.y;
      const length=Math.hypot(dx,dy);
      distance+=length;
      const fade=1-Math.max(k/TRAIL_SAMPLES,distance/300);
      if(fade<=0||length>28)break;
      const u=fade*scale;
      const x=(p.x+q.x)/2,y=(p.y+q.y)/2,angle=Math.atan2(dy,dx);
      const span=length*2.8+3;
      this.particle(x,y,span*1.45,44*u+9,'#ff8b17',u*.38,angle);
      this.particle(x,y,span,13*u+4,'#ffdf67',u*.93,angle);
      if(k%3===0){
        this.particle(q.x+Math.sin(k*26)*15,q.y+Math.cos(k*7)*15,6,6,'#fff3ae',u);
      }
    }
  }
  particle(x,y,w,h,tint,a,angle=0) {
    if(a<.01||this.count>=720)return;
    if(this.cloud){
      // Angle in clockwise table coordinates. Convert Y to world-space Y.
      const m=this.matrix.makeRotationZ(-angle),e=m.elements;
      e[0]*=w;e[1]*=w;e[4]*=h;e[5]*=h;
      m.setPosition(x-500,270-y,5);
      this.cloud.setMatrixAt(this.count,m);
      this.tint.set(tint).multiplyScalar(a**2.1);
      this.cloud.setColorAt(this.count,this.tint);
      this.count++;
    }else{
      const ctx=this.ctx;
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.fillStyle=tint;ctx.globalAlpha=clamp(a);
      ctx.beginPath();ctx.ellipse(0,0,w*.24,h*.24,0,0,TAU);
      ctx.fill();ctx.restore();
    }
  }
  sync(obj) {
    const node=obj.node;
    if(node){
      node.visible=obj.alpha>.001;
      node.material.opacity=obj.alpha;
      node.position.set(obj.x-500,270-obj.y,node.renderOrder);
      node.scale.set(obj.w,obj.h,1);
      node.rotation.z=-obj.angle;
    }else if(obj.alpha>.001){
      const ctx=this.ctx;
      ctx.save();ctx.translate(obj.x,obj.y);ctx.rotate(obj.angle);
      ctx.globalAlpha=obj.alpha;
      ctx.drawImage(obj.img,-obj.w/2,-obj.h/2,obj.w,obj.h);ctx.restore();
    }
  }
  render(game,dt){
    const t=this.t+=dt;
    const ctx=this.ctx;
    if(ctx) {
      ctx.resetTransform();
      ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
      ctx.translate(this.canvas.width/2,this.canvas.height/2);
      ctx.scale(this.canvas.width/this.w,this.canvas.height/this.h);
      if(this.vertical)ctx.rotate(-PI/2);
      ctx.translate(-500,-270);
    }
    this.count=0;
    const p=game.puck,star=this.starPose(game),turn=this.vertical?PI/2:0;
    this.sync(this.items[0]);
    for(let i=0;i<2;i++){
      const g=game.goal(i);
      const hole=this.holes[i],b=this.beams[i],pad=game.pads[i];
      this.flare[i]=Math.max(this.flare[i]-dt*3.8,0);
      const focus=game.state==='play'?clamp(1-Math.hypot(g.x-p.x,g.y-p.y)/345):0;
      const scale=1+.014*Math.sin(t*3)+focus*.07+(game.state==='goal'&&p.x===g.x?this.flare[i]*.21:0);
      hole.x=g.x;hole.y=g.y;hole.w=hole.h=g.r*6*scale;
      hole.angle=turn+.055*Math.sin(t*1.6+i*PI);
      this.sync(hole);
      const diameter=140*pad.r/34+this.flare[i]*12;
      Object.assign(this.pads[i],{x:pad.x,y:pad.y,w:diameter,h:diameter});
      const halo=160*pad.r/34;
      Object.assign(b,{x:pad.x,y:pad.y,w:halo,h:halo,alpha:this.flare[i]*.8});
      this.sync(b);
    }
    for(let i=0;i<2;i++){
      const g=game.goal(i);
      for(let j=0;j<65;j++){
        let f=(j*.61803+t*(.27+(j%7)*.031))%1;
        const a=j*5.47-t*.48-f*f*4;
        const r=g.r*1.11+(1-f)**1.5*(86+g.r);
        const x=g.x+Math.cos(a)*r,y=g.y+Math.sin(a)*r;
        if(x<1||x>999||y<1||y>539)continue;
        this.particle(x,y,3+f*11,2+j%4,j%3?color[i]:ice[i],Math.sin(f*PI)*.9,a+PI/2);
      }
    }
    if(game.lane && game.state!=='ready'){
      for(let y=14;y<=526;y+=16)this.particle(game.lane,y,5,21,color[0],.69);
    }
    const horizon=game.previewSeconds;
    if(horizon){
      // A dotted, contact-free forecast uses the same goal motion and gravity as live play.
      const cue=game.state==='serve',side=+((cue?game.serveVelocity:p).vx>0);
      const path=game.predict(horizon);
      let last=p;
      for(let k=1;k<path.length;k++){
        const q=path[k];
        if((q.x>500)!==Boolean(side))continue;
        if(Math.hypot(q.x-last.x,q.y-last.y)<(last===p?35:14))continue;
        const size=cue?13:11;
        this.particle(q.x,q.y,size,size,ice[side],1-k/path.length*(cue ? .15 : .32));
        last=q;
      }
    }
    this.drawTrail(star.scale);
    for(let k=this.parts.length-1;k>=0;k--){
      const o=this.parts[k];o.ttl-=dt;
      if(o.ttl<=0){this.parts.splice(k,1);continue}
      o.x+=o.vx*dt;o.y+=o.vy*dt;o.vx*=Math.exp(-dt*3);o.vy*=Math.exp(-dt*3);
      const f=o.ttl/o.life;
      this.particle(o.x,o.y,26*f+3,5,o.color,f,o.angle);
    }
    const scale=star.scale;
    if(scale){
      for(let n=0;n<22;n++){
        const a=n*2.39+t*.57,r=31+(n*47%33);
        const x=star.x+r*Math.cos(a),y=star.y+r*Math.sin(a),f=.52+.48*Math.sin(t*3+n);
        this.particle(x,y,n%4===0?14:5,4,'#ffe661',f*scale);
        if(n%4===0)this.particle(x,y,3,18,'#fffbb4',f*scale);
      }
    }
    if(this.cloud){
      this.cloud.count=this.count;
      this.cloud.instanceMatrix.needsUpdate=true;
      if(this.cloud.instanceColor)this.cloud.instanceColor.needsUpdate=true;
    }
    for(let pad of this.pads)this.sync(pad);
    const idle=game.state==='ready';
    const size=scale*(idle?1.18+Math.sin(t*2.2)*.035:1);
    Object.assign(this.glow,{x:star.x,y:star.y,w:154*size,h:154*size,alpha:.78*scale});
    Object.assign(this.star,{x:star.x,y:star.y,w:96*size,h:96*size,alpha:scale,
      angle:this.angle+turn+(idle?.085*Math.sin(t*1.6):0)});
    this.sync(this.glow);this.sync(this.star);
    this.renderer?.render(this.scene,this.cam);
  }
}
