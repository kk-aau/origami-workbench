import type {Point} from '../core/types';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {ReliefDesign} from '../app/reliefDesign';
import {reliefPlan,type ReliefInput,type ReliefFold} from '../app/reliefFold';
import type {ReliefLetterDesign} from '../app/reliefLetterDesign';
import type {ReliefLetterFold,ReliefLetterInput} from '../app/reliefLetter';

type Response<T>={fold:T}|{error:string;point?:Point;heightRange?:[number,number]};
const automaticBudget=120000;

export function useReliefFold(design:ReliefDesign|undefined,active:boolean){
  const {grid,paperWidth,forceTerrain,strategy}=design??{};
  // Colours, view changes and uncommitted strokes must not restart the solver.
  const input=useMemo<ReliefInput|undefined>(()=>grid&&paperWidth!==undefined&&forceTerrain!==undefined
    ?{grid,paperWidth,forceTerrain,strategy}:undefined,[grid,paperWidth,forceTerrain,strategy]);
  const plan=useMemo(()=>{
    const empty={method:undefined,referenceArea:undefined,terrain:false,nodes:0,cols:0,rows:0,batches:0,reason:''};
    if(!input)return empty;
    try{return {...reliefPlan(input),reason:''};}
    catch(e){return {...empty,reason:e instanceof Error?e.message:'无法规划当前方块。'};}
  },[input]);
  const job=useFoldWorker<ReliefInput,ReliefFold>(input,active&&!plan.reason,plan.nodes);
  return {...plan,...job,error:plan.reason||job.error};
}
export function useReliefLetter(design:ReliefLetterDesign|undefined,active:boolean,documentId:string){
  // A reopened file owns a new run even if the previous run was stopped
  // and happened to use exactly the same construction and paper size.
  const {kind,text,rise,paperWidth,heightRatio}=design??{};
  const shape=design?.kind==='drawing'?design.shape:undefined;
  const size=design?.kind==='drawing'?design.size:undefined;
  const input=useMemo<ReliefLetterInput|undefined>(()=>{
    if(!text||!rise||paperWidth===undefined)return;
    if(kind==='drawing'&&shape&&size)return {kind,text,rise,paperWidth,heightRatio,shape,size};
    if(kind==='letter')return {kind,text,rise,paperWidth,heightRatio};
  },[documentId,kind,text,rise,paperWidth,heightRatio,shape,size]);
  return useFoldWorker<ReliefLetterInput,ReliefLetterFold>(input,active,0);
}

function useFoldWorker<I extends object,T>(input:I|undefined,active:boolean,nodes:number){
  const [result,show]=useState<{input:I;response:Response<T>}>();
  const [requested,request]=useState<I>();
  const [stopped,stop]=useState<I>();
  const worker=useRef<Worker|null>(null);
  const response=result&&result.input===input?result.response:undefined;
  const manual=nodes>automaticBudget&&requested!==input;
  const running=!!input&&!response&&stopped!==input&&!manual&&active;

  useEffect(()=>{
    if(!input||!active||stopped===input){
      worker.current?.terminate();worker.current=null;
      return;
    }
    if(!running)return;
    const current=input;
    let job:Worker|undefined,done=false;
    function finish(value:Response<T>){
      if(done)return;
      done=true;
      if(job){
        job.onmessage=job.onerror=job.onmessageerror=null;
        if('error' in value||nodes>automaticBudget){job.terminate();worker.current=null;}
      }
      show({input:current,response:value});
    }
    // Cancel both the timer and an in-flight calculation when a later
    // edit supersedes it. Never let an old CP become eligible for export.
    const timer=window.setTimeout(()=>{
      try{
        job=worker.current??new Worker(new URL('../workers/relief.worker.ts',import.meta.url),{type:'module'});
        worker.current=job;
        job.onmessage=({data}:{data:Response<T>})=>finish(data);
        job.onerror=job.onmessageerror=()=>finish({error:'折痕计算线程异常，设计已保留，请重试。'});
        job.postMessage(current);
      }catch(e){finish({error:e instanceof Error?e.message:'无法启动折痕计算。'});}
    },50);
    return ()=>{
      window.clearTimeout(timer);
      if(!done&&job){job.terminate();worker.current=null;}
      done=true;
    };
  },[active,input,running,stopped,nodes]);
  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;},[]);
  return {
    running,fold:response&&'fold' in response?response.fold:undefined,
    error:response&&'error' in response?response.error:undefined,stopped:!!input&&stopped===input,
    issue:response&&'error' in response?{point:response.point,message:response.error,heightRange:response.heightRange}:undefined,
    cancel:()=>stop(input),
    compute:()=>{show(undefined);stop(undefined);request(input);},
  };
}
