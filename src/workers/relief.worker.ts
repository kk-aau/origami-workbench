import {generateRelief,type ReliefInput} from '../app/reliefFold';
import {generateReliefLetter,type ReliefLetterInput,type ReliefLetterFold} from '../app/reliefLetter';

self.onmessage=({data}:{data:ReliefInput|ReliefLetterInput})=>{
  try{
    const fold='kind' in data?generateReliefLetter(data):generateRelief(data);
    self.postMessage({fold} satisfies {fold:ReliefLetterFold|ReturnType<typeof generateRelief>});
  }catch(error){
    const point=error instanceof Error&&'point' in error?error.point:undefined;
    const limits=error instanceof Error&&'ratioRange' in error?error.ratioRange:undefined;
    const heightRange='kind' in data&&Array.isArray(limits)&&limits.length===2&&limits.every(Number.isFinite)
      ?limits.map(k=>k*data.paperWidth):undefined;
    self.postMessage({heightRange,error:error instanceof Error?error.message:'无法生成折痕图。',
      point:Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)?point:undefined});
  }
};
