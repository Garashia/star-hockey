import {Game} from './physics.mjs';
import {Arena} from './view.mjs';
import {Sound} from './sound.mjs';

const $=s=>document.querySelector(s);
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const game=new Game(),sound=new Sound(),arena=new Arena($('#rink'));
const media=matchMedia('(max-aspect-ratio: 21/20)');
const touch=matchMedia('(pointer: coarse)');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const keys=new Set(), fingers=new Map();
const modal=$('#dialog'), panel=$('#body'), board=$('.board');
const names=['YOU','CPU'];
const difficulties={easy:'かんたん',normal:'ふつう',hard:'むずかしい'};
let level='normal',duo=false,menu='',lastTick=-1,last=0,elapsed=0,dirty=true;
const live=()=>!['ready','over'].includes(game.state);
const playable=()=>live()&&!modal.open;
const say=text=>$('#announce').textContent=text;
const action=(id,cb)=>$('#'+id).addEventListener('click',ev=>{
  ev.currentTarget.blur(); sound.unlock();cb();
});
function clearInput(){keys.clear();fingers.clear()}
function resize(){
  const stage=$('.stage'), vertical=media.matches;
  const w=vertical?620:1080,h=vertical?1080:620;
  const factor=Math.min((stage.clientWidth*(vertical?1.025:.975))/w,stage.clientHeight*1.018/h);
  board.style.width=w*factor+'px';board.style.height=h*factor+'px';
  arena.resize(vertical,w*factor,h*factor);
  for(let i=0;i<2;i++){
    const q=game.pads[i];
    arena.place($('#tag'+i),q.x+(vertical?68:0),q.y-(vertical?0:65));
  }
  clearInput();dirty=true;
}
function scores(){
  for(let i=0;i<2;i++){
    const points=game.score[i], power=Math.min(5,game.score[1-i]+1);
    $('#score'+i).textContent=points;
    const meter=$('#meter'+i);
    meter.innerHTML='<i class="on"></i>'.repeat(power)+'<i></i>'.repeat(5-power);
    meter.parentNode.setAttribute('aria-label',names[i]+'の重力 レベル'+power);
  }
}
function controlHint(){
  const arrows='<span class="keys"><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd></span>';
  const wasd='<span class="keys"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>';
  $('#hint').innerHTML=touch.matches?
    icon('drag')+(duo?'それぞれの陣地でドラッグして操作':'青いパドルをドラッグして操作'):
    duo?'<b class="blue">1P</b>'+wasd+'<em>／</em><b class="pink">2P</b>'+arrows:
    icon('mouse')+'マウス移動<em>または</em>'+wasd+'で操作';
}
function sync(){
  game.mode=duo?'duo':level;
  names[0]=duo?'1P':'YOU';names[1]=duo?'2P':'CPU';
  $('#mode span').textContent=duo?'2人対戦':'CPU戦';
  $('#mode use').setAttribute('href',duo?'#group':'#bot');
  $('#enemy').setAttribute('href',duo?'#person':'#bot');
  $('#difficulty span').textContent=duo?'操作方法':difficulties[level];
  $('#difficulty use').setAttribute('href',duo?'#drag':'#level');
  $('#difficulty svg:last-child').style.display=duo?'none':'';
  $('#difficulty').setAttribute('aria-label',duo?'操作方法':'CPUの強さ　'+difficulties[level]);
  $('#mode').setAttribute('aria-label','対戦モード　'+(duo?'2人対戦':'CPU戦'));
  const ready=game.state==='ready';
  for(let i=0;i<2;i++){
    $('#tag'+i).textContent=$('#name'+i).textContent=names[i];
    $('#tag'+i).hidden=!ready;
  }
  $('#setup').hidden=!ready;$('#playing').hidden=ready;
  $('#app').dataset.screen=ready?'ready':'live';
  $('#goal').hidden=true;
  $('#countdown').hidden=true;
  scores();controlHint();dirty=true;
}

