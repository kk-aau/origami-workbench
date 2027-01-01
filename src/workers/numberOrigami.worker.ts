import {generateAngleNumber,generateNumberOrigami,generateNumberVariant} from '../app/numberOrigami';
import {generateIntegralNumber} from '../app/numberOrigamiIntegral';
import {generateNumberFamily,identifyNumberFamily} from '../app/numberOrigamiFamily';
import type {NumberOrigamiReply,NumberRequest} from '../app/numberOrigamiTask';

self.onmessage=({data}:MessageEvent<NumberRequest>)=>{
  try{
    if('identify' in data){
      self.postMessage({model:identifyNumberFamily(data.identify)} satisfies NumberOrigamiReply<string|undefined>);
      return;
    }
    if(data.angle&&(data.divisions===undefined||data.familyId))throw Error('请选择角平分线方案对应的数字和等分。');
    if(data.integerOnly&&(data.angle||data.familyId))throw Error('整格点筛选不能与同图换字或角平分线备选同时使用。');
    if(data.variant!==undefined&&(data.angle||data.familyId))throw Error('单独折法不能与同图换字或角平分线备选同时使用。');
    const model=data.variant!==undefined?generateNumberVariant(data.text,data.variant,data.divisions,data.integerOnly):
      data.integerOnly?generateIntegralNumber(data.text,data.divisions):
      data.familyId?generateNumberFamily(data.familyId,data.text):
      data.angle?generateAngleNumber(data.text,data.divisions!):
      generateNumberOrigami(data.text,message=>self.postMessage({message} satisfies NumberOrigamiReply),undefined,data.divisions);
    if(data.divisions!==undefined&&(model.markingDivisions??model.divisions)!==data.divisions)throw Error('生成结果不符合指定等分。');
    self.postMessage({model} satisfies NumberOrigamiReply);
  }catch(error){self.postMessage({error:error instanceof Error?error.message:String(error)} satisfies NumberOrigamiReply);}
};
