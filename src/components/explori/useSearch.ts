import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Search22,type QueryAnswer22} from '../../app/explori/search';
import type {Query22,Sketch22} from '../../app/explori/protocol';
import {branches22} from '../../app/explori/sketch';

interface Session {tree:Sketch22;query:Query22;tick:number}
interface Batch {session:Session;message:string;busy:boolean;answer?:QueryAnswer22;error?:string}

export function useSearch22(tree:Sketch22,query:Query22,active:boolean) {
  const engine=useMemo(()=>new Search22(),[]);
  const [tick,retry]=useState(0);
  const session=useMemo(()=>({tree,query,tick}),[tree,query,tick]);
  const [batch,show]=useState<Batch>();
  const [capacity,capacityChanged]=useState<QueryAnswer22['groups']>();
  const [live,changeLive]=useState(true);
  const forced=useRef(false);
  const cancelled=useRef<Session|null>(null);
  const completed=useRef<Session|null>(null);
  const latest=useRef(session);
  latest.current=session;
  const ready=tree.edges.length>=3&&query.groups.length>0;
  const run=()=>{forced.current=true;retry(n=>n+1);};
  const stop=useCallback(()=>{
    cancelled.current=latest.current;forced.current=false;
    engine.stop();
    show({session:latest.current,busy:false,message:'已停止检索，保留树图。'});
  },[engine]);
  useLayoutEffect(()=>()=>{
    if(active)engine.stop();
  },[engine,active]);
  useLayoutEffect(()=>{
    if(!active){
      forced.current=false;
      show(old=>old?.busy?{session:old.session,busy:false,message:'已停止检索，保留树图。'}:old);
    }
  },[active]);
  useEffect(()=>{
    // Going back to the launcher disposes the Worker, not the accepted
    // result. Re-querying here could remove the implicit first selection
    // in the middle of a save or after a cancelled file replacement.
    if(!active||!ready||completed.current===session||cancelled.current===session||(!live&&!forced.current))return;
    const immediate=forced.current;
    forced.current=false;
    let running=false,disposed=false;
    const valid=()=>!disposed&&latest.current===session&&cancelled.current!==session;
    const timer=window.setTimeout(()=>{
      if(!valid())return;
      running=true;
      const progress=(message:string)=>{if(valid())show({session,busy:true,message});};
      progress('检索相近的 22.5° 基形');
      void (async()=>{
        try{
          const answer=await engine.search(branches22(tree),query,progress);
          if(!valid())return;
          completed.current=session;
          capacityChanged(answer.groups);
          show({session,busy:false,message:'',answer});
        }catch(e){
          if(valid())show({session,busy:false,message:'',error:e instanceof Error?e.message:String(e)});
        }finally{running=false;}
      })();
    },immediate?0:120);
    return ()=>{disposed=true;window.clearTimeout(timer);if(running)engine.stop();};
  },[active,engine,live,session,ready,tree,query]);

  const output=batch?.session===session?batch:undefined;
  const answer=output?.answer;
  const match=answer?.items[0]?.candidate;
  const message=!tree.edges.length?'选中中心点，点击空白处开始接枝。':
    tree.edges.length<3?'画出至少三条树枝，再查找相近的基形。':
    !query.groups.length?'请至少选择一组布局。':
    output?.message||(!answer&&!output?.error?(live?'等待检索…':'已关闭自动检索，点击「检索」更新。'):'');
  const setLive=(on:boolean)=>{
    if(!on&&output?.busy)stop();
    changeLive(on);
    if(on)run();
  };
  return {answer,match,capacity,ready,live,setLive,run,stop,message,error:output?.error,busy:!!output?.busy};
}

