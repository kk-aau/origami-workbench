import {useEffect,useMemo,useRef,useState} from 'react';
import type {Doc} from '../core/types';
import {buildSnapPoints} from './snapPoints';
import {creaseVertices} from './creaseVertices';
import {CREASE_TOPOLOGY_WORKER_THRESHOLD,startCreaseTopology,type CreaseTopology,type CreaseTopologyResult,type CreaseTopologyTask} from './creaseTopologyTask';

const EMPTY:CreaseTopology={points:[],vertices:[]};
/** Identity includes the original readOnly flag, never the temporary edit lock.
 * Old geometry is unusable immediately, before effect cleanup gets a turn. */
export function useCreaseTopology(doc:Doc,readOnly:boolean,includeVertices=true,detachedLine=false){
 const asynchronous=doc.segments.length>=CREASE_TOPOLOGY_WORKER_THRESHOLD&&(!readOnly||includeVertices);
 const key=useMemo(()=>({segments:doc.segments,paper:{...doc.paper},readOnly,includeVertices}),[doc.segments,doc.paper.width,doc.paper.height,readOnly,includeVertices]);
 const synchronous=useMemo(()=>asynchronous?EMPTY:{points:readOnly?[]:buildSnapPoints(doc),vertices:includeVertices?creaseVertices(doc.segments):[]},[key,asynchronous]);
 const [attempt,retry]=useState(0),[state,setState]=useState<{key:typeof key;attempt:number;result:CreaseTopologyResult}|null>(null);
 const [stage,setStage]=useState('正在准备交点计算');
 const active=useRef<{cancel():void}|null>(null);
 const current=state?.key===key&&state.attempt===attempt?state.result:null;
 const localDrawing=!!(detachedLine&&!readOnly&&asynchronous&&!current&&state?.result.status==='ready'&&
  !state.key.readOnly&&state.key.paper.width===key.paper.width&&state.key.paper.height===key.paper.height);
 useEffect(()=>{
  if(!asynchronous||current)return;
  let live=true,task:CreaseTopologyTask|undefined,timer:ReturnType<typeof setTimeout>|undefined;
  const finish=(result:CreaseTopologyResult)=>{if(live)setState({key,attempt,result});};
  const start=()=>{
   task=startCreaseTopology(key,key.readOnly,message=>{if(live)setStage(message);},undefined,key.includeVertices);
   void task.promise.then(finish);
  };
  const job={cancel(){clearTimeout(timer);if(task)task.cancel();else finish({status:'cancelled',message:'交点准备已取消；重试完成后可继续编辑。'});}};
  active.current=job;
  // Repeated edits replace scheduled work. The line tool resolves the current
  // pointer neighbourhood until the final document's complete index arrives.
  if(localDrawing)timer=setTimeout(start,220);else start();
  return()=>{live=false;job.cancel();if(active.current===job)active.current=null;};
 },[key,attempt,asynchronous,current,localDrawing]);
 const ready=!asynchronous||current?.status==='ready';
 return {asynchronous,ready,localDrawing,busy:asynchronous&&!current,
  value:!asynchronous?synchronous:current?.status==='ready'?current.value:EMPTY,
  message:current&&current.status!=='ready'?current.message:stage,
  cancel:()=>active.current?.cancel(),retry:()=>retry(value=>value+1)};
}
