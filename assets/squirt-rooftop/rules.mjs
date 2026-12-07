export const BETS=Object.freeze([100,250,500,1000]);
export const NAMES=Object.freeze({lips:'Lips',crown:'Crown',skyline:'Austin skyline',diamond:'Diamond',sc:'SC monogram',seven:'Pink seven',champagne:'Champagne bottle',martini:'Martini glass',gun:'Squirt gun',wild:'Wild'});
export const BONUS_MS=15000, TARGET_MS=1100;
const marks=[[.19,'skyline'],[.34,'martini'],[.48,'lips'],[.61,'sc'],[.72,'gun'],[.81,'champagne'],[.88,'crown'],[.94,'diamond'],[.98,'seven'],[1,'wild']];
export function drawSymbol(n){return marks.find(([cut])=>n<cut)?.[1]??'wild';}
export const FIRST_BOARD=Object.freeze(['lips','sc','gun','crown','seven','skyline','skyline','champagne','wild','diamond','martini','lips','sc','skyline','crown']);
export const PATHS=Object.freeze([[0,3,6,9,12],[1,4,7,10,13],[2,5,8,11,14],[0,4,8,10,12],[2,4,6,10,14]].map(Object.freeze));
const VALUE={skyline:5,martini:5,lips:6,sc:6,gun:7,champagne:8,crown:9,diamond:10,seven:12,wild:12};
function match(symbols){const base=symbols.find(x=>x!=='wild')??'wild';return symbols.every(x=>x===base||x==='wild')?base:null;}
export function score(reels,bet){
  if(reels.length!==15||!BETS.includes(bet)||reels.some(x=>!Object.hasOwn(NAMES,x)))throw new Error('Invalid round');
  let returned=0, best=[];
  const wins=[];
  PATHS.forEach((path,i)=>{
    const symbols=path.map(n=>reels[n]), key=match(symbols);
    if(key){wins.push(i);returned+=Math.round(bet*VALUE[key]*27/50);return;}
    // Short matches are paid once per spin. A pair must be on a straight row;
    // three or four can be anywhere along a straight row, or start a diagonal.
    for(let start=0;start<(i<3?path.length-1:1);start++){
      for(let size=Math.min(4,path.length-start);size>Math.max(best.length,i<3?1:2);size--){
        if(match(symbols.slice(start,start+size))){best=path.slice(start,start+size);break;}
      }
    }
  });
  if(wins.length)return {returned,wins,matched:[...new Set(wins.flatMap(i=>PATHS[i]))],partial:false,combo:5};
  const pct=[0,0,55,175,255][best.length];
  return {returned:Math.round(bet*pct/100),wins,matched:best,partial:!!best.length,combo:best.length};
}

// Extra row roll plus natural rows gives an overall chance just over 4%.
const BONUS_ROW_CHANCE=.0393;
const HORIZONTAL_ROWS=PATHS.slice(0,3);
export function skylineBonusRow(reels){
  return HORIZONTAL_ROWS.findIndex(row=>row.every(i=>reels[i]==='skyline'));
}
export function drawBoard(random=Math.random){
  const board=Array.from({length:15},()=>drawSymbol(random()));
  // The feature roll stays independent of prior spins. The visible row is
  // always the trigger; naturally drawn skyline rows still count.
  if(random()<BONUS_ROW_CHANCE){
    const row=HORIZONTAL_ROWS[Math.floor(random()*HORIZONTAL_ROWS.length)];
    row.forEach(i=>{board[i]='skyline';});
  }
  return board;
}
export function tapReward(bet,roll){
  const multiplier=roll<.45?.25:roll<.8?.5:roll<.95?.75:1;
  return Math.max(1,Math.round(bet*multiplier));
}
