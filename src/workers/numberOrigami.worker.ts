import {generateNumberOrigami} from '../app/numberOrigami';
import type {NumberOrigamiReply} from '../app/numberOrigamiTask';

self.onmessage=({data}:MessageEvent<{text:string;divisions?:number}>)=>{
  try{
    const model=generateNumberOrigami(data.text,message=>self.postMessage({message} satisfies NumberOrigamiReply),undefined,data.divisions);
    self.postMessage({model} satisfies NumberOrigamiReply);
  }catch(error){self.postMessage({error:error instanceof Error?error.message:String(error)} satisfies NumberOrigamiReply);}
};
