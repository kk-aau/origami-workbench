import {useLayoutEffect,useRef,useState} from 'react';
import {startPatternJob,type Jobs} from '../../app/pattern/tasks';

/** Input identity is the request token. A cancelled or replaced job can never
 * publish even if a worker response was already queued in the browser. */
export function usePatternJob<K extends keyof Jobs>(kind:K,input:Jobs[K]['input']|undefined){
  type Reply={input:Jobs[K]['input'];value?:Jobs[K]['result'];error?:string;stopped?:boolean};
  const [reply,setReply]=useState<Reply>();
  const stop=useRef<(()=>void)|undefined>(undefined);
  useLayoutEffect(()=>{
    if(!input){setReply(undefined);return;}
    let active=true;
    const job=startPatternJob(kind,input);
    job.promise.then(value=>{if(active)setReply({input,value});},e=>{
      if(active)setReply({input,error:e instanceof Error?e.message:String(e)});
    });
    stop.current=()=>{
      active=false;job.cancel();
      setReply({input,stopped:true,error:'已停止求解，源稿保留。'});
    };
    return()=>{active=false;stop.current=undefined;job.cancel();};
  },[kind,input]);
  const latest=input&&reply?.input===input?reply:undefined;
  return {pending:!!input&&!latest,value:latest?.value,error:latest?.error,stopped:latest?.stopped,stop:()=>stop.current?.()};
}
