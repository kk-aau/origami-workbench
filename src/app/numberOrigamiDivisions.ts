import {digitTarget} from './numberOrigamiSearch';
import {minimumNumberSide} from './numberOrigamiRoute';
import index from './numberOrigamiGridIndex.json';
import obliqueIndex from './numberObliqueIndex.json';
import peaks from './numberOrigamiDepths.json';
import shortcutIndex from './numberOrigamiShortcuts.json';
import refinements from './numberOrigamiRefinementIndex.json';

// A second generation of verified candidates may reduce the thickness
// of a known side or make a previously unavailable side possible. The
// menu never imports material coordinates or precomputed layer stacks.
type RefinedSide=readonly [side:number,peak:number];
type RefinementTable=Record<string,readonly RefinedSide[]|undefined>;
const updates=refinements.choices as unknown as RefinementTable;
const angleChoices=refinements.angles as unknown as RefinementTable;
const primaryAngles=refinements.primary as Record<string,readonly number[]|undefined>;
interface PreviousChoices {depths:Record<number,number>;optimized:number[]}
export function refinedSide(text:string,side:number){
  return updates[text]?.find(row=>row[0]===side);
}
export function numberAngleOptions(text:string){
  return (angleChoices[text]??[]).map(([side,peak])=>({side,peak}));
}

// Some ordinary entries already contain an exact angle bisector. Do not
// duplicate them among the alternatives for the same paper size.
export function usesNumberBisector(text:string,side:number){
  return primaryAngles[text]?.includes(side)??false;
}

// The menu only loads the small address book. 'g' and 'b' point into
// existing layouts and bands. The two mirror bits reflect x and y.
// 's' has its own geometry in the generator, never a saved layer order.
export type ShortcutRecipe = readonly [side:number,formerPeak:number,kind:'g'|'b',source:number,mirrors:number]
  | readonly [side:number,formerPeak:number,kind:'s'];
const recipes=shortcutIndex as unknown as Record<string,readonly ShortcutRecipe[]|undefined>;
export function shortcutRecipe(text:string,side:number){
  return recipes[text]?.find(r=>r[0]===side);
}

export function hasObliqueParts(text:string,side:number){
  return side>=16&&side<=maxNumberDivisions&&!!(obliqueIndex[Number(text)]&(1<<(side-16)));
}

export const numberDivisionFactors=[2,3,5,7,9,11,13] as const;
export const maxNumberDivisions=32;
export function numberGridGuide(n:number){
  let parts=n,halves=0;
  while(parts>1&&parts%2===0){parts/=2;halves++;}
  if(parts===1)return '每边连续对折 '+halves+' 次';
  const first=parts===15?'先分 3 份，每份再分 5 份':parts===25?'先分 5 份，每份再分 5 份':
    parts===27?'每边连续三等分 3 次':parts===21?'先分 3 份，每份再分 7 份':'每边先分 '+parts+' 份';
  return first+(halves?'，再逐份对折 '+halves+' 次':'');
}
export function inverseDigits(rows:readonly string[]){
  return rows.map(row=>Array.from(row,c=>c==='#'?'.':'#').join(''));
}
export function hasNumberLayout(text:string,side:number){
  return side>=16&&side<=maxNumberDivisions&&!!(index[Number(text)]&(1<<(side-16)));
}

export function numberDivisionChoices(raw:string){
  const {text,rows}=digitTarget(raw);
  // Perimeter for tracing either ink or the light background, including
  // return bridges. This is a search bound for these two constructions.
  // 16 is also the first square whose diagonal spans the complete target.
  const floor=Math.max(16,Math.min(minimumNumberSide(rows),minimumNumberSide(inverseDigits(rows))));
  const options:number[]=[],verified:number[]=[],optimized:number[]=[];
  for(let n=16;n<=maxNumberDivisions;n++){
    const extra=shortcutRecipe(text,n);
    // The two 23-division solutions can be selected only for their own
    // digits. They must not turn other prime sizes into search options.
    if(!extra&&!numberDivisionFactors.some(d=>n%d===0))continue;
    if(extra)optimized.push(n);
    const saved=extra||hasNumberLayout(text,n)||hasObliqueParts(text,n);
    if(n<floor&&!saved)continue;
    options.push(n);
    if(saved)verified.push(n);
  }
  // The small menu index contains measured peaks in ascending side order.
  // A zero former peak means the side was not available in the base set.
  // A fresh solve must still verify its own layer order and actual depth.
  const depths:Record<number,number>={};
  verified.forEach((n,i)=>{depths[n]=peaks[Number(text)][i];});
  const originalDepths={...depths};
  for(const [n,formerPeak] of recipes[text]??[])originalDepths[n]=formerPeak;
  const previous:PreviousChoices={depths:{...depths},optimized:optimized.slice()};
  for(const [n,peak] of updates[text]??[]){
    if(!options.includes(n))options.push(n);
    if(!verified.includes(n))verified.push(n);
    if(!optimized.includes(n))optimized.push(n);
    depths[n]=peak;
  }
  for(const list of [options,verified,optimized])list.sort((a,b)=>a-b);
  const recommended=recommendNumberSide(verified,depths,optimized,originalDepths,previous)!;
  return {min:options[0],max:maxNumberDivisions,recommended,options,verified,depths,optimized,originalDepths,previous};
}

function simpleGrid(order:readonly number[],depths:Record<number,number>){
  const known=order.filter(n=>depths[n]);
  if(!known.length)return;
  const thin=Math.min(...known.map(n=>depths[n]));
  return depths[known[0]]<=thin+2?known[0]:known.find(n=>depths[n]<=thin+1);
}

export function recommendNumberSide(available:readonly number[],depths:Record<number,number>,
  optimized:readonly number[]=[],originalDepths:Record<number,number>=depths,previous?:PreviousChoices):number|undefined{
  const order=[16,20,24,28,32,30,26,22,18,25,21,27,23].filter(n=>available.includes(n)&&depths[n]);
  // Keep the previous recommendation as a bound, including when filtered.
  // Reapplying the easy-grid tie break to improved depths could switch a
  // 25/14 to a 24/15 even though the first design is still available.
  const prior=previous&&recommendNumberSide(available,previous.depths,previous.optimized,originalDepths);
  const usual=prior??simpleGrid(order,originalDepths)??simpleGrid(order,depths);
  if(usual===undefined)return;
  return order.filter(n=>(optimized.includes(n)||n===usual)&&n<=usual&&depths[n]<=depths[usual]&&
      (n!==23||depths[n]<depths[usual]))
    .sort((a,b)=>depths[a]-depths[b]||a-b)[0]??usual;
}
