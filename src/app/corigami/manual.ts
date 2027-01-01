import type {CoLine,CoMesh} from './protocol';
export {rebuildManual} from './manualGeometry';
export {matchesManualLines} from './manualLines';

export interface ManualRequest {id:number;type:'run';input:{source:CoMesh;lines:CoLine[]}}
export type ManualReply={id:number;type:'result';result:CoMesh}|{id:number;type:'error';message:string};
let sequence=0;

/** A dedicated worker per request makes even synchronous geometry checks
 * immediately stoppable. No timer or face budget is applied to manual work. */
export function runManual(source:CoMesh,lines:CoLine[],signal:AbortSignal):Promise<CoMesh>{
  return new Promise((resolve,reject)=>{
    const cancelled=()=>new DOMException('已停止手改折叠。','AbortError');
    if(signal.aborted){reject(cancelled());return;}
    const id=++sequence;
    let worker:Worker;
    try{worker=new Worker(new URL('../../workers/corigamiManual.worker.ts',import.meta.url),{type:'module'});}
    catch{reject(Error('无法启动手改折叠计算线程。'));return;}
    function finish(){
      signal.removeEventListener('abort',abort);
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      worker.terminate();
    }
    function abort(){finish();reject(cancelled());}
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data}:MessageEvent<ManualReply>)=>{
      if(data?.id!==id)return;
      finish();
      if(data.type==='result')resolve(data.result);
      else reject(Error(data.message||'手改折叠计算失败。'));
    };
    worker.onerror=()=>{finish();reject(Error('手改折叠计算线程异常结束。'));};
    worker.onmessageerror=()=>{finish();reject(Error('无法读取手改折叠结果。'));};
    try{worker.postMessage({id,type:'run',input:{source,lines}} satisfies ManualRequest);}
    catch{finish();reject(Error('无法发送手改折痕数据。'));}
  });
}
