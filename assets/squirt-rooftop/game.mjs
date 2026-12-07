import {BETS,NAMES,BONUS_MS,TARGET_MS,FIRST_BOARD,drawSymbol} from './rules.mjs?v=better-spin-v1';
const $=id=>document.getElementById(id), get=s=>document.querySelector(s);
const key='killamani:rooftop-low-motion';
const CYCLE_MS=1350, SETTLE_DELAY=380;
let api;try{if(parent!==window)api=parent.killamaniRooftop;}catch{}
const fmt=n=>n.toLocaleString('en-US');
function showResult({returned,bet,combo,wins,free=false}){
  const net=returned-(free?0:bet);
  const delta=(net>=0?'+':'−')+fmt(Math.abs(net));
  const label=wins.length?(wins.length===1?'Matched a payline':('Matched '+wins.length+' paylines')):
    ({2:'Pair',3:'Three in a row',4:'Four in a row'})[combo]||'No match';
  msg(returned?label+' · '+fmt(returned)+' returned ('+delta+' net)':label+' · '+delta+' coins');
  return net;
}
const board=get('.reels');
const reels=Array.from({length:15},(_,index)=>{
  const slot=document.createElement('div');
  slot.className='reel';
  slot.setAttribute('role','img');
  if(index%3===0){const strip=document.createElement('div');strip.className='reel-strip';board.append(strip);}
  board.lastElementChild.append(slot);
  return slot;
});
const machine=get('.machine'), drops=get('.drops'), jets=get('.jets'), pool=get('#pool'), poolDrops=get('.pool-drops'), poolJets=get('.pool-jets'), pathLines=[...document.querySelectorAll('.path-lines polyline')];
const ids=['coins','bet','result','progress','lower','raise','spin','lowMotion','bonusPanel','bonusTitle','bonusHint','hitCount','clock','bubble','bonusCoins','timeFill','splashScore'];
const ui=Object.fromEntries(ids.map(id=>[id,$(id)]));
let lowMotion=false;try{lowMotion=localStorage.getItem(key)==='true';}catch{}
let state={coins:null,bets:0,lowMotion,ready:false,last:FIRST_BOARD,free:0,freeBet:100},
  busy=false,bonus=null,jetTimer,bonusQueued=false,moodTimer,winTimer,poolLightTimer,activeSpin=null,
  connected=false,session=null,offset=0;
