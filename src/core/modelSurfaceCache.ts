import type {FlatFoldResult} from './types';
import type {ModelOverlapTask,ModelOverlapReply,FlatSide,ExactSurfaceData} from './modelSurfaceProtocol';
import {exactSurfacePairIssue} from './modelExactSurfaceData';
import {captureFlatSurfaceBinding,flatSurfaceBindingMatches,flatSurfaceBindingValuesMatch,type FlatSurfaceBinding} from './flatExactProof';

type Complete = Extract<ModelOverlapReply,{status:'complete'}>;
type Listener = (reply:ModelOverlapReply)=>void;
interface Running {binding:FlatSurfaceBinding;task:ModelOverlapTask;listeners:Set<Listener>}
interface Ready {binding:FlatSurfaceBinding;reply:Complete}
type Entries = Map<boolean,Running|Ready>;

// Weak identity distinguishes independent snapshots. A history clone can share
// an already certified answer, but never a running worker or its cancellation.
const sharedSurfaces=new WeakMap<FlatFoldResult,Entries>();
const noop=()=>{};
const cancelled=():ModelOverlapReply=>({status:'cancelled',message:'已取消重叠预览。'});
const failure=(cause:unknown):ModelOverlapReply=>({status:'error',message:'纸面分析失败：'+(cause instanceof Error?cause.message:String(cause))});

function forSide(reply:ModelOverlapReply,side:FlatSide):ModelOverlapReply {
  if(side!=='back'||reply.status!=='complete')return reply;
  if(!reply.opposite)return {status:'error',message:'显示结果缺少背面纸面。'};
  return reply.exact?{status:'complete',...(reply.opposite as ExactSurfaceData)}
    :{status:'complete',analysis:reply.analysis,...reply.opposite};
}

function deliver(job:Running,reply:ModelOverlapReply) {
  for(const notify of job.listeners)notify(reply);
  job.listeners.clear();
}
function stop(job:Running,reply:ModelOverlapReply) {
  // A late reply cannot repopulate the cache once its entry has been removed.
  try {job.task.cancel();} finally {deliver(job,reply);}
}
function publish(result:FlatFoldResult,entries:Entries,shadows:boolean,ready:Ready) {
  // A shadowed result can also serve the unshadowed view. Keep the reverse
  // direction separate so a shadow request never receives incomplete data.
  for(const key of shadows?[false,true]:[false]){
    const old=entries.get(key);
    entries.delete(key);
    if(old&&'task' in old)stop(old,flatSurfaceBindingMatches(result,old.binding)?ready.reply:cancelled());
  }
  entries.set(shadows,ready);
}

/** Certified solver output has already crossed the worker boundary. Reuse the
 * public contours without copying the private topology into project files. */
export function rememberCompletedModelSurface(result:FlatFoldResult,reply:ModelOverlapReply):void {
  if(result.layers.status!=='solved'||reply.status!=='complete'||!reply.exact||!reply.opposite?.exact||exactSurfacePairIssue(reply,reply.opposite,result))throw Error('完整纸面缓存与计算结果不一致。');
  if(reply.exact.side==='back')reply={status:'complete',...reply.opposite,opposite:{exact:reply.exact,exactAnalysis:reply.exactAnalysis}};
  const shadows=Boolean(reply.exact.shadows&&reply.opposite!.exact.shadows);
  const entries=sharedSurfaces.get(result)??new Map();
  sharedSurfaces.set(result,entries);
  publish(result,entries,shadows,{reply,binding:captureFlatSurfaceBinding(result)});
}

export function copyCompletedModelSurface(source:FlatFoldResult,target:FlatFoldResult):void {
  if(source===target)return;
  const entries=sharedSurfaces.get(source);
  if(!entries)return;
  for(const [shadows,entry]of entries){
    if(!('reply' in entry)||!flatSurfaceBindingMatches(source,entry.binding)||!flatSurfaceBindingValuesMatch(target,entry.binding))continue;
    const reply=entry.reply;
    if(reply.exact&&(!reply.opposite?.exact||exactSurfacePairIssue(reply,reply.opposite,target,'front')))continue;
    const binding={...entry.binding,layers:target.layers,orders:target.layers.faceOrders,faceOrder:target.layers.faceOrder};
    const copied=sharedSurfaces.get(target)??new Map();
    sharedSurfaces.set(target,copied);
    publish(target,copied,shadows,{binding,reply});
  }
}

// Only one promise observer per worker. Individual subscriptions are removable
// even while another window keeps an unlimited manual solve alive.
function watch(result:FlatFoldResult,entries:Entries,key:boolean,job:Running) {
  const finish=(reply:ModelOverlapReply)=>{
    if(entries.get(key)!==job)return;
    if(reply.status==='complete'&&!flatSurfaceBindingMatches(result,job.binding))
      reply={status:'error',message:'当前模型或选中层序在计算期间已改变，未复用旧纸面。'};
    if(reply.status==='complete')entries.set(key,{reply,binding:job.binding});
    else entries.delete(key);
    deliver(job,reply);
  };
  void job.task.promise.then(finish,error=>finish(failure(error)));
}

function subscribe(side:FlatSide,job:Running,entries:Entries,key:boolean):ModelOverlapTask {
  let resolve!:Listener;
  const promise=new Promise<ModelOverlapReply>(done=>resolve=done);
  const notify:Listener=reply=>{
    subscription.cancel=noop;
    resolve(forSide(reply,side));
  };
  const subscription:ModelOverlapTask={promise,cancel(){
    if(!job.listeners.delete(notify))return;
    notify(cancelled());
    if(job.listeners.size===0&&entries.get(key)===job){
      entries.delete(key);
      job.task.cancel();
    }
  }};
  job.listeners.add(notify);
  return subscription;
}

function reuse(reply:Complete,side:FlatSide):ModelOverlapTask {
  // Preserve the ability to cancel a just-acquired cached value in this turn.
  let resolve!:Listener;
  const promise=new Promise<ModelOverlapReply>(done=>resolve=done);
  const subscription:ModelOverlapTask={promise,cancel(){resolve(cancelled());}};
  queueMicrotask(()=>{subscription.cancel=noop;resolve(forSide(reply,side));});
  return subscription;
}

export function acquireSharedSurface(result:FlatFoldResult,side:FlatSide,shadows:boolean,start:()=>ModelOverlapTask):ModelOverlapTask{
  if(side!=='front'&&side!=='back')return {promise:Promise.resolve({status:'error',message:'重叠区域观察方向无效。'}),cancel:noop};
  const entries:Entries=sharedSurfaces.get(result)??new Map();
  sharedSurfaces.set(result,entries);
  for(const [key,entry]of entries)if(!flatSurfaceBindingMatches(result,entry.binding)){
    entries.delete(key);
    if('task' in entry)stop(entry,cancelled());
  }
  const key=shadows||(!entries.has(false)&&entries.has(true));
  let entry=entries.get(key);
  if(!entry){
    try {
      const binding=entries.values().next().value?.binding??captureFlatSurfaceBinding(result);
      entry={binding,task:start(),listeners:new Set()};
      entries.set(key,entry);
      watch(result,entries,key,entry);
    } catch(error) {
      entries.delete(key);
      return {promise:Promise.resolve(failure(error)),cancel:noop};
    }
  }
  return 'reply' in entry?reuse(entry.reply,side):subscribe(side,entry,entries,key);
}
