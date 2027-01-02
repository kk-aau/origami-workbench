/// <reference lib="webworker" />
import type {OriRequest,OriReply,NativeCompute,OriTask} from '../app/oriWorker';
import {documentScopeHeaders} from '../app/documentRequestScope';

type Compute=(input:unknown,host?:NativeCompute)=>Promise<unknown>;

// Desktop uses the existing per-document Rust child process. The worker owns
// serialization, network IO and the potentially large JSON result.
export async function computeNative(task:OriTask,input:unknown,host?:NativeCompute){
  if(!host?.token)throw new Error('本地服务未连接，请重新打开工作区。');
  const response=await fetch('/api/'+task+'/compute',{
    method:'POST',redirect:'error',
    headers:{...documentScopeHeaders(host.owner),'Content-Type':'application/json','X-Zhezhi-Token':host.token},
    body:JSON.stringify(input),
  });
  let data;
  try{data=await response.json();}
  catch{throw Error('本地计算服务返回格式异常，请检查启动日志。');}
  if(!response.ok)throw Object.assign(new Error(data?.error||'本地计算未完成，请重试。'),{status:response.status,code:data?.code});
  return data;
}

export function serveKernel(compute:Compute){
  const scope=self as unknown as DedicatedWorkerGlobalScope;
  scope.onmessage=async ({data:{id,input,native}}:MessageEvent<OriRequest>)=>{
    try{
      const result=await compute(input,native);
      scope.postMessage({id,ok:true,result} satisfies OriReply);
    }catch(error){
      const e=error as Error & {status?:number;code?:string};
      scope.postMessage({id,ok:false,message:e?.message||'计算失败，原工程保持不变。',status:e?.status,code:e?.code} satisfies OriReply);
    }
  };
}