const serverNow=()=>Date.now()+offset;
function applyWallet(result){
  state.coins=result.balance;state.free=result.squirtFreeSpins;state.freeBet=result.squirtFreeSpinBet;
  session=result.session;state.ready=!!session&&!session.done;
  offset=result.now-Date.now();
  $('legacyBonus').hidden=!result.legacyBonus;
}
function connectionError(error,fallback){
  msg(error?.message||fallback);
  if(/reload|recover/i.test(error?.message||''))connected=false;
  render();
}
const motion=matchMedia('(prefers-reduced-motion: reduce)');
motion.addEventListener('change',render);
const reduced=()=>state.lowMotion||motion.matches;
function waitForReel(run,ms){
  return new Promise(resolve=>{
    const done=()=>{clearTimeout(timer);run.wake=null;resolve();};
    const timer=setTimeout(done,ms);
    run.wake=done;
  });
}
function saveMotion(){try{localStorage.setItem(key,String(state.lowMotion));}catch{}}
function msg(value){ui.result.textContent=value;}
function cabinetMood(name='',duration=0){
  clearTimeout(moodTimer);
  machine.classList.remove('spinning','win-light','bonus-light');
  if(name)machine.classList.add(name);
  if(name&&duration)moodTimer=setTimeout(()=>machine.classList.remove(name),duration);
}
function showWin(amount,label='NEON WIN'){
  const banner=get('.win-banner');clearTimeout(winTimer);
  $('winLabel').textContent=label;
  $('winAmount').textContent=amount?'+'+fmt(amount)+' KILLACOINS':'';
  banner.classList.add('show');
  winTimer=setTimeout(()=>banner.classList.remove('show'),2500);
}
function render(){
  ui.coins.value=state.coins===null?'–':fmt(state.coins);
  ui.bet.value=fmt(state.free?state.freeBet:BETS[state.bets]);
  $('totalBet').value=state.free?'FREE':ui.bet.value;
  ui.progress.textContent=state.ready?'Splash unlocked':'5 skylines in a row';

  ui.lower.disabled=!connected||busy||!!bonus||state.ready||!!state.free||state.bets===0;
  ui.raise.disabled=!connected||busy||!!bonus||state.ready||!!state.free||state.bets===BETS.length-1;
  const canStop=busy&&activeSpin&&!activeSpin.stopped;
  ui.spin.disabled=!connected||!!bonus||(busy?!canStop:state.ready);
  ui.spin.setAttribute('aria-label',canStop?'Stop reels':'Spin');
  ui.lowMotion.checked=state.lowMotion;
  machine.classList.toggle('low-motion',state.lowMotion);
  $('motionToggle').setAttribute('aria-pressed',String(reduced()));
  $('motionToggle').innerHTML=reduced()?'Motion<br> Off':'Motion<br> On';
}
function setReel(index,symbol){
  reels[index].dataset.symbol=symbol;
  reels[index].setAttribute('aria-label','Reel '+(index+1)+': '+NAMES[symbol]);
}
function burst(x,y,count=15,layer=drops){
  if(reduced())return;
  const frag=document.createDocumentFragment();
  for(let i=0;i<count;i++){
    const n=document.createElement('i'), angle=Math.PI*(.12+Math.random()*.76);
    const reach=22+Math.random()*84;
    n.className='drop'; n.style.left=x+'%';n.style.top=y+'%';
    n.dataset.tint=i%3===0?'pink':'cyan';
    n.style.setProperty('--dx',Math.cos(angle)*reach+'px');
    n.style.setProperty('--dy',-Math.sin(angle)*reach+12+'px');
    n.style.setProperty('--s',2.4+Math.random()*5.5+'px');
    n.addEventListener('animationend',()=>n.remove(),{once:true});
    setTimeout(()=>n.remove(),950);
    frag.append(n);
  }
  layer.append(frag);
}
function fountain(){
  if(reduced())return;
  clearTimeout(jetTimer);
  jets.classList.remove('active');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!reduced())jets.classList.add('active');}));
  jetTimer=setTimeout(()=>jets.classList.remove('active'),950);
  burst(12,58,17);burst(88,58,17);
}
function choose(delta){
  if(!connected||busy||bonus||state.ready||state.free)return;
  state.bets=Math.min(BETS.length-1,Math.max(0,state.bets+delta));render();
}
async function spin(){
  if(!connected||busy||bonus||state.ready)return;
  const bet=BETS[state.bets];
  if(!state.free&&state.coins<bet){msg('Not enough KillaCoins. Lower the bet or return to the casino.');return;}
  const run={stopped:false,wake:null,ticker:null,stopVisual:null};
  activeSpin=run;busy=true;
  clearTimeout(winTimer);get('.win-banner').classList.remove('show');
  cabinetMood('spinning');render();msg('Tap again to stop the reels');
  reels.forEach(r=>r.classList.remove('match','stop'));pathLines.forEach(l=>l.classList.remove('hot'));
  const fast=reduced();
  run.stopVisual=()=>{clearInterval(run.ticker);reels.forEach(r=>r.classList.remove('rolling'));};
  if(!fast){
    reels.forEach(r=>r.classList.add('rolling'));
    run.ticker=setInterval(()=>reels.forEach(r=>{if(r.classList.contains('rolling'))r.dataset.symbol=drawSymbol(Math.random());}),85);
  }
  try{
    const result=await api.request('spin',{bet});
    const {board:outcome,win:returned,wins,matched,combo,bonusRow}=result;
    for(let col=0;col<5;col++){
      if(!run.stopped)await waitForReel(run,fast?45:(col===0?220:170));
      for(let i=col*3;i<col*3+3;i++){
        reels[i].classList.remove('rolling');setReel(i,outcome[i]);
        if(!run.stopped)reels[i].classList.add('stop');
      }
    }
    state.last=outcome;applyWallet(result);
    matched.forEach(i=>reels[i].classList.add('match'));wins.forEach(i=>pathLines[i].classList.add('hot'));
    const net=showResult({returned,bet:result.bet,combo,wins,free:result.freeSpinUsed});
    cabinetMood(net>0?'win-light':'',2600);
    if(net>0)showWin(net,'NEON WIN');
    if(bonusRow>=0){cabinetMood('bonus-light');showWin('','ROOFTOP SPLASH');msg('Skyline row · Rooftop Splash unlocked');fountain();}
    else if(net>0){fountain();}
  }catch(error){
    state.last.forEach(setLast);cabinetMood();connectionError(error,'Spin could not be completed.');
  }finally{
    run.stopVisual();busy=false;activeSpin=null;render();queueBonus();
  }
}
function setLast(s,i){setReel(i,s);}
const spots=[[25,40],[75,40],[25,62],[75,62],[25,82],[75,82]];
const floats=['gun','martini','champagne','skyline','gun','champagne'];
function poolBurst(x,y,n=18){
  if(reduced())return;
  burst(x,y,n,poolDrops);
  const wave=document.createElement('i');wave.className='pool-ring';wave.style.left=x+'%';wave.style.top=y+'%';poolDrops.append(wave);
  setTimeout(()=>wave.remove(),850);
}
function poolFountain(){
  if(reduced())return;
  poolJets.classList.remove('spray');
  requestAnimationFrame(()=>requestAnimationFrame(()=>{if(bonus&&!reduced())poolJets.classList.add('spray');}));
}
function floatScore(x,y,reward){
  ui.splashScore.textContent='+'+reward;
  ui.splashScore.style.left=x+'%';ui.splashScore.style.top=y+'%';
  ui.splashScore.classList.remove('pop');
  if(!reduced())requestAnimationFrame(()=>requestAnimationFrame(()=>{if(bonus)ui.splashScore.classList.add('pop');}));
}

