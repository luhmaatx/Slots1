const test = require("node:test");
const assert = require("node:assert/strict");
const {themedSmallReturn} = require("../server");
const board = (...entries) => {
  const reels = Array.from({length:15}, (_,i)=>["heart","rose","diamond","ring","flag","heels","wild"][i%7]);
  for (const [index,symbol] of entries) reels[index]=symbol;
  return reels;
};
test("only First Class and Red Flags get one straight non-wild pair return, rounded down", () => {
  const reels = board([0,"heart"],[3,"heart"],[1,"rose"],[4,"rose"]);
  assert.deepEqual(themedSmallReturn("red",reels,100,0,0),{amount:35,indexes:[0,3]});
  assert.deepEqual(themedSmallReturn("first",reels,250,0,2),{amount:87,indexes:[0,3]});
  assert.equal(themedSmallReturn("brat",reels,100,0,0),null);
  assert.equal(themedSmallReturn("red",reels,100,100,0),null);
  assert.equal(themedSmallReturn("first",reels,100,0,3),null);
});
test("wild or diagonal pairs are not eligible", () => {
  const reels = board([0,"wild"],[3,"wild"],[1,"diamond"],[4,"flag"],[2,"rose"],[5,"heels"],[4,"rose"]);
  assert.equal(themedSmallReturn("red",reels,100,0,0),null);
});
