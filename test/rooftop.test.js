"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {sessionFor,takeTarget,CYCLE_MS,JITTER_MS}=require("../rooftop");
test("only five literal skylines in a straight row unlock the pool",async()=>{
  const {FIRST_BOARD,PATHS,skylineBonusRow,score,drawBoard}=await import("../assets/squirt-rooftop/rules.mjs");
  for(let i=0;i<3;i++){
    const b=Array(15).fill("martini");
    PATHS[i].forEach(j=>b[j]="skyline");
    assert.equal(skylineBonusRow(b),i);
    b[PATHS[i][4]]="wild";assert.equal(skylineBonusRow(b),-1);
  }
  const diagonal=Array(15).fill("gun");
  PATHS[3].forEach(i=>diagonal[i]="skyline");assert.equal(skylineBonusRow(diagonal),-1);
  assert.equal(skylineBonusRow(Array(15).fill("diamond")),-1);
  const rolls=Array(15).fill(.5).concat(0,.5);
  assert.equal(skylineBonusRow(drawBoard(()=>rolls.shift())),1);
  assert.equal(score(FIRST_BOARD,100).returned,55);
});
test("server accepts each target once and rejects early, late, or finished hits",()=>{
  const s=sessionFor(Array(15).fill("skyline"),100,{id:()=>"sample",spot:()=>2});
  const start=100_000,reward=()=>50;
  s.startedAt=start;s.expires=start+15_000;
  assert(s.targets.every((x,i)=>!i||s.targets[i-1]!==x));
  assert.equal(takeTarget(s,1,start-1,1100,reward),0);
  assert.equal(takeTarget(s,1,start+100,1100,reward),50);
  assert.equal(takeTarget(s,1,start+110,1100,reward),0);
  assert.equal(takeTarget(s,2,start+CYCLE_MS-1,1100,reward),0);
  assert.equal(takeTarget(s,2,start+CYCLE_MS+1101+JITTER_MS,1100,reward),0);
  assert.equal(takeTarget(s,12,s.expires+JITTER_MS+1,1100,reward),0);
  assert.equal(s.total,50);
  s.done=true;assert.equal(takeTarget(s,2,start+CYCLE_MS,1100,reward),0);
});
test("short combinations return the disclosed whole-coin amount only once",async()=>{
  const {score}=await import("../assets/squirt-rooftop/rules.mjs");
  const pair=['gun','champagne','skyline','martini','gun','skyline','sc','sc','lips','martini','lips','champagne','champagne','lips','crown'];
  const triple=['wild','sc','martini','skyline','sc','martini','sc','lips','wild','martini','lips','crown','gun','gun','wild'];
  const four=['lips','lips','martini','martini','gun','diamond','martini','crown','gun','wild','lips','diamond','martini','lips','skyline'];
  assert.equal(score(pair,250).returned,138);
  assert.equal(score(triple,100).returned,175);
  assert.equal(score(four,100).returned,255);
  assert.equal(score(Array(15).fill("skyline"),100).returned,1350);
});
