import { emptyFoldResult,unresolvedDiagramTimeout } from './flatFold';
import { type Doc, type FlatFoldOptions, type FlatWorkerRequest, type FlatFoldResult, type FoldGraph } from './types';
import {rememberCompletedModelSurface} from './modelSurfaceCache';
import type {ModelOverlapProgress,FlatFoldPublication} from './modelSurfaceProtocol';
import {RegionParallelPoolOwner,terminateCalculationWorker,type RegionParallelMessage} from './regionParallelProtocol';
import type {FlatComputationProgress} from './flatComputationProgress';

export interface FlatFoldTask { promise: Promise<FlatFoldResult>; cancel(): void }
// Manual calculations wait for a terminal solver result. Finite deadlines are
// opt-in for callers such as automatic previews; Infinity explicitly disables them.
export type ParallelStatus=Extract<RegionParallelMessage,{type:'region-parallel-status'}>|{type:'region-pool-failure';reason:string};
interface TaskOptions { onParallelStatus?:(status:ParallelStatus)=>void; timeoutMs?: number; onProgress?: (result: FlatFoldResult) => void; onComputationProgress?:(progress:FlatComputationProgress)=>void; onSource?: (graph: FoldGraph) => void; timeoutForFaces?: (faceCount: number) => number }
export function startFlatFold(doc: Doc, options: FlatFoldOptions & TaskOptions = {}): FlatFoldTask {
  return startTask({ doc, ...(options.onSource||options.timeoutForFaces?{includeSource:true}:{}), options: { startingFace: options.startingFace, ...(options.flatCreases===undefined?{}:{flatCreases:options.flatCreases}), ...(options.solutionIndex===undefined?{}:{solutionIndex:options.solutionIndex}), ...(options.constraints===undefined?{}:{constraints:options.constraints}), ...(options.layerAdjustment===undefined?{}:{layerAdjustment:options.layerAdjustment}), ...(options.layerPreferences===undefined?{}:{layerPreferences:options.layerPreferences}), ...(options.relativeConstraints===undefined?{}:{relativeConstraints:options.relativeConstraints}) } }, options);
}
/** Reanalyse the edited model itself, never regenerate it from the source document. */
export function startFlatLayerReanalysis(result: FlatFoldResult, options: TaskOptions & Pick<FlatFoldOptions,'solutionIndex'|'constraints'|'layerAdjustment'|'layerPreferences'|'relativeConstraints'> = {},sourceDoc?:Doc): FlatFoldTask {
  options={...options,relativeConstraints:options.relativeConstraints??result.layers.relativeConstraints, constraints:options.constraints??result.layers.constraints};
  const pending = structuredClone(result);
  delete pending.computationTimeMs;
  pending.layers = { status: 'unknown', message: '正在重新分析修改后的模型层序。',...(options.layerAdjustment&&result.layers.solutionIndex===undefined&&result.layers.faceOrders?{faceOrders:structuredClone(result.layers.faceOrders)}:{}) };
  if (pending.geometry.graph) {
    for (const key of ['faceOrders', 'faces_normal', 'faces_matrix', 'faces_matrix2']) delete pending.geometry.graph[key];
  }
  // The worker can replay a saved witness or derive one from an unresolved timeout.
  // Cancellation and pending display still use the clean snapshot above.
  const savedFailure=sourceDoc&&!pending.geometry.modified&&!options.layerAdjustment&&(
    result.layers.status==='no-solution'&&result.layers.conflicts?.length||unresolvedDiagramTimeout(result));
  const input=savedFailure?{...pending,layers:{status:result.layers.status,message:result.layers.message,conflicts:result.layers.conflicts}}:pending;
  return startTask({ kind: 'layers', result: input, ...(sourceDoc&&!pending.geometry.modified?{sourceDoc}:{}), ...(options.solutionIndex===undefined&&options.constraints===undefined&&options.layerAdjustment===undefined&&options.layerPreferences===undefined&&options.relativeConstraints===undefined?{}:{options:{...(options.solutionIndex===undefined?{}:{solutionIndex:options.solutionIndex}), ...(options.constraints===undefined?{}:{constraints:options.constraints}), ...(options.layerAdjustment===undefined?{}:{layerAdjustment:options.layerAdjustment}), ...(options.layerPreferences===undefined?{}:{layerPreferences:options.layerPreferences}), ...(options.relativeConstraints===undefined?{}:{relativeConstraints:options.relativeConstraints})}}) }, options, pending);
}
// Keep a retained task (or a detached cancel function) independent of the
// worker, user callbacks and last geometry as soon as a terminal state wins.
interface StopHandle {stop?:()=>void}
function taskHandle(promise:Promise<FlatFoldResult>,handle:StopHandle):FlatFoldTask {
  return {promise,cancel:()=>handle.stop?.()};
}
const errorText=(error:unknown)=>error instanceof Error?error.message:String(error);
type SolverMessage=FlatFoldPublication|RegionParallelMessage
  | {type:'geometry';result:FlatFoldResult}
  | {type:'progress';progress:ModelOverlapProgress}
  | {type:'computation-progress';progress:FlatComputationProgress}
  | {type:'source';graph:FoldGraph};

function checkResult(result:FlatFoldResult){
  if(!Array.isArray(result?.geometry?.vertices)||!Array.isArray(result.geometry.faces)
    ||typeof result.geometry.status!=='string'||typeof result.layers?.status!=='string'
    ||!Array.isArray(result.warnings))throw Error('计算线程结果格式无效。');
}

