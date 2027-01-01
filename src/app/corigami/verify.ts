import type {CoMesh} from './protocol';
import type {CoCheck} from './verifyBase';
export {verifyBase,type CoCheck} from './verifyBase';

export interface VerifyRequest {id:number;type:'run';input:{mesh:CoMesh;paperWidth:number}}
export type VerifyReply={id:number;type:'progress';stage:string}
  |{id:number;type:'result';result:CoCheck}|{id:number;type:'error';message:string};

let jobId=0;
/** Each manual verification owns its worker and can be cancelled even
 * during synchronous layer search. There is no wall-clock budget. */
export function runVerification(mesh:CoMesh,paperWidth:number,signal:AbortSignal,
  onProgress?:(stage:string)=>void):Promise<CoCheck>{
  return new Promise((resolve,reject)=>{
    const cancelled=()=>new DOMException('已停止验证平折。','AbortError');
    if(signal.aborted){reject(cancelled());return;}
    const id=++jobId,worker=new Worker(new URL('../../workers/corigamiVerify.worker.ts',import.meta.url),{type:'module'});
    function close(){
      signal.removeEventListener('abort',abort);
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      worker.terminate();
    }
    function abort(){close();reject(cancelled());}
    function fail(error:unknown){close();reject(error);}
    signal.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data}:MessageEvent<VerifyReply>)=>{
      if(data.id!==id||signal.aborted)return;
      if(data.type==='progress'){onProgress?.(data.stage);return;}
      if(data.type==='error'){fail(Error(data.message));return;}
      close();
      resolve(data.result);
    };
    worker.onerror=e=>fail(Error(e.message||'平折验证线程运行失败。'));
    worker.onmessageerror=()=>fail(Error('无法读取平折验证结果。'));
    try{worker.postMessage({id,type:'run',input:{mesh,paperWidth}} satisfies VerifyRequest);}
    catch(error){fail(error);}
  });
}
