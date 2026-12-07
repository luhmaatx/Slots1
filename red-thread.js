"use strict";
const {randomInt}=require("node:crypto");
const limits=Object.freeze({maxTexts:3,flagDenominator:3});
const OPENERS=[
  "Hey, I sent you a little something. Check your pocket.",
  "You were right about that place. The next one’s on me.",
  "Found the receipt. Turns out I owe you.",
];
const GREEN=[
  "I made a reservation. For once, there’s a time and a place.",
  "Your jacket is in the car. I put a little extra in the pocket.",
  "You said no surprises, so here’s the good kind: I paid you back.",
  "I remembered the coffee order. And the money I owed you.",
];
const FLAGS=[
  "Why are you asking who ‘do not answer’ is in my phone?",
  "You up? Also, can you spot me till Friday again?",
  "I didn’t ghost you. I was just taking a seven-day nap.",
  "That’s not my ex’s name in the group chat. Probably.",
];
function newThread(){return {version:1,phase:"unread",pot:0,banked:0,messages:[]};}
function choose(lines,messages,random){
  const unused=lines.filter(line=>!messages.some(m=>m.text===line));
  return unused[random(unused.length)];
}
function stepThread(original,action,bet,random=randomInt){
  if(original?.version!==1||!Number.isSafeInteger(bet)||bet<1)return null;
  const s={...original,messages:[...original.messages]};
  if(action==="bank"){
    if(s.phase!=="choice")return null;
    s.phase="banked";s.banked=s.pot;s.pot=0;
    return {state:s,credit:s.banked};
  }
  if(action==="flip"&&s.phase==="unread"){
    const amount=bet*(1+random(2));
    s.messages.push({kind:"reward",text:choose(OPENERS,s.messages,random),amount});
    s.phase="choice";s.pot=amount;
    return {state:s,credit:0};
  }
  if(action!=="risk"||s.phase!=="choice")return null;
  if(random(limits.flagDenominator)===0){
    s.messages.push({kind:"flag",text:choose(FLAGS,s.messages,random),amount:0});
    s.pot=0;s.phase="flag";
    return {state:s,credit:0};
  }
  const amount=bet*(1+random(3));
  s.messages.push({kind:"reward",text:choose(GREEN,s.messages,random),amount});
  s.pot+=amount;
  if(s.messages.length>=limits.maxTexts){
    s.phase="banked";s.banked=s.pot;s.pot=0;
    return {state:s,credit:s.banked};
  }
  return {state:s,credit:0};
}
const isDone=s=>s.phase==="flag"||s.phase==="banked";
function sessionView(row){
  const s=row.red_thread;
  return {mode:"red-thread",id:row.id,game:"red",bet:Number(row.bet),phase:s.phase,
    pot:s.pot,total:s.banked,messages:s.messages,completed:isDone(s),maxTexts:limits.maxTexts};
}
function install({app,auth,withLockedPlayer,isUuid,random=randomInt}){
  app.post("/api/red-thread/action",auth,async(req,res)=>{
    const {id,action,opened}=req.body||{};
    if(!isUuid(id)||!["flip","bank","risk"].includes(action)||!Number.isInteger(opened)||opened<0||opened>=limits.maxTexts)return res.status(400).json({error:"Choose a valid message action."});
    try{
      const out=await withLockedPlayer(req.telegramUser,async(c,p)=>{
        const r=await c.query(
          "SELECT id,bet,red_thread FROM themed_bonus_sessions WHERE id=$1 AND player_id=$2 AND game='red' FOR UPDATE",
          [id,String(p.telegram_id)]);
        const row=r.rows[0];
        if(!row?.red_thread)return {status:404,data:{error:"No matching text bonus."}};
        if(row.red_thread.messages.length!==opened)return {status:409,data:{error:"A newer text was already opened. Review your updated bonus before choosing again."}};
        const next=stepThread(row.red_thread,action,Number(row.bet),random);
        if(!next)return {status:409,data:{error:"That action isn’t available. Reopen the bonus to see its current state."}};
        const {credit,state}=next,balance=Number(p.balance)+credit;
        if(!Number.isSafeInteger(balance)||balance<0)throw Error("Invalid text bonus balance");
        await c.query("UPDATE themed_bonus_sessions SET red_thread=$1::jsonb,total=$2,completed=$3 WHERE id=$4",
          [JSON.stringify(state),state.banked,isDone(state),id]);
        if(credit)await c.query("UPDATE players SET balance=$1,updated_at=NOW() WHERE telegram_id=$2",
          [balance,String(p.telegram_id)]);
        return {status:200,data:{session:sessionView({...row,red_thread:state}),balance,win:credit}};
      });
      res.status(out.status).json(out.data);
    }catch(error){
      console.error("Red thread bonus",error);res.status(500).json({error:"Could not save the text bonus. Reopen the casino to recover safely."});
    }
  });
}
module.exports={newThread,sessionView,stepThread,install};
