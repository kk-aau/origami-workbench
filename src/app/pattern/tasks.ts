import type {PatternDocument,XY} from './model';
import type {solveVariableCandidates} from './constraints';
import type {Evaluation} from './evaluate';
import type {TransformSpec,transformSketch} from './operations';

interface Input {doc:PatternDocument}
export interface Jobs {
  evaluate:{input:Input;result:Evaluation};
  solve:{input:Input&{pinned:string[]};result:PatternDocument};
  inverse:{input:Input&{name:string};result:ReturnType<typeof solveVariableCandidates>};
  faces:{input:Input&{coords:Record<string,XY>};result:PatternDocument};
  transform:{input:Input&{coords:Record<string,XY>;selection:string[];spec:TransformSpec};result:ReturnType<typeof transformSketch>};
}
export type PatternRequest={[K in keyof Jobs]:{kind:K;input:Jobs[K]['input']}}[keyof Jobs];
export type PatternReply={ok:true;value:Jobs[keyof Jobs]['result']}|{ok:false;error:string};

/** Scheduling thresholds, never geometric limits. The worker runs the same
 * solver, with the same tolerances, as the immediate small-sketch path. */
export function needsBackgroundCalculation(doc:PatternDocument){
  if(doc.source==='sketch')return doc.constraints.length>=24||doc.points.length>96||doc.edges.length>192;
  const {arms,layers,shift,subdivide}=doc.spiral;
  return typeof arms!=='number'||typeof layers!=='number'||typeof shift!=='number'||
    arms*(layers*(subdivide?2:1)+shift+2)>384;
}

export function startPatternJob<K extends keyof Jobs>(kind:K,input:Jobs[K]['input'],
  factory=()=>new Worker(new URL('../../workers/pattern.worker.ts',import.meta.url),{type:'module'})){
  let cancel=()=>{};
  const promise=new Promise<Jobs[K]['result']>((resolve,reject)=>{
    let done=false,worker:Worker|undefined;
    const finish=(fn:()=>void)=>{
      if(done)return;
      done=true;
      worker?.terminate();
      fn();
    };
    const fail=(error:unknown)=>finish(()=>reject(error));
    cancel=()=>fail(new DOMException('已停止镶嵌计算。','AbortError'));
    try{
      worker=factory();
      worker.onmessage=({data}:MessageEvent<PatternReply>)=>{
        if(data?.ok&&data.value!==undefined)finish(()=>resolve(data.value as Jobs[K]['result']));
        else fail(Error(data?.ok===false?data.error:'镶嵌线程返回的结果不完整。'));
      };
      worker.onerror=e=>fail(Error(e.message||'镶嵌求解线程异常，请重新计算。'));
      worker.onmessageerror=()=>fail(Error('镶嵌结果传输失败，请重新计算。'));
      worker.postMessage({kind,input});
    }catch(e){fail(e);}
  });
  return {promise,cancel};
}
