import type {DiagramProject} from './diagramProject';
import type {DiagramFullAnimationEntry} from './diagramFullAnimation';
import {diagramPlaybackInput} from './diagramAnimationPreparation';

export function startDiagramFullAnimation(project:DiagramProject,sink?:{first:number;last:number},origin=0){
  // An independent replay can still start on the second leg of a saved sink,
  // or on the illustration immediately following it.
  let offset=sink?.first??Math.max(0,origin-2);
  // A spatial start may inherit its contact order from an earlier flat pose.
  while(offset>0){
    const step=project.steps[offset];
    if(!(step.paperStates?.spatial??step.paperStates?.flat??step.pose)?.spatial||project.steps[offset-1].afterId!==step.beforeId)break;
    offset--;
  }
  // One following drawing is needed to check a saved sink endpoint. Avoid
  // eagerly decoding the remainder of a compressed project on the UI thread.
  let sent=Math.min(project.steps.length,sink?sink.last+2:offset+2);
  const input=diagramPlaybackInput(project,offset,sent);
  if(sink)input.activeStepId=project.steps[sink.first].id;
  const worker=new Worker(new URL('../workers/diagramFullAnimation.worker.ts',import.meta.url),{type:'module'});
  let serial=0,closed=false;
  const pending=new Map<number,{resolve:(entry:DiagramFullAnimationEntry)=>void;reject:(error:Error)=>void;progress?:(index:number,message:string)=>void}>();
  const queue:Array<{type:'prepare';id:number;index:number;start:number;position:number}>=[];
  let resume:ReturnType<typeof setTimeout>|undefined;
  const cancel=(error:Error=new DOMException('全程演示已停止。','AbortError'))=>{
    if(closed)return;
    closed=true;worker.terminate();queue.length=0;
    if(resume!==undefined)clearTimeout(resume);
    for(const item of pending.values())item.reject(error);
    pending.clear();
  };
  function sendRequests(){
    resume=undefined;
    const began=performance.now();
    try{
      while(queue.length&&!closed){
        const request=queue[0];
        const end=Math.min(project.steps.length,offset+request.index+2);
        while(sent<end){
          const part=diagramPlaybackInput(project,sent,sent+1);
          worker.postMessage({type:'append',index:sent-offset,step:part.steps[0],after:part.states[1]});
          sent++;
          // Yield between records of a long seek. This schedules the transfer
          // only; neither the number of records nor solver time is limited.
          if(sent<end&&performance.now()-began>=8){
            resume=setTimeout(sendRequests,0);
            pending.get(request.id)?.progress?.(sent,'正在读取步骤纸面…');
            return;
          }
        }
        worker.postMessage(request);queue.shift();
      }
    }catch(reason){
      cancel(Object.assign(new Error(reason instanceof Error?reason.message:'无法读取演示纸面。'),{stepIndex:Math.min(sent,project.steps.length-1)}));
    }
  }
  worker.onerror=()=>cancel(new Error('全程演示计算线程异常，请重试。'));
  worker.onmessageerror=()=>cancel(new Error('无法读取演示计算结果。'));
  worker.onmessage=(event:MessageEvent<{id:number;type:string;entry:DiagramFullAnimationEntry;index:number;message:string}>)=>{
    const m=event.data,item=pending.get(m.id);if(!item||closed)return;
    if(m.type==='progress'){item.progress?.(m.index+offset,m.message);return;}
    pending.delete(m.id);
    if(m.type==='result'){
      if(offset){
        m.entry.index+=offset;
        if(!sink){
          const {clip,index,automaticSinkPhase:phase}=m.entry;
          if(phase!==1)clip.beforeLabel='CP'+index;
          if(phase!==0)clip.afterLabel='CP'+(index+1);
        }
      }
      item.resolve(m.entry);
    }else item.reject(Object.assign(new Error(m.message),{stepIndex:m.index+offset}));
  };
  try{worker.postMessage({type:'init',project:input,...(sink?{sink:{first:sink.first-offset,last:sink.last-offset}}:{})});}catch(error){cancel();throw error;}
  return {cancel,origin,prepare(index:number,start:number,progress?:(index:number,message:string)=>void,position=0){
    return new Promise<DiagramFullAnimationEntry>((resolve,reject)=>{
      if(closed){reject(new Error('演示已停止，请重新准备。'));return;}
      const id=++serial;pending.set(id,{resolve,reject,progress});
      queue.push({type:'prepare',id,index:index-offset,start:start-offset,position});
      if(resume===undefined)sendRequests();
    });
  }};
}
