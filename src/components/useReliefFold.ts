import {useEffect,useMemo,useRef,useState} from 'react';
import type {ReliefDesign} from '../app/reliefDesign';
import {reliefPlan,type ReliefInput,type ReliefResponse} from '../app/reliefFold';

type Result={input:ReliefInput;response:ReliefResponse};
const automaticBudget=120000;

export function useReliefFold({grid,paperWidth,forceTerrain,strategy}:ReliefDesign,active:boolean){
  // Colours, view changes and uncommitted strokes must not restart the solver.
  const input=useMemo(()=>({grid,paperWidth,forceTerrain,strategy}),[grid,paperWidth,forceTerrain,strategy]);
  const plan=useMemo(()=>{
    try{return {...reliefPlan(input),reason:''};}
    catch(e){return {method:undefined,referenceArea:undefined,terrain:false,nodes:0,cols:0,rows:0,batches:0,reason:e instanceof Error?e.message:'无法规划当前方块。'};}
  },[input]);
  const [result,show]=useState<Result>();
  const [requested,request]=useState<ReliefInput>();
  const [stopped,stop]=useState<ReliefInput>();
  const worker=useRef<Worker|null>(null);
  const response=result?.input===input?result.response:undefined;
  const manual=plan.nodes>automaticBudget&&requested!==input;
  const running=!plan.reason&&!response&&stopped!==input&&!manual&&active;

  useEffect(()=>{
    if(!active||stopped===input){
      worker.current?.terminate();worker.current=null;
      return;
    }
    if(!running)return;
    let job:Worker|undefined,done=false;
    function finish(value:ReliefResponse){
      if(done)return;
      done=true;
      if(job){
        job.onmessage=job.onerror=job.onmessageerror=null;
        if('error' in value||plan.nodes>automaticBudget){job.terminate();worker.current=null;}
      }
      show({input,response:value});
    }
    // Cancel both the timer and an in-flight calculation when a later
    // edit supersedes it. Never let an old CP become eligible for export.
    const timer=window.setTimeout(()=>{
      try{
        job=worker.current??new Worker(new URL('../workers/relief.worker.ts',import.meta.url),{type:'module'});
        worker.current=job;
        job.onmessage=({data}:{data:ReliefResponse})=>finish(data);
        job.onerror=job.onmessageerror=()=>finish({error:'折痕计算线程异常，设计已保留，请重试。'});
        job.postMessage(input);
      }catch(e){finish({error:e instanceof Error?e.message:'无法启动折痕计算。'});}
    },50);
    return ()=>{
      window.clearTimeout(timer);
      if(!done&&job){job.terminate();worker.current=null;}
      done=true;
    };
  },[active,input,running,stopped,plan.nodes]);
  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;},[]);
  return {
    ...plan,running,fold:response&&'fold' in response?response.fold:undefined,
    error:plan.reason||(response&&'error' in response?response.error:undefined),stopped:stopped===input,
    cancel:()=>stop(input),
    compute:()=>{show(undefined);stop(undefined);request(input);},
  };
}
