import type {FlatFoldResult} from '../core/types';
import type {FlatSide} from './flatPresentation';

import {hasCompleteModelSurface} from './modelRenderMode';
import {exactSurfaceIssue,exactSurfacePairIssue} from './modelExactSurfaceData';
import {captureFlatSurfaceBinding,flatSurfaceBindingMatches} from './flatExactProof';
import {acquireSharedSurface} from '../core/modelSurfaceCache';
import type {ModelOverlapOptions,ModelOverlapProgress,ModelOverlapRequest,ModelOverlapReply,ModelOverlapTask} from '../core/modelSurfaceProtocol';
export type {ModelSurface,ModelOverlapOptions,ModelOverlapProgress,ModelOverlapRequest,ModelOverlapReply,ModelOverlapTask} from '../core/modelSurfaceProtocol';

// Queued callbacks may still arrive after terminate. Retain no model in them.
const ignoreLateReply=()=>{};

/** A dedicated worker can be terminated even inside synchronous geometry loops. */
export function startModelOverlapAnalysis(result:FlatFoldResult,timeoutMs=Infinity,side?:FlatSide,options:ModelOverlapOptions={}):ModelOverlapTask{
 let worker:Worker|undefined,timer:ReturnType<typeof setTimeout>|undefined,settled=false;
 let resolve!:(reply:ModelOverlapReply)=>void;
 const promise=new Promise<ModelOverlapReply>(r=>resolve=r);
 const task:ModelOverlapTask={promise,cancel:()=>finish({status:'cancelled',message:'已取消重叠预览。'})};
 const finish=(reply:ModelOverlapReply)=>{
   if(settled)return;
   settled=true;
   task.cancel=ignoreLateReply;
   if(timer!==undefined){clearTimeout(timer);timer=undefined;}
   const owner=worker;
   worker=undefined;
   try{
     if(owner){
       owner.onmessage=owner.onmessageerror=owner.onerror=ignoreLateReply;
       owner.terminate();
     }
   }finally{resolve(reply);}
 };
 try{
  if(timeoutMs!==Infinity&&(!Number.isFinite(timeoutMs)||timeoutMs<=0))throw new Error('重叠预览计算时限必须为正数，或设为不限时。');
  if(side!==undefined&&side!=='front'&&side!=='back')throw new Error('重叠区域观察方向无效。');
  const binding=captureFlatSurfaceBinding(result),bothSides=Boolean(options.bothSides),shadows=options.shadows!==false;
  worker=new Worker(new URL('../workers/modelOverlap.worker.ts',import.meta.url),{type:'module'});
  worker.onmessage=(event:MessageEvent<ModelOverlapReply|{type:'progress';progress:ModelOverlapProgress}>)=>{
   if(settled)return;
   try{
    const reply=event.data;
    if(!reply||typeof reply!=='object')throw Error('重叠预览回复格式无效。');
    if('type' in reply){
      const p=reply.progress;
      if(reply.type==='progress'&&p&&['coverage','layers','boundaries'].includes(p.stage)
        &&Number.isInteger(p.pass)&&p.pass>0&&Number.isFinite(p.epsilon)&&p.epsilon>=0&&!('status' in reply))return;
      throw Error('未识别的重叠预览进度。');
    }
    if(reply.status!=='complete'){
      if(!['cancelled','timeout','error'].includes(reply.status)||typeof reply.message!=='string')
        throw Error('重叠预览回复状态无效。');
      finish(reply);return;
    }
    if(!reply.exact&&(!Array.isArray(reply.analysis?.cells)||!Number.isInteger(reply.analysis.maxDepth)
      ||!Number.isInteger(reply.analysis.omittedThinRegions)||!Number.isFinite(reply.analysis.epsilon)))
      throw Error('缺少有效的重叠区域分析结果。');
    if((side!==undefined||reply.exact)&&!flatSurfaceBindingMatches(result,binding)){finish({status:'error',message:'当前模型或选中层序在计算期间已改变，未复用旧纸面。'});return;}
    if(reply.exact){
     const issue=exactSurfaceIssue(reply,result)||reply.exact.side!==(side??'front')&&'精确纸面回复不是请求的观察方向'
      ||bothSides&&(!reply.opposite?.exact?'精确纸面缺少另一面':exactSurfacePairIssue(reply,reply.opposite,result,side??'front'))
      ||shadows&&(!reply.exact.shadows||bothSides&&!reply.opposite?.exact?.shadows)&&'精确纸面阴影回复不完整';
     if(issue){finish({status:'error',message:String(issue)});return;}
    }
    if(side!==undefined&&(!hasCompleteModelSurface(reply)||reply.exact&&exactSurfaceIssue(reply,result))){finish({status:'error',message:'重叠区域显示结果不完整：缺少局部层序或可见边线。'});return;}
    if(bothSides&&(!hasCompleteModelSurface(reply.opposite)||reply.exact&&(!reply.opposite?.exact||exactSurfaceIssue(reply.opposite,result))||!reply.exact&&reply.opposite&&'regions' in reply.opposite&&reply.opposite.regions.length!==reply.analysis.cells.length)){finish({status:'error',message:'重叠区域显示结果不完整：缺少另一面的局部层序或可见边线。'});return;}
    finish(reply);
   }catch(error){
    finish({status:'error',message:'重叠预览回复无效：'+(error instanceof Error?error.message:String(error))});
   }
  };
  worker.onerror=event=>finish({status:'error',message:`重叠预览线程异常：${event.message||'未知错误'}`});
  worker.onmessageerror=()=>finish({status:'error',message:'无法读取重叠预览计算结果。'});
  // postMessage takes the synchronous snapshot; do not copy the whole model twice.
  worker.postMessage({result,...(side===undefined?{}:{side}),...options} satisfies ModelOverlapRequest);
  if(!settled&&timeoutMs!==Infinity)timer=setTimeout(()=>finish({status:'timeout',message:'重叠预览计算超时；未修改模型或层序。'}),Math.max(10,Math.min(2_147_483_647,timeoutMs)));
 }catch(e){finish({status:'error',message:`无法启动重叠预览：${e instanceof Error?e.message:String(e)}`});}
 return task;
}

