"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {newThread,stepThread,sessionView}=require("../red-thread");
const choices=(...v)=>max=>{const n=v.shift();assert(Number.isInteger(n)&&n>=0&&n<max);return n;};
function open(n=0){return stepThread(newThread(),"flip",100,choices(n,0));}
test("flip opens exactly one rewarding text but pays nothing until Bank It",()=>{
  const {state,credit}=open(1);
  assert.equal(state.pot,200);assert.equal(credit,0);assert.equal(state.phase,"choice");
  assert.equal(stepThread(state,"flip",100,()=>0),null);
  const final=stepThread(state,"bank",100);
  assert.equal(final.credit,200);assert.equal(final.state.banked,200);assert.equal(final.state.pot,0);
  assert.equal(stepThread(final.state,"bank",100),null);
});
test("red flag ends the bonus without touching any wallet coins",()=>{
  const {state}=open();
  const lost=stepThread(state,"risk",100,choices(0,0));
  assert.equal(lost.state.phase,"flag");assert.equal(lost.credit,0);
  assert.equal(lost.state.pot,0);assert.equal(lost.state.banked,0);
  assert.equal(lost.state.messages.at(-1).kind,"flag");
  assert.equal(stepThread(lost.state,"risk",100,()=>0),null);
});
test("successful third text automatically banks exactly once",()=>{
  let {state}=open();
  const second=stepThread(state,"risk",100,choices(1,1,0));
  assert.equal(second.credit,0);assert.equal(second.state.pot,300);
  const third=stepThread(second.state,"risk",100,choices(2,2,0));
  assert.equal(third.state.messages.length,3);
  assert.equal(third.credit,600);assert.equal(third.state.phase,"banked");
  assert.equal(stepThread(third.state,"bank",100),null);
  const api=sessionView({id:"example",bet:100,red_thread:third.state});
  assert.equal(api.total,600);assert.equal(api.completed,true);
  assert.equal(api.mode,"red-thread");
});
test("invalid actions cannot open a choice or debit a wallet",()=>{
  assert.equal(stepThread(newThread(),"bank",100),null);
  assert.equal(stepThread(newThread(),"risk",100),null);
  assert.equal(stepThread(newThread(),"flip",-100),null);
});
