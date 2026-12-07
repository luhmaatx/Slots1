"use strict";
const { randomInt, randomUUID } = require("node:crypto");
const rules = import("./assets/squirt-rooftop/rules.mjs");
const JITTER_MS = 250;
const CYCLE_MS = 1350;
const nowMs = () => Date.now();
const roll = () => randomInt(16777216) / 16777216;
const ok = (data) => ({status:200,data});
const fail = (status,error) => ({status,data:{error}});
function sessionFor(board, bet, {spot=()=>randomInt(6), id=randomUUID}={}) {
  const targets = [];
  for(let i=0;i<12;i++){
    const next=spot();
    targets.push(next===targets.at(-1)?(next+1)%6:next);
  }
  return {id:id(),board,bet,startedAt:null,expires:null,targets,claimed:[],total:0,done:false};
}
function display(session) {
  if(!session) return null;
  const {id,board,bet,startedAt,expires,targets,claimed,total,done}=session;
  return {id,board,bet,startedAt,expires,targets:startedAt&&!done?targets:[],claimed,total,done};
}
function takeTarget(session,id,now,targetMs,reward) {
  if(!session.startedAt||session.done||!Number.isInteger(id)||id<1||id>session.targets.length||session.claimed.includes(id))return 0;
  const start=session.startedAt+(id-1)*CYCLE_MS;
  if(now<start||start>=session.expires||now>Math.min(start+targetMs,session.expires)+JITTER_MS)return 0;
  const value=reward(session.bet);
  session.claimed.push(id);
  session.total+=value;
  return value;
}
async function bank(c,p,s,now,force=false){
  if(!s||s.done||!s.expires||(!force&&now<s.expires+JITTER_MS))return;
  const balance=Number(p.balance)+s.total;
  if(!Number.isSafeInteger(balance))throw Error("Rooftop balance limit");
  s.done=true;
  await c.query("UPDATE players SET rooftop_bonus=$1::jsonb,balance=$2,updated_at=NOW() WHERE telegram_id=$3",[
    JSON.stringify(s),balance,String(p.telegram_id)]);
  p.balance=balance;
}
function install({app,auth,withLockedPlayer,arcadeQualify,clock=nowMs,random=roll}){
  function route(action,handler){
    app.post("/api/rooftop/"+action,auth,async(req,res)=>{
      try{
        const r=await rules;
        const out=await withLockedPlayer(req.telegramUser,(c,p)=>handler(req.body||{},c,p,r));
        res.status(out.status).json(out.data);
      }catch(e){
        console.error("Rooftop "+action,e);
        res.status(500).json({error:"Rooftop Splash is temporarily unavailable. Reload to recover safely."});
      }
    });
  }
  function wallet(p,s,now){
    return {balance:Number(p.balance),session:display(s),now,squirtFreeSpins:Number(p.squirt_free_spins||0),
      squirtFreeSpinBet:Number(p.squirt_free_spin_bet||100),legacyBonus:!!(p.slide_bonus?.version===2&&!p.slide_bonus.done)};
  }
  route("state",async(_,c,p)=>{
    const now=clock(),s=p.rooftop_bonus;
    await bank(c,p,s,now);
    return ok(wallet(p,s,now));
  });
  route("spin",async(body,c,p,r)=>{
    const requested=Number(body.bet);
    if(!r.BETS.includes(requested))return fail(400,"Choose a valid Squirt City bet.");
    const now=clock(),previous=p.rooftop_bonus;
    await bank(c,p,previous,now);
    if(previous&&!previous.done)return fail(409,"Finish your open Rooftop Splash before spinning again.");
    const freeCount=Number(p.squirt_free_spins||0),free=freeCount>0;
    const bet=free&&r.BETS.includes(Number(p.squirt_free_spin_bet))?Number(p.squirt_free_spin_bet):requested;
    const balance=Number(p.balance);
    if(!free&&balance<bet)return fail(400,"Not enough KillaCoins.");
    const board=r.drawBoard(random),result=r.score(board,bet),bonusRow=r.skylineBonusRow(board);
    const s=bonusRow>=0?sessionFor(board,bet):null;
    const next=balance-(free?0:bet)+result.returned;
    if(!Number.isSafeInteger(next)||next<0)return fail(500,"Wallet limit exceeded.");
    await c.query("UPDATE players SET balance=$1,squirt_free_spins=$2,rooftop_bonus=$3::jsonb,updated_at=NOW() WHERE telegram_id=$4",
      [next,Math.max(0,freeCount-1),s?JSON.stringify(s):null,String(p.telegram_id)]);
    if(!free)await arcadeQualify(c,p.telegram_id);
    p.balance=next;p.squirt_free_spins=Math.max(0,freeCount-1);
    return ok({...wallet(p,s,now),board,bet,freeSpinUsed:free,win:result.returned,wins:result.wins,matched:result.matched,partial:result.partial,combo:result.combo,bonusRow});
  });
  route("start",async(body,c,p,r)=>{
    const now=clock(),s=p.rooftop_bonus;
    if(!s||body.id!==s.id)return fail(404,"No matching Rooftop Splash round.");
    if(!s.startedAt&&!s.done){
      // Give the opening target time to arrive on a mobile connection.
      s.startedAt=now+450;s.expires=s.startedAt+r.BONUS_MS;
      await c.query("UPDATE players SET rooftop_bonus=$1::jsonb,updated_at=NOW() WHERE telegram_id=$2",[JSON.stringify(s),String(p.telegram_id)]);
    }
    await bank(c,p,s,now);
    return ok(wallet(p,s,now));
  });
  route("hit",async(body,c,p,r)=>{
    const now=clock(),s=p.rooftop_bonus;
    if(!s||body.id!==s.id)return fail(404,"No matching Rooftop Splash round.");
    const hit=takeTarget(s,body.target,now,r.TARGET_MS,bet=>r.tapReward(bet,random()));
    if(hit)await c.query("UPDATE players SET rooftop_bonus=$1::jsonb,updated_at=NOW() WHERE telegram_id=$2",[JSON.stringify(s),String(p.telegram_id)]);
    await bank(c,p,s,now);
    return ok({...wallet(p,s,now),hit});
  });
  route("finish",async(body,c,p)=>{
    const now=clock(),s=p.rooftop_bonus;
    if(!s||body.id!==s.id)return fail(404,"No matching Rooftop Splash round.");
    await bank(c,p,s,now);
    return ok({...wallet(p,s,now),win:s.done?s.total:0});
  });
}
module.exports=Object.assign(install,{sessionFor,takeTarget,CYCLE_MS,JITTER_MS});
