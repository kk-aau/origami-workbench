import type {Doc} from '../core/types';
import type {DiagramPose} from './diagramProject';
import type {DiagramFoldAnchor} from './diagramFoldLinkTypes';
import type {SeamAxisLink,SeamJoin,SeamModel,SeamPose} from './diagramSeamAssembly';
import type {buildSeamLayers} from './diagramSeamLayers';

export type SeamPreview = {pose:SeamPose; layers:ReturnType<typeof buildSeamLayers>};
type SeamDraftOptions = {links?:SeamAxisLink[];kinds:readonly string[]};
export type SeamWorkerRequest =
  | {kind:'prepare';doc:Doc;before?:Doc;previous?:DiagramPose;fixed?:DiagramFoldAnchor}
  | {kind:'initialize';model:SeamModel;cuts:number[]}
  | {kind:'preview';scene?:{model:SeamModel;cuts:number[]};angles:number[];kinds:readonly string[]}
  | ({kind:'join'|'finish';model:SeamModel;cuts:number[];angles:number[];axes:number[];joins:SeamJoin[]}&SeamDraftOptions);

async function requestSeamWorker<T>(request:SeamWorkerRequest,signal:AbortSignal):Promise<T>{
  signal.throwIfAborted();
  const worker=new Worker(new URL('../workers/diagramSeamAssembly.worker.ts',import.meta.url),{type:'module'});
  let cancel:()=>void=()=>{};
  try{
    return await new Promise<T>((resolve,reject)=>{
      cancel=()=>reject(new DOMException('已取消对边求折角。','AbortError'));
      signal.addEventListener('abort',cancel,{once:true});
      worker.onmessage=({data})=>data.ok?resolve(data.value):reject(new Error(data.message));
      worker.onerror=event=>reject(new Error(event.message||'对边求折角计算线程异常。'));
      worker.onmessageerror=()=>reject(new Error('无法读取对边求折角的计算结果。'));
      worker.postMessage(request);
    });
  }finally{
    signal.removeEventListener('abort',cancel);
    worker.terminate();
  }
}

export function prepareSeamAssemblyTask(doc:Doc,before:Doc|undefined,previous:DiagramPose|undefined,fixed:DiagramFoldAnchor|undefined,signal:AbortSignal){
  return requestSeamWorker<SeamModel>({kind:'prepare',doc,before,previous,fixed},signal);
}

/** Reuse the same material model throughout a drag. The view submits its latest
 * angle vector when a frame finishes, so the worker never queues obsolete poses. */
export function createSeamPreviewSession(model:SeamModel,cuts:number[]){
  let worker:Worker|undefined;
  let closed:Error|undefined;
  let pending:{resolve:(value:SeamPreview)=>void;reject:(reason:Error)=>void}|undefined;
  function stop(reason:Error){
    closed=reason;
    worker?.terminate();
    pending?.reject(reason);
    pending=undefined;
  }
  return {
    async render(angles:number[],kinds:readonly string[]):Promise<SeamPreview>{
      if(closed)throw closed;
      if(pending)throw Error('上一帧对接预览仍在计算。');
      const scene=worker?undefined:{model,cuts};
      if(!worker){
        worker=new Worker(new URL('../workers/diagramSeamAssembly.worker.ts',import.meta.url),{type:'module'});
        worker.onmessage=({data})=>{
          const frame=pending;
          pending=undefined;
          if(data.ok)frame?.resolve(data.value);
          else frame?.reject(new Error(data.message));
        };
        worker.onerror=event=>stop(new Error(event.message||'三维预览线程异常。'));
        worker.onmessageerror=()=>stop(new Error('无法读取三维预览。'));
      }
      const activeWorker=worker;
      return new Promise((resolve,reject)=>{
        pending={resolve,reject};
        try{activeWorker.postMessage({kind:'preview',scene,angles,kinds} satisfies SeamWorkerRequest);}
        catch(reason){stop(reason instanceof Error?reason:new Error(String(reason)));}
      });
    },
    close(){stop(new DOMException('已关闭三维预览。','AbortError'));}
  };
}

export function initializeSeamAssemblyTask(model:SeamModel,cuts:number[],signal:AbortSignal){
  return requestSeamWorker<number[]>({kind:'initialize',model,cuts},signal);
}

export function runSeamAssemblyTask(kind:'join',model:SeamModel,cuts:number[],angles:number[],axes:number[],joins:SeamJoin[],signal:AbortSignal,options:SeamDraftOptions):Promise<number[]>;
export function runSeamAssemblyTask(kind:'finish',model:SeamModel,cuts:number[],angles:number[],axes:number[],joins:SeamJoin[],signal:AbortSignal,options:SeamDraftOptions):Promise<Doc>;
export function runSeamAssemblyTask(kind:'join'|'finish',model:SeamModel,cuts:number[],angles:number[],axes:number[],joins:SeamJoin[],signal:AbortSignal,options:SeamDraftOptions){
  return requestSeamWorker<number[]|Doc>({kind,model,cuts,angles,axes,joins,...options},signal);
}