function dismiss(){
  if(modal.open) modal.close();
  menu='';clearInput();last=0;dirty=true;
}
function show(type,title,html,closable=true){
  clearInput();menu=type;
  $('#panelTitle').textContent=title;
  $('#close').hidden=!closable;
  panel.innerHTML=html;
  if(!modal.open)modal.showModal();
  (panel.querySelector('.selected')||panel.querySelector('button'))?.focus({preventScroll:true});
}
function start(){
  dismiss();arena.clear();
  game.reset();game.start();
  elapsed=0;lastTick=3;
  sync();sound.play('start');say('ゲーム開始。5点先取');
}
function home(){
  dismiss();game.reset();arena.clear();sync();resize();sound.play('click');
}
function pause(){
  if(!playable())return;
  sound.play('pause');
  show('pause','一時停止','<button class="primary" id="resume">'+icon('play')+'再開</button>'+
    '<button class="secondary" id="guide">遊び方</button><button class="secondary" id="back">タイトルに戻る</button>');
  action('resume',dismiss);action('back',home);action('guide',rules);
}
function closePanel(){
  if(menu==='end')home();
  else if(menu==='rules'&&live()){dismiss();pause()}
  else {dismiss();sound.play('click')}
}
function rules(){
  sound.play('click');
  const guide=(symbol,title,desc)=>'<div class="guide">'+icon(symbol)+'<p><b>'+title+'</b>'+desc+'</p></div>';
  const side=arena.vertical?'下':'左';
  const single='青いパドルがあなたの操作するパドルです。マウス移動、WASD、矢印キー、またはドラッグで動かします。';
  const multi='1P（青）はWASD、2P（ピンク）は矢印キーで操作。同じ画面の両陣地で同時にドラッグもできます。';
  show('rules','遊び方',
    guide('play','5点先取で勝利','星はリンクの中央から重力でカーブします。金色の尾で曲がり方を見ながら打ち返し、相手のブラックホールに吸い込ませると1点です。')+
    guide('drag','青は'+side+'側からスタート',duo?multi:single)+
    guide('swirl','失点すると自陣の重力がアップ','穴が大きくなって吸引力も強くなります。そのぶん動きはゆっくり規則的になり、飛んでくる星の予測線も長くなります。')+
    '<button id="ok" class="primary">'+(live()?'一時停止に戻る':'OK')+'</button>');
  action('ok',closePanel);
}
function choose(mode){
  sound.play('click');
  const choices=mode?[['solo','CPU戦','1人でコンピューターと対戦'],['duo','2人対戦','同じ端末で2人プレイ']]:
    [['easy','かんたん','ゆっくり反応するCPU'],['normal','ふつう','攻守のバランスが取れたCPU'],['hard','むずかしい','素早く星を打ち返すCPU']];
  const current=mode?(duo?'duo':'solo'):level;
  show('select',mode?'対戦モード':'CPUの強さ',choices.map(([value,title,help])=>
    '<button class="option '+(value===current?'selected':'')+'" data-value="'+value+'"><span>'+title+
    '<small>'+help+'</small></span>'+(value===current?icon('check'):'')+'</button>').join(''));
  for(const btn of panel.querySelectorAll('button'))btn.onclick=()=>{
    if(mode)duo=btn.dataset.value==='duo';else level=btn.dataset.value;
    dismiss();sync();sound.play('click');
  };
}
function finish(winner){
  const won=winner===0||duo;
  const title=duo?names[winner]+' の勝利！':won?'あなたの勝利！':'CPUの勝利';
  sound.play(won?'win':'lose');
  show('end',title,'<div id="result" class="'+(winner?'pink':'blue')+'">'+game.score[0]+' – '+game.score[1]+
    '</div><p>'+(duo?'2人対戦':'CPU戦　'+difficulties[level])+'</p>'+
    '<button class="primary" id="again">'+icon('play')+'もう一度</button><button id="back" class="secondary">タイトルに戻る</button>',false);
  action('again',start);action('back',home);say(title);
}
game.onEvent=(type,data)=>{
  if(type==='over'){finish(data.winner);return}
  if(type==='goal'){
    scores();const label=$('#goal');
    label.className='goal '+(data.scorer?'pink':'blue');
    label.querySelector('b').textContent=names[data.scorer]+' GOAL!';
    label.querySelector('span').textContent=game.score[data.scorer]===5?'5点先取！':names[data.conceded]+' の重力アップ';
    label.hidden=false;lastTick=2;
    say(names[data.scorer]+'が得点、'+game.score.join(' 対 '));
  }
  if(type!=='serve')arena.burst(type,data);
  sound.play(type,data);
};