/** Each task gets its own worker; cancellation terminates a blocking solver, not just a UI flag. */
function startTask(request: FlatWorkerRequest, options: TaskOptions, initial?: FlatFoldResult): FlatFoldTask {
  const started = performance.now();
  let worker:Worker|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  let settled=false,latest=initial,resolve!:(result:FlatFoldResult)=>void;
  const promise=new Promise<FlatFoldResult>(r=>{resolve=r;});
  const handle:StopHandle={};
  const regionPool=new RegionParallelPoolOwner(
    ()=>new Worker(new URL('../workers/regionTournament.worker.ts',import.meta.url),{type:'module'}),
    reason=>notifyParallel({type:'region-pool-failure',reason}),
  );

  function finish(makeResult:()=>FlatFoldResult){
    if(settled)return;
    settled=true;
    handle.stop=undefined;
    if(timer!==undefined)clearTimeout(timer);
    timer=undefined;
    const solver=worker;
    worker=undefined;
    options={};
    let result:FlatFoldResult;
    try{
      // Stop all work before cloning a potentially large cancellation preview.
      try{regionPool.disposeAll();}finally{if(solver)terminateCalculationWorker(solver);}
      result=makeResult();
      result.computationTimeMs=Math.max(0,performance.now()-started);
    }catch(error){
      result=emptyFoldResult('error',`计算任务收尾失败：${errorText(error)}`);
      result.computationTimeMs=Math.max(0,performance.now()-started);
    }
    latest=undefined;
    resolve(result);
  }
  function fail(message:string){
    finish(()=>latest?{...latest,layers:{status:'error',message}}:emptyFoldResult('error',message));
  }
  function notify<T>(observer:((value:T)=>unknown)|undefined,value:T){
    if(settled||!observer)return;
    try{
      const returned=observer.call(options,value);
      if(returned instanceof Promise)returned.catch(callbackFailed);
    }catch(error){callbackFailed(error);}
  }
  function callbackFailed(error:unknown){
    if(!settled)fail(`计算通知失败：${errorText(error)}`);
  }
  function notifyParallel(status:ParallelStatus){
    notify(options.onParallelStatus,status);
  }
  function stop(status:'timeout'|'cancelled'){
    finish(()=>{
      const message=status==='timeout'?'计算超时，尚未确定是否存在层序解。':'计算已取消，尚未确定是否存在层序解。';
      const result=latest?structuredClone(latest):emptyFoldResult(status,message);
      result.layers={status,message};
      return result;
    });
  }
  handle.stop=()=>stop('cancelled');
  function scheduleTimeout(budget:number){
    if(settled)return;
    if(timer!==undefined)clearTimeout(timer);
    timer=undefined;
    if(budget===Infinity)return;
    if(!Number.isFinite(budget)||budget<=0)throw Error('计算时限必须为正数，或设为不限时。');
    const arm=()=>{
      const delay=budget-(performance.now()-started);
      if(delay<=0){stop('timeout');return;}
      const scheduled=setTimeout(()=>{
        if(!settled&&timer===scheduled)arm();
      },Math.min(2_147_483_647,delay));
      timer=scheduled;
    };
    arm();
  }
  function receive(data:SolverMessage){
    switch(data?.type){
      case 'computation-progress':notify(options.onComputationProgress,data.progress);return;
      case 'region-pool-init':regionPool.start(data.pool);return;
      case 'region-pool-dispose':regionPool.dispose(data.id);return;
      case 'region-parallel-status':notifyParallel(data);return;
      case 'progress':return;
      case 'source':
        notify(options.onSource,data.graph);
        if(!settled&&options.timeoutMs!==Infinity&&options.timeoutForFaces){
          scheduleTimeout(options.timeoutForFaces(data.graph.faces_vertices?.length??0));
        }
        return;
      case 'geometry':
        checkResult(data.result);
        latest=data.result;
        notify(options.onProgress,latest);
        return;
      case 'result':{
        const {result,surface}=data;
        checkResult(result);
        if(surface)try{rememberCompletedModelSurface(result,surface);}catch(error){
          finish(()=>({...result,layers:{status:'error',message:`完整纸面结果校验失败：${errorText(error)}`}}));
          return;
        }
        finish(()=>result);
        return;
      }
      default:fail('计算线程回复格式无效。');
    }
  }
  try {
    worker=new Worker(new URL('../workers/flatFold.worker.ts',import.meta.url),{type:'module'});
    worker.onmessage=(event:MessageEvent<SolverMessage>)=>{
      if(settled)return;
      try{receive(event.data);}catch(error){fail(`处理计算线程回复失败：${errorText(error)}`);}
    };
    worker.onerror=event=>fail(`计算线程异常：${event.message||'未知错误'}`);
    worker.onmessageerror=()=>fail('无法读取计算线程结果，计算已停止；请导出工作日志以便检查。');
    // postMessage synchronously snapshots its data; a preceding clone would
    // duplicate the full document on the UI thread without adding isolation.
    worker.postMessage(request);
    if(!settled)scheduleTimeout(options.timeoutMs??Infinity);
  }catch(error){
    fail(`无法启动独立计算线程：${errorText(error)}`);
  }
  return taskHandle(promise,handle);
}
