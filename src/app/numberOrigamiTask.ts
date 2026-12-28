import type {NumberOrigamiModel} from './numberOrigamiPaper';

export type NumberOrigamiReply={model:NumberOrigamiModel}|{error:string}|{message:string};
export function startNumberOrigami(text:string,progress?:(message:string)=>void,divisions?:number){
  const worker=new Worker(new URL('../workers/numberOrigami.worker.ts',import.meta.url),{type:'module'});
  let cancel=()=>{};
  const promise=new Promise<NumberOrigamiModel>((resolve,reject)=>{
    let settled=false;
    const finish=(reply:NumberOrigamiReply)=>{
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
    worker.onmessage=({data}:MessageEvent<NumberOrigamiReply>)=>finish(data);
    try{worker.postMessage({text,divisions});}
    catch(error){finish({error:error instanceof Error?error.message:String(error)});}
  });
  return {promise,cancel};
}
