import type {Candidate22,Material22} from './protocol';
export {creaseDoc22} from './creaseDoc';

export interface FlatRequest22 {
  candidate:Candidate22;
  paperWidth:number;
  mode:'original'|'assign'|'repair';
}
export type FlatReply22 =
  | {kind:'progress';text:string}
  | {kind:'result';result:Material22}
  | {kind:'error';text:string};

/** One job per worker. Cancellation interrupts synchronous contact search too. */
export function check22(candidate:Candidate22,paperWidth:number,mode:FlatRequest22['mode'],
  signal:AbortSignal,progress?:(text:string)=>void):Promise<Material22> {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const worker = new Worker(new URL('../../workers/exploriFlat.worker.ts',import.meta.url),{type:'module'});
    function stop() {
      signal.removeEventListener('abort',abort);
      worker.onmessage = worker.onmessageerror = worker.onerror = null;
      worker.terminate();
    }
    function fail(error:unknown) {stop();reject(error);}
    function abort() {fail(signal.reason);}
    signal.addEventListener('abort',abort,{once:true});
    worker.onerror = event=>fail(Error(event.message || '平折核验线程启动失败。'));
    worker.onmessageerror = ()=>fail(Error('无法读取平折核验结果。'));
    worker.onmessage = ({data}:MessageEvent<FlatReply22>)=>{
      if (data.kind==='progress') progress?.(data.text);
      else if (data.kind==='result') {stop();resolve(data.result);}
      else fail(Error(data.text || '平折核验未完成。'));
    };
    try {worker.postMessage({candidate,paperWidth,mode} satisfies FlatRequest22);}
    catch (error) {fail(error);}
  });
}