action('start',start);
action('mode',()=>choose(true));
action('difficulty',()=>duo?rules():choose(false));
action('hold',pause);action('rules',()=>{if(!modal.open)rules()});
action('close',closePanel);
modal.addEventListener('cancel',e=>{e.preventDefault();closePanel()});
modal.addEventListener('click',e=>{if(e.target===modal&&menu!=='end')closePanel()});
function changeIcon(button,id,title){
  button.querySelector('use').setAttribute('href','#'+id);
  button.setAttribute('aria-label',title);button.title=title;
}
action('audio',()=>{
  sound.setEnabled(!sound.enabled);
  if(sound.enabled)sound.play('click');
  changeIcon($('#audio'),sound.enabled?'volume':'mute',sound.enabled?'効果音をオフにする':'効果音をオンにする');
});
$('#full').hidden=!document.fullscreenEnabled;
action('full',async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{say('このブラウザでは全画面表示を利用できません。')}
});
document.addEventListener('fullscreenchange',()=>{
  const full=!!document.fullscreenElement;
  changeIcon($('#full'),full?'shrink':'expand',full?'全画面表示を終了':'全画面表示');
  resize();
});
// Pointer capture lets a quick return stroke continue beyond the edge of the rink.
const rink=$('#rink');
rink.addEventListener('pointerdown',e=>{
  if(!playable()||e.button!==0)return;
  e.preventDefault();sound.unlock();
  const [x,y]=arena.fromScreen(e.clientX,e.clientY);
  const i=duo&&x>500?1:0;
  if([...fingers.values()].some(f=>f.i===i))return;
  rink.setPointerCapture(e.pointerId);
  const pad=game.pads[i];
  const grab=e.pointerType==='touch'&&Math.hypot(pad.x-x,pad.y-y)<48;
  const dx=grab?pad.x-x:0,dy=grab?pad.y-y:0;
  fingers.set(e.pointerId,{i,dx,dy,x:x+dx,y:y+dy});
  game.aim(i,x+dx,y+dy);
});
rink.addEventListener('pointermove',e=>{
  if(!playable())return;
  const [x,y]=arena.fromScreen(e.clientX,e.clientY);
  const finger=fingers.get(e.pointerId);
  if(finger) {
    finger.x=x+finger.dx;finger.y=y+finger.dy;
    game.aim(finger.i,finger.x,finger.y);
  }
  else if(e.pointerType==='mouse'&&!duo&&!fingers.size) game.aim(0,x,y);
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])
  rink.addEventListener(ev,e=>fingers.delete(e.pointerId));
rink.addEventListener('contextmenu',e=>e.preventDefault());

const wasd=['KeyA','KeyD','KeyW','KeyS'],arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(modal.open){
    if(menu==='pause'&&['KeyP','Space'].includes(e.code)&&!e.repeat){e.preventDefault();dismiss()}
    return;
  }
  if(e.target.closest?.('button')&&['Space','Enter'].includes(e.code))return;
  if([...wasd,...arrows].includes(e.code)){
    e.preventDefault();keys.add(e.code);return;
  }
  if(e.repeat)return;
  if(['Space','Enter'].includes(e.code)&&game.state==='ready'){
    e.preventDefault();sound.unlock();start();
  }else if(['Escape','Space','KeyP'].includes(e.code)&&live()){
    e.preventDefault();pause();
  }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
function keyboard(i,codes,step){
  const [a,d,w,s]=codes.map(code=>Number(keys.has(code)));
  let x=d-a,y=s-w;
  if(!x&&!y)return;
  if(arena.vertical)[x,y]=[-y,x];
  const scale=920*step/Math.hypot(x,y),p=game.pads[i];
  game.aim(i,p.x+x*scale,p.y+y*scale);
}
window.addEventListener('blur',()=>{clearInput();pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('resize',resize);
touch.addEventListener?.('change',controlHint);
new ResizeObserver(resize).observe($('.stage'));
rink.addEventListener('webglcontextlost',e=>{e.preventDefault();pause()});
rink.addEventListener('webglcontextrestored',()=>{dirty=true});
const step=1/120;
function frame(now){
  requestAnimationFrame(frame);
  const active=playable(),idle=game.state==='ready';
  if(!dirty&&(modal.open||document.hidden||(idle&&(motion.matches||now-last<32))))return;
  const dt=last?Math.min(.1,(now-last)/1000):0;
  last=now;
  if(active){
    elapsed+=dt;
    while(elapsed>=step&&playable()){
      if(keys.size){
        keyboard(0,wasd,step);
        keyboard(duo?1:0,arrows,step);
      }
      const previous=game.state;
      game.step(step);
      if(previous==='goal'&&game.state==='serve'){
        for(const {i,x,y} of fingers.values())game.aim(i,x,y);
        arena.angle=0;
      }
      arena.sample(game);
      elapsed-=step;
    }
    const countdown=$('#countdown');
    countdown.hidden=game.state!=='serve';
    $('#goal').hidden=game.state!=='goal';
    if(!countdown.hidden){
      const tick=Math.ceil(game.timer/.8);
      if(tick!==lastTick){sound.play('tick');lastTick=tick}
      countdown.textContent=tick;
    }
  }
  arena.render(game,modal.open?0:dt);dirty=false;
}
sync();resize();requestAnimationFrame(frame);
