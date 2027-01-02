import {currentDocumentOwner, documentScopeHeaders} from './documentRequestScope';

export type OriTask='design'|'precrease';
export interface NativeCompute {owner?:string; token:string}
export interface OriRequest {id:number; input:unknown; native?:NativeCompute}
export type OriReply={id:number;ok:true;result:unknown}|{id:number;ok:false;message:string;status?:number;code?:string};
interface Pending {
  id:number;
  resolve:(data:unknown)=>void;
  reject:(error:unknown)=>void;
  removeAbort:()=>void;
  native?:NativeCompute;
}
const createWorker=(task:OriTask)=>task==='design'
  ?new Worker(new URL('../workers/designKernel.worker.ts',import.meta.url),{type:'module',name:'design-kernel'})
  :new Worker(new URL('../workers/precreaseKernel.worker.ts',import.meta.url),{type:'module',name:'precrease-kernel'});

const aborted=()=>new DOMException('计算已取消。','AbortError');

async function stopNative(task:OriTask,host:NativeCompute){
  const response=await fetch('/api/'+task+'/cancel',{method:'POST',
    headers:{...documentScopeHeaders(host.owner),'Content-Type':'application/json','X-Zhezhi-Token':host.token},
    body:'{}',redirect:'error'});
  if(!response.ok||!(await response.json()).cancelled)throw Error('未确认计算进程已经停止，请重试。');
}

// A document owns independent lanes. Only reuse an idle worker, never let a
// previous worker settle a replacement task or cancel a peer's native process.
export class OriWorker {
  private active?:Pending;
  private worker?:Worker;
  private counter=0;
  private idle?:ReturnType<typeof setTimeout>;
  private stopping?:Promise<void>;
  private closed=false;

  constructor(private readonly task:OriTask,private readonly launch=createWorker,
    private readonly stopHost=stopNative){}

  private release(){
    clearTimeout(this.idle);
    const w=this.worker;
    this.worker=undefined;
    if(w){w.onmessage=null;w.onmessageerror=null;w.onerror=null;w.terminate();}
  }

  private finish(job:Pending){
    this.active=undefined;
    job.removeAbort();
    // This timer bounds idle memory only. An active search has no deadline.
    this.idle=setTimeout(()=>this.release(),45_000);
  }

  private open(){
    if(this.worker)return this.worker;
    const w=this.launch(this.task);
    this.worker=w;
    const fail=(message:string)=>{
      if(this.worker!==w)return;
      if(this.active)void this.cancel(new Error(message)).catch(()=>{});
      else this.release();
    };
    w.onerror=event=>{event.preventDefault();fail('计算线程异常退出，请检查本地资源并重试。');};
    w.onmessageerror=()=>fail('无法读取计算结果，请重新计算。');
    w.onmessage=({data}:MessageEvent<OriReply>)=>{
      if(this.worker!==w)return;
      const job=this.active;
      if(!job)return;
      if(!data||!Number.isSafeInteger(data.id)||data.id>job.id)return fail('计算线程返回的数据格式异常。');
      if(data.id!==job.id)return;
      if(data.ok===true&&data.result!==null&&typeof data.result==='object'&&!Array.isArray(data.result)){
        this.finish(job);job.resolve(data.result);
      }else if(data.ok===false&&typeof data.message==='string'){
        this.finish(job);
        if(!data.status||data.status>=500)this.release();
        job.reject(Object.assign(new Error(data.message),{status:data.status,code:data.code}));
      }else fail('计算结果不完整，原工程保持不变。');
    };
    return w;
  }

  async compute(input:unknown,signal?:AbortSignal,native?:NativeCompute):Promise<unknown>{
    signal?.throwIfAborted();
    if(this.stopping)await this.stopping;
    signal?.throwIfAborted();
    if(this.closed)throw aborted();
    if(this.active)throw Object.assign(new Error('当前文档已有同类计算正在进行，请等待或停止后重试。'),{status:429});
    clearTimeout(this.idle);
    const worker=this.open(), id=++this.counter;
    return new Promise((resolve,reject)=>{
      const abort=()=>{if(this.active?.id===id)void this.cancel(signal?.reason??aborted()).catch(()=>{});};
      this.active={id,resolve,reject,native,removeAbort:()=>signal?.removeEventListener('abort',abort)};
      signal?.addEventListener('abort',abort,{once:true});
      try{worker.postMessage({id,input,native} satisfies OriRequest);}
      catch(error){
        this.active.removeAbort();this.active=undefined;
        this.release();reject(error);
      }
    });
  }

  cancel(reason:unknown=aborted()):Promise<void>{
    if(this.stopping)return this.stopping;
    const job=this.active;
    if(!job)return Promise.resolve();
    this.active=undefined;
    job.removeAbort();
    this.release();
    job.reject(reason);
    if(!job.native)return Promise.resolve();
    const task=this.stopHost(this.task,job.native);
    this.stopping=task.finally(()=>{this.stopping=undefined;});
    return this.stopping;
  }

  close(){
    this.closed=true;
    void this.cancel().catch(()=>{});
    this.release();
  }
}

const lanes=new Map<string,OriWorker>();
if(typeof window!=='undefined')window.addEventListener?.('pagehide',()=>{
  for(const lane of lanes.values())lane.close();
  lanes.clear();
});
export function oriWorkerRequest(route:string,input:unknown,signal?:AbortSignal,token?:string):Promise<unknown>|undefined{
  if(route!=='design/compute'&&route!=='design/cancel'&&route!=='precrease/compute'&&route!=='precrease/cancel')return;
  const task=route.startsWith('design/')?'design':'precrease';
  const owner=token===undefined?undefined:currentDocumentOwner();
  const key=task+'/'+(token===undefined?'web':owner??'desktop');
  let lane=lanes.get(key);
  if(route.endsWith('/cancel')){
    return (lane?.cancel()??Promise.resolve()).then(()=>({cancelled:true}));
  }
  if(!lane){lane=new OriWorker(task);lanes.set(key,lane);}
  return lane.compute(input,signal,token===undefined?undefined:{owner,token});
}
