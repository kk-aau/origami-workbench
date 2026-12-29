import {generateRelief,type ReliefInput,type ReliefResponse} from '../app/reliefFold';

self.onmessage=({data}:{data:ReliefInput})=>{
  try{self.postMessage({fold:generateRelief(data)} satisfies ReliefResponse);}
  catch(error){self.postMessage({error:error instanceof Error?error.message:'无法生成折痕图。'} satisfies ReliefResponse);}
};
