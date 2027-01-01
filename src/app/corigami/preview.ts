import {decodeSolution,type CoEngine,type Notify} from './client';
import type {CoInput,CoSolution} from './protocol';

/** A gesture has one running calculation, one replaceable request, and one
 * rendered frame. Releasing the control promotes an exact calculation only.
 * No approximate, reduced-budget or hand-interpolated mesh can be committed. */
interface Request {
  key:string;
  input:CoInput;
  controller:AbortController;
  promise:Promise<CoSolution>;
  resolve:(value:CoSolution)=>void;
  reject:(err:unknown)=>void;
  progress:Notify;
}
const obsolete=()=>new DOMException('试算已更新。','AbortError');
const quiet=()=>{};
function create(input:CoInput,key:string):Request{
  let resolve!:Request['resolve'],reject!:Request['reject'];
  const promise=new Promise<CoSolution>((ok,fail)=>{resolve=ok;reject=fail;});
  return {key,input,controller:new AbortController(),promise,resolve,reject,progress:quiet};
}

export class PreviewQueue {
  private running?:Request;
  private waiting?:Request;
  private frame?:{key:string;value:CoSolution};
  private timer?:ReturnType<typeof setTimeout>;
  private committing=false;
  constructor(private readonly engine:Pick<CoEngine,'request'>,private readonly grace=1600){}
  private async start(job:Request){
    this.running=job;
    const {input,controller}=job;
    try{
      const raw=await this.engine.request(input,controller.signal,t=>job.progress(t));
      controller.signal.throwIfAborted();
      const value=decodeSolution(input,raw);
      this.frame={key:job.key,value};
      job.resolve(value);
    }catch(error){job.reject(error);}
    finally{
      if(this.running!==job)return;
      this.running=undefined;
      clearTimeout(this.timer);this.timer=undefined;
      const next=this.waiting;
      this.waiting=undefined;
      if(next)void this.start(next);
    }
  }
  private dropWaiting(){
    this.waiting?.reject(obsolete());this.waiting=undefined;
    clearTimeout(this.timer);this.timer=undefined;
  }
  private enqueue(input:CoInput,progress:Notify):Promise<CoSolution>{
    const key=JSON.stringify(input);
    if(this.waiting?.key===key){
      this.waiting.progress=progress;
      return this.waiting.promise;
    }
    if(this.running?.key===key&&!this.running.controller.signal.aborted){
      this.dropWaiting();
      this.running.progress=progress;
      return this.running.promise;
    }
    if(this.frame?.key===key){
      this.dropWaiting();
      this.running?.controller.abort();
      return Promise.resolve(this.frame.value);
    }
    const job=create(input,key);
    job.progress=progress;
    if(!this.running)void this.start(job);
    else{
      this.waiting?.reject(obsolete());
      this.waiting=job;
      // Only pre-empt work the author has superseded. A current preview or
      // an accepted solve has no time limit imposed by this queue.
      const old=this.running;
      this.timer??=setTimeout(()=>{
        if(this.running===old&&this.waiting)old.controller.abort();
      },this.grace);
    }
    return job.promise;
  }
  preview(input:CoInput){
    return this.committing?Promise.reject(obsolete()):this.enqueue(input,quiet);
  }
  async accept(input:CoInput,signal:AbortSignal,progress:Notify){
    signal.throwIfAborted();
    if(this.committing)throw Error('计算仍在进行。');
    this.committing=true;
    const cancel=()=>this.clear();
    signal.addEventListener('abort',cancel,{once:true});
    try{
      const result=await this.enqueue(input,progress);
      signal.throwIfAborted();
      return result;
    }finally{
      signal.removeEventListener('abort',cancel);
      this.committing=false;
      this.frame=undefined;
    }
  }
  clear(){
    this.dropWaiting();
    this.frame=undefined;
    this.running?.controller.abort();
  }
}
