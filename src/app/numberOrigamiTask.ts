import type {NumberOrigamiModel} from './numberOrigamiPaper';
import type {Doc} from '../core/types';
import type {NumberVariantId} from './numberOrigamiVariants';

export type NumberRequest={text:string;divisions?:number;familyId?:string;angle?:boolean;integerOnly?:boolean;variant?:NumberVariantId}|{identify:Doc};
export type NumberOrigamiReply<T=NumberOrigamiModel>={model:T}|{error:string}|{message:string};
export function startNumberOrigami(text:string,progress?:(message:string)=>void,divisions?:number,familyId?:string,angle=false,integerOnly=false,variant?:NumberVariantId){
  return runTask<NumberOrigamiModel>({text,divisions,familyId,angle,integerOnly,variant},progress);
}
export async function identifySavedFamily(identify:Doc){
  return runTask<string|undefined>({identify}).promise;
}
function runTask<T>(request:NumberRequest,progress?:(message:string)=>void){
  const worker=new Worker(new URL('../workers/numberOrigami.worker.ts',import.meta.url),{type:'module'});
  let cancel=()=>{};
  const promise=new Promise<T>((resolve,reject)=>{
    let settled=false;
    const finish=(reply:NumberOrigamiReply<T>)=>{
      if(settled)return;
      if('message' in reply){progress?.(reply.message);return;}
      settled=true;
      worker.terminate();
      if('error' in reply)reject(Error(reply.error));
      else resolve(reply.model);
    };
    cancel=()=>finish({error:'已停止生成。'});
    worker.onerror=e=>finish({error:e.message||'数字折纸计算线程未能启动。'});
    worker.onmessageerror=()=>finish({error:'数字折纸结果传输失败。'});
    worker.onmessage=({data}:MessageEvent<NumberOrigamiReply<T>>)=>finish(data);
    try{worker.postMessage(request);}
    catch(error){finish({error:error instanceof Error?error.message:String(error)});}
  });
  return {promise,cancel};
}
