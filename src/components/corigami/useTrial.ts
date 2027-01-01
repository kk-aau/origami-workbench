import {useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {buildInput,type CoEngine,type Notify} from '../../app/corigami/client';
import {PreviewQueue} from '../../app/corigami/preview';
import {currentSolution,sameIndexedMesh,type CoDocument,type CoInput,type CoMesh,type CoOperation,type CoTree} from '../../app/corigami/protocol';

type Owner='tree'|'recipe'|'bend'|'seam'|'options';
interface Trial {
  owner:Owner; source:CoDocument;
  tree?:CoTree; mesh?:CoMesh; bend?:CoOperation;
  phase:'working'|'ready'|'error'|'local';
  message:string;
}
interface Sequence {owner:Owner;source:CoDocument;serial:number;displayed:number;final:boolean}
const issue=(e:unknown)=>e instanceof Error?e.message:String(e);
const details=(mesh:CoMesh)=>mesh.grid+' 格 · '+mesh.faces.length+' 面 · '+mesh.edges.length+' 边';

/** Keep the gesture, editor selection and history on the last committed
 * document. Only the renderers see the temporary numerical solution. */
export function useTrial(doc:CoDocument,active:boolean,engine:CoEngine){
  const queue=useMemo(()=>new PreviewQueue(engine),[engine]);
  const [view,setView]=useState<Trial>();
  const seq=useRef<Sequence|null>(null);
  const clear=useCallback((owner?:Owner)=>{
    if(owner&&(seq.current?.owner!==owner||seq.current.final))return;
    seq.current=null;
    queue.clear();
    setView(undefined);
  },[queue]);
  useLayoutEffect(()=>{
    if(!active||seq.current&&seq.current.source!==doc)clear();
  },[doc,active,clear]);
  useLayoutEffect(()=>()=>{seq.current=null;queue.clear();},[queue]);

  function trial(owner:Owner,source:CoDocument|null,options:{local?:string;layout?:CoInput['moves'];sameBase?:boolean}={}){
    if(!source){clear(owner);return;}
    if(!active||seq.current?.final)return;
    if(seq.current&&(seq.current.owner!==owner||seq.current.source!==doc))clear();
    const run:Sequence=seq.current??={owner,source:doc,serial:0,displayed:0,final:false};
    const id=++run.serial;
    const tree=owner==='tree'?source.tree:undefined;
    const state={owner,source:doc,tree,bend:owner==='bend'?source.operations.at(-1):undefined};
    if(options.local){
      queue.clear();
      setView({...state,phase:'local',message:options.local});
      return;
    }
    // Reuse only a previously displayed result from this gesture. Intermediate
    // samples are explicitly labelled while the last requested value is pending.
    setView(prev=>({...state,mesh:prev?.owner===owner?prev.mesh:undefined,
      phase:'working',message:prev?.owner===owner&&prev.mesh?'试算中 · 显示上次试算':'试算中 · 显示原图'}));
    const fail=(error:unknown)=>{
      if(seq.current!==run||run.final||id!==run.serial)return;
      run.displayed=id;
      setView({...state,phase:'error',message:'试算未通过 · '+issue(error)});
    };
    try{
      const req=buildInput(source,source.operations,owner!=='tree');
      if(options.layout)req.moves=options.layout;
      const base=options.sameBase?currentSolution(doc)?.base:undefined;
      void queue.preview(req).then(result=>{
        if(seq.current!==run||run.final||id<=run.displayed)return;
        if(base&&!sameIndexedMesh(result.base,base))throw Error('原图与本次基形不一致，请重新生成。');
        run.displayed=id;
        const mesh=result.shaped??result.base;
        setView(prev=>({...state,tree:prev?.tree??tree,bend:prev?.bend??state.bend,mesh,
          phase:id===run.serial?'ready':'working',
          message:(id===run.serial?'试算预览 · ':'试算中 · 上次结果 ')+details(mesh)}));
      }).catch(fail);
    }catch(e){fail(e);}
  }

  async function accept(input:CoInput,signal:AbortSignal,notify:Notify){
    if(seq.current)seq.current.final=true;
    try{return await queue.accept(input,signal,notify);}
    finally{
      if(seq.current?.final){seq.current=null;setView(undefined);}
    }
  }

  return {trial,accept,clear,view:view?.source===doc&&active?view:undefined,
    owns:(owner:Owner)=>seq.current?.owner===owner&&seq.current.source===doc};
}