export {rememberCompletedModelSurface,copyCompletedModelSurface} from '../core/modelSurfaceCache';
export function acquireModelSurface(result:FlatFoldResult,side:FlatSide,shadows=false):ModelOverlapTask{
 return acquireSharedSurface(result,side,shadows,
   ()=>startModelOverlapAnalysis(result,Infinity,'front',{bothSides:true,shadows}));
}

/** Draft scheduler: latest input only; cancellation also suppresses queued callbacks.
 * Separate from model/history updates. Dispose with cancel when the overlay unmounts.
 */
export function createModelOverlapPreview(publish:(reply:ModelOverlapReply,ticket:number)=>void,delayMs=80,start:typeof startModelOverlapAnalysis=startModelOverlapAnalysis){
 if(!Number.isFinite(delayMs)||delayMs<0)throw new Error('重叠预览等待时间无效。');
 let serial=0,timer:ReturnType<typeof setTimeout>|undefined,active:ModelOverlapTask|undefined,pending:FlatFoldResult|undefined;
 const cancel=()=>{serial++;pending=undefined;if(timer!==undefined){clearTimeout(timer);timer=undefined;}active?.cancel();active=undefined;};
 return {cancel,submit(result:FlatFoldResult){
  // Replace the waiting draft without moving its deadline. Continuous pointer
  // events therefore cannot postpone all work indefinitely.
  serial++;active?.cancel();active=undefined;pending=structuredClone(result);
  const ticket=serial;if(timer!==undefined)return ticket;
  timer=setTimeout(()=>{
   timer=undefined;const identity=serial,source=pending!;pending=undefined;
   try{
    const task=start(source);active=task;
    task.promise.then(reply=>{if(identity!==serial)return;active=undefined;publish(reply,identity);},e=>{if(identity!==serial)return;active=undefined;publish({status:'error',message:`重叠预览失败：${e instanceof Error?e.message:String(e)}`},identity);});
   }catch(e){if(identity===serial)publish({status:'error',message:`重叠预览失败：${e instanceof Error?e.message:String(e)}`},identity);}
  },delayMs);
  return ticket;
 }};
}
