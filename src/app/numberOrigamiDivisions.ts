import {digitTarget} from './numberOrigamiSearch';
import {minimumNumberSide} from './numberOrigamiRoute';
import index from './numberOrigamiGridIndex.json';
import obliqueIndex from './numberObliqueIndex.json';
import peaks from './numberOrigamiDepths.json';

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
  const options:number[]=[],verified:number[]=[];
  for(let n=16;n<=maxNumberDivisions;n++){
    if(!numberDivisionFactors.some(d=>n%d===0))continue;
    const saved=hasNumberLayout(text,n)||hasObliqueParts(text,n);
    if(n<floor&&!saved)continue;
    options.push(n);
    if(saved)verified.push(n);
  }
  // The small menu index contains measured peaks in ascending side order.
  // A fresh solve must still verify its own layer order and actual depth.
  const depths:Record<number,number>={};
  verified.forEach((n,i)=>{depths[n]=peaks[Number(text)][i];});
  const recommended=recommendNumberSide(verified,depths)!;
  return {min:options[0],max:maxNumberDivisions,recommended,options,verified,depths};
}

export function recommendNumberSide(available:readonly number[],depths:Record<number,number>){
  const order=[16,20,24,28,32,30,26,22,18,25,21,27].filter(n=>available.includes(n)&&depths[n]);
  if(!order.length)return;
  // Prefer straightforward divisions. Change grid when the easier choice
  // would add three or more layers to the thickest area.
  const thin=Math.min(...order.map(n=>depths[n]));
  if(depths[order[0]]<=thin+2)return order[0];
  return order.find(n=>depths[n]<=thin+1);
}