function updateBonusScore(){
  ui.hitCount.textContent=String(session.claimed.length);
  ui.bonusCoins.textContent=fmt(session.total);
}
function drawTarget(){
  if(!bonus||!session||bonus.hitting||bonus.finishing)return;
  const now=serverNow(), elapsed=now-session.startedAt;
  const id=Math.floor(elapsed/CYCLE_MS)+1;
  const target=session.targets[id-1];
  const active=elapsed>=0&&now<session.expires&&target!==undefined&&elapsed%CYCLE_MS<TARGET_MS&&!session.claimed.includes(id);
  if(!active){ui.bubble.hidden=true;return;}
  if(!ui.bubble.hidden&&Number(ui.bubble.dataset.target)===id)return;
  const [x,y]=spots[target],kind=floats[(id-1)%floats.length];
  ui.bubble.style.left='clamp(66px, '+x+'%, calc(100% - 66px))';
  ui.bubble.style.top='clamp(66px, '+y+'%, calc(100% - 66px))';
  ui.bubble.style.setProperty('--depth',y<50?'.88':'1');
  ui.bubble.dataset.float=kind;ui.bubble.dataset.target=String(id);
  ui.bubble.setAttribute('aria-label','Tap '+NAMES[kind]+' to earn KillaCoins');
  ui.bubble.disabled=false;ui.bubble.hidden=false;
  ui.bubble.classList.remove('arrive');
  if(!reduced())requestAnimationFrame(()=>{if(bonus)ui.bubble.classList.add('arrive');});
}
function queueBonus(){
  if(!connected||!state.ready||busy||bonus||bonusQueued||document.hidden)return;
  bonusQueued=true;
  setTimeout(()=>{bonusQueued=false;void startBonus();},reduced()?0:550);
}
async function startBonus(){
  if(!connected||busy||bonus||!state.ready||document.hidden)return;
  busy=true;render();
  try{
    if(!session.startedAt)applyWallet(await api.request('start',{id:session.id}));
    if(!state.ready){msg('Splash Bonus · +'+fmt(session?.total||0)+' coins');return;}
    bonus={timer:null,hitting:false,finishing:false};
    get('.cabinet-body').inert=true;get('.below').inert=true;
    machine.classList.add('bonus-active');cabinetMood('bonus-light');
    ui.splashScore.classList.remove('pop');ui.bonusPanel.hidden=false;ui.bubble.hidden=true;
    updateBonusScore();poolFountain();poolBurst(14,88);poolBurst(86,88);
    bonus.timer=setInterval(tickBonus,65);tickBonus();
    ui.bonusPanel.scrollIntoView({block:'start',behavior:'instant'});ui.bonusPanel.focus({preventScroll:true});
  }catch(error){
    connectionError(error,'Could not open your saved pool bonus. Reopen this game to retry.');
  }finally{busy=false;render();}
}
function tickBonus(){
  if(!bonus)return;
  const remaining=Math.max(0,session.expires-serverNow());
  ui.clock.textContent=Math.ceil(Math.min(remaining,BONUS_MS)/1000)+' s';
  ui.timeFill.style.width=Math.min(remaining,BONUS_MS)/BONUS_MS*100+'%';
  if(remaining===0&&!bonus.hitting&&serverNow()>=session.expires+SETTLE_DELAY)void finishBonus();
  else drawTarget();
}
async function hit(){
  if(!bonus||bonus.hitting||bonus.finishing||ui.bubble.hidden||serverNow()>=session.expires)return;
  const target=Number(ui.bubble.dataset.target);
  const [x,y]=spots[session.targets[target-1]];
  bonus.hitting=true;ui.bubble.disabled=true;
  try{
    const result=await api.request('hit',{id:session.id,target});applyWallet(result);
    if(result.hit){
      poolBurst(x,y,22);floatScore(x,y,result.hit);updateBonusScore();
      if(!reduced()){
        clearTimeout(poolLightTimer);pool.classList.add('hit-light');
        poolLightTimer=setTimeout(()=>pool.classList.remove('hit-light'),600);
      }
      if(session.claimed.length%3===0)poolFountain();
    }
    if(session.done)completeBonus(session.total);
  }catch(error){
    stopBonus('Pool connection interrupted. Return to the lobby and reopen to recover.');
  }finally{
    if(bonus){bonus.hitting=false;ui.bubble.hidden=true;tickBonus();}
  }
}
async function finishBonus(){
  if(!bonus||bonus.finishing||bonus.hitting)return;
  bonus.finishing=true;ui.bubble.hidden=true;
  try{
    const result=await api.request('finish',{id:session.id});applyWallet(result);
    if(session.done)completeBonus(session.total);
  }catch(error){
    stopBonus('Pool connection interrupted. Return to the lobby and reopen to recover.');
  }finally{ if(bonus)bonus.finishing=false; }
}
function resetBonus(){
  if(bonus)clearInterval(bonus.timer);
  bonus=null;
  get('.cabinet-body').inert=false;get('.below').inert=false;
  ui.bonusPanel.hidden=true;machine.classList.remove('bonus-active');
  clearTimeout(poolLightTimer);pool.classList.remove('hit-light');
}
function stopBonus(message){resetBonus();cabinetMood();connected=false;msg(message);render();}
function completeBonus(won){
  resetBonus();cabinetMood(won?'win-light':'',2600);
  if(won)showWin(won,'ROOFTOP REWARD');
  msg('Splash Bonus · +'+fmt(won)+' coins');
  render();if(won)fountain();
  ui.spin.focus({preventScroll:true});
}
const openSettings=()=>{const d=$('settings');d.open=true;d.scrollIntoView({block:'nearest'});d.querySelector('summary').focus({preventScroll:true});};
$('menu').addEventListener('click',openSettings);
$('paytable').addEventListener('click',openSettings);
$('motionToggle').addEventListener('click',()=>{state.lowMotion=!state.lowMotion;saveMotion();render();});
ui.lower.addEventListener('click',()=>choose(-1));
ui.raise.addEventListener('click',()=>choose(1));
ui.spin.addEventListener('click',()=>{
  if(busy){
    if(activeSpin&&!activeSpin.stopped){activeSpin.stopped=true;activeSpin.stopVisual?.();activeSpin.wake?.();render();}
    return;
  }
  void spin();
});
ui.bubble.addEventListener('click',hit);
$('backCasino').addEventListener('click',e=>{if(api){e.preventDefault();api.close();}});
$('legacyBonus').addEventListener('click',()=>api?.legacy());
ui.lowMotion.addEventListener('change',e=>{state.lowMotion=e.target.checked;saveMotion();render();});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&api){e.preventDefault();api.close();}
  if(!bonus||e.key!=='Tab')return;
  e.preventDefault();
  if(!ui.bubble.hidden)ui.bubble.focus({preventScroll:true});
  else ui.bonusPanel.focus({preventScroll:true});
});
document.addEventListener('visibilitychange',()=>{if(bonus)tickBonus();else queueBonus();});
state.last.forEach(setLast);render();
async function connect(){
  if(!api){msg('Open this machine from the Killamani Casino lobby to play.');return;}
  try{
    applyWallet(await api.request('state',{}));connected=true;
    if(session?.board){state.last=session.board;state.last.forEach(setLast);}
    msg(session?.done?'Last Splash Bonus · +'+fmt(session.total)+' coins':state.ready?'Skyline row · Rooftop Splash unlocked':'Ready to spin');
  }catch(error){
    if(error?.message==="API endpoint not found"){
      msg('The updated machine is not ready yet. Return to the casino to keep playing.');
      $('legacyBonus').hidden=false;$('legacyBonus').textContent='Open previous Squirt City';$('settings').open=true;
    }else connectionError(error,'Could not connect to your casino wallet.');
  }
  render();queueBonus();
}
void connect();
