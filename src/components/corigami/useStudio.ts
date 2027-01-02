import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {useTrial} from './useTrial';
import {api} from '../../app/api';
import {autoTreeMaker,type TreeMakerLayout,type TreeMakerSettings} from '../../app/corigami/treeMaker';
import {validateOptions} from '../../app/corigami/options';
import {CoEngine,buildInput,type Notify} from '../../app/corigami/client';
import {checkSource} from '../../app/corigami/transfer';
import {runManual} from '../../app/corigami/manual';
import {meshLines} from '../../app/corigami/mesh';
import {createOperation,selectedStick,withPose} from '../../app/corigami/recipe';
import {runVerification,type CoCheck} from '../../app/corigami/verify';
import {hasGesture} from '../../ui/gestures';
import {edgeKey,currentSolution,currentShape,operationKey,preferredStage,sourceKey,stageMesh,sameIndexedMesh,
  type CoDocument,type CoLine,type CoMesh,type CoMove,type CoOperation,type CoOptions,type CoSelection,type CoStage,type CoTree} from '../../app/corigami/protocol';

const message=(err:unknown)=>err instanceof Error?err.message:String(err);
interface Work {source:CoDocument;controller:AbortController;label:string}
interface Verified {source:CoMesh;width:number;result:CoCheck}
interface Confirmation {title:string;text:string;action:()=>void}
interface StoredSelection {mesh?:CoMesh; draft?:string; selection:CoSelection}
export interface StudioHost {
  value:CoDocument;name:string;active:boolean;
  onChange:(next:CoDocument,joinEdit?:boolean)=>CoDocument;onBusy:(busy:boolean)=>void;
}

export function useStudio({value:doc,active,onChange,onBusy,name}:StudioHost,treeMaker=false){
  const engine=useMemo(()=>new CoEngine(),[]);
  const {view,trial,clear,owns,accept:calculate}=useTrial(doc,active,engine);
  const [status,setStatus]=useState(''),[problem,setProblem]=useState('');
  const [checking,setChecking]=useState(false),[verified,setVerified]=useState<Verified>();
  const [pending,setPending]=useState<Confirmation>();
  const [liveSetting,setLive]=useState(true);
  const live=liveSetting&&!treeMaker;
  const scheduled=useRef<string|null>(null);
  const [requested,setStage]=useState<CoStage>(()=>preferredStage(doc));
  const [stored,setStored]=useState<StoredSelection>({selection:{}});
  const nextId=useRef(doc.tree.nextId);
  const latest=useRef(doc),running=useRef<Work|null>(null);
  const host=useRef(onBusy);
  host.current=onBusy;
  latest.current=doc;
  nextId.current=Math.max(nextId.current,doc.tree.nextId);
  const solution=currentSolution(doc),shaped=currentShape(doc),base=solution?.base;
  const stage=requested==='manual'&&!doc.manual||requested==='shaped'&&!shaped?preferredStage(doc):requested;
  const mesh=stageMesh(doc,stage);
  const reference=stage==='manual'?doc.manual?.source==='shaped'?shaped:base:undefined;
  const paper=mesh??reference;
  const imported=solution?.strategy==='import';
  const verificationTarget=stage==='manual'?mesh:base;
  const check=verified&&verificationTarget===verified.source&&doc.paperWidth===verified.width?verified.result:undefined;
  const manual=stage==='manual'?doc.manual:undefined;
  const lines=useMemo(()=>manual?.lines??(paper?meshLines(paper):[]),[paper,manual]);
  const tree=useMemo(()=>nextId.current===doc.tree.nextId?doc.tree:{...doc.tree,nextId:nextId.current},[doc.tree]);
  const draft=useMemo(()=>manual&&!mesh?JSON.stringify(manual.lines):undefined,[manual,mesh]);
  const selection=useMemo<CoSelection>(()=>{
    const s=stored.selection;
    const node=s.node===undefined?undefined:doc.tree.nodes.find(n=>n.id===s.node)?.id;
    const stick=selectedStick(doc.tree,s,stored.mesh);
    if(stored.mesh!==mesh||stored.draft!==draft)return node!==undefined?{node}:stick?{stick}:{};
    return {...s,node,stick};
  },[doc.tree,stored,mesh,draft]);
  function select(next:CoSelection){
    setStored({mesh,draft,selection:next});
  }
  const stop=useCallback(()=>{
    scheduled.current=null;
    clear();
    const job=running.current;
    if(!job)return;
    running.current=null;job.controller.abort();host.current(false);
    setStatus('');setChecking(false);
  },[clear]);
  useLayoutEffect(()=>{
    if(!active){stop();engine.close();setPending(undefined);}
    return ()=>{stop();engine.close();};
  },[active,engine,stop]);
  const previous=useRef(doc);
  useLayoutEffect(()=>{
    const before=previous.current;
    previous.current=doc;
    if(before===doc)return;
    if(running.current&&running.current.source!==doc)stop();
    setProblem('');setPending(undefined);
    if(doc.manual!==before.manual||doc.solution?.shaped!==before.solution?.shaped||doc.solution?.base!==before.solution?.base){
      setStage(preferredStage(doc));
    }
  },[doc,stop]);
  useEffect(()=>{
    if(!active||(!status&&!view))return;
    const escape=(ev:KeyboardEvent)=>{
      if(ev.key==='Escape'&&!document.querySelector('dialog[open]')){ev.preventDefault();stop();}
    };
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[active,status,stop,view]);

  function commit(next:CoDocument,joinEdit=false){
    if(latest.current!==doc||!active)return false;
    try{return onChange(next,joinEdit);}
    catch(error){setProblem(message(error));return false;}
  }
  async function execute<T>(label:string,work:(signal:AbortSignal,notify:Notify)=>Promise<T>,accept:(data:T)=>void){
    if(!active||latest.current!==doc||running.current)return;
    const job:Work={source:doc,controller:new AbortController(),label};
    running.current=job;host.current(true);setStatus(label);setProblem('');
    const valid=()=>running.current===job&&latest.current===job.source&&!job.controller.signal.aborted;
    function finish(){if(running.current===job){running.current=null;setStatus('');setChecking(false);host.current(false);}}
    try{
      const data=await work(job.controller.signal,text=>{if(valid())setStatus(text);});
      if(!valid())return;
      finish();accept(data);
    }catch(e){
      if(valid())setProblem(message(e));
    }finally{finish();}
  }
  function generateTreeMaker(settings:TreeMakerSettings,accept:(layout:TreeMakerLayout)=>void){
    if(!treeMaker||imported||view||pending)return;
    scheduled.current=null;
    void execute('TreeMaker 检查骨架',(signal,notify)=>
      autoTreeMaker(tree,name,doc.paperWidth,(input,stop)=>api('design/compute',input,stop),signal,notify,settings),accept);
  }
  function replaceManual(action:()=>void){
    if(!doc.manual){action();return;}
    clear();
    setPending({title:'替换手改稿？',text:'骨架或整形变化后，手改折痕将与新图不再匹配。继续会移除这份手改稿，可用撤销找回。',action});
  }
  function replaceSource(action:()=>void){
    if(!solution?.moves?.length){replaceManual(action);return;}
    clear();
    setPending({title:'按新骨架重新布局？',text:'当前的纸瓣分界调整'+(doc.manual?'和手改稿':'')+'只适用于原布局。继续会重新布局，原图仍可撤销找回。',action});
  }
  // A committed drag is one edit, including the computed CP and posture.
  // Ordinary field edits still commit immediately and coalesce in the
  // background so deleting/retyping a branch cannot stall the editor.
  function solveSource(next:CoDocument,s?:CoSelection){
    scheduled.current=null;
    const reuse=!!currentSolution(next);
    void execute(reuse?'更新整形':'更新方格布局',async(signal,progress)=>{
      const input=buildInput(next,next.operations,reuse);
      const result=await calculate(input,signal,progress);
      if(reuse&&base){
        if(!sameIndexedMesh(result.base,base))throw Error('重算基形已变化，请先重新生成基形。');
        result.base=base;
      }
      return result;
    },output=>{
      if(!commit({...next,solution:output,manual:undefined}))return;
      setStage(output.shaped?'shaped':'base');
      if(s)setStored({selection:s});
    });
  }
  function previewTree(value:CoTree|null){
    const local=!solution?'骨架预览 · 生成基形后可联动试算':!live?'骨架预览 · 联动重算已关闭':
      doc.manual||solution.moves?.length?'骨架预览 · 松手后确认重新布局':'';
    trial('tree',value?{...doc,tree:value}:null,{local});
  }
  function previewSeam(move:CoMove|null){
    trial('seam',move?doc:null,{layout:move?[...(solution?.moves??[]),move]:undefined});
  }
  function previewRecipe(ops:CoOperation[]|null){
    trial('recipe',ops?{...doc,operations:ops}:null,{sameBase:true});
  }
  function previewBend(value:{target:string;angle:number;at:number}|null){
    trial('bend',value?{...doc,operations:[...doc.operations,
      {...createOperation('bend',value.target,doc.operations),angle:value.angle,at:value.at}]}:null,{sameBase:true,local:value?.angle===0?'试算预览 · 横向拖动设置角度':''});
  }
  function changeTree(tree:CoTree,s?:CoSelection){
    const t={...tree,nextId:Math.max(nextId.current,tree.nextId)};
    const key=sourceKey(t,doc.strategy,doc.options);
    const affects=sourceKey(doc.tree,doc.strategy,doc.options)!==key;
    const fromDrag=owns('tree');
    const change=()=>{
      const next={...doc,tree:t,...(affects?{manual:undefined}:{})};
      if(affects&&fromDrag&&live&&solution&&!imported){
        solveSource(next,s);return;
      }
      clear();
      if(!commit(next))return;
      if(s)setStored({mesh:affects?undefined:mesh,selection:s});
      if(affects&&live&&doc.solution&&!imported)scheduled.current=key;
    };
    if(affects)replaceSource(change);else change();
  }
  function optionUpdate(options:CoOptions){
    validateOptions(options);
    const next={...doc,options:Object.keys(options).length?options:undefined};
    const sameBase=sourceKey(doc.tree,doc.strategy,doc.options)===sourceKey(next.tree,next.strategy,next.options);
    const sameShape=operationKey(next.operations,next.options)===operationKey(doc.operations,doc.options);
    const local=!solution?'选项预览 · 生成基形时应用':sameBase&&sameShape?'选项预览 · 对应的整形步骤尚未启用':
      !sameBase&&!live?'选项预览 · 联动重算已关闭':'';
    return {next,sameBase,sameShape,local};
  }
  function previewOptions(options:CoOptions|null){
    if(!options){clear('options');return;}
    const {next,sameBase,local}=optionUpdate(options);
    trial('options',next,{sameBase,local});
  }
  function changeOptions(options:CoOptions){
    if(imported)return;
    const {next,sameBase,sameShape,local}=optionUpdate(options);
    const change=()=>{
      if(local){clear();commit({...next,...(!sameBase?{manual:undefined}:{})});return;}
      solveSource(next);
    };
    if(!sameBase)replaceSource(change);
    else if(!sameShape)replaceManual(change);
    else change();
  }
  function changeOperations(operations:CoOperation[],regenerate=false,layout?:CoMove[],linked=false){
    scheduled.current=null;
    const enabled=operations.filter(o=>o.enabled);
    const key=operationKey(operations,doc.options);
    if(imported)return;
    replaceManual(()=>{
      if(!regenerate&&!layout&&solution&&(!enabled.length||key===solution.operationKey)){
        clear();
        const next=enabled.length?solution:{...solution,operationKey:key,shaped:undefined,
          warnings:solution.warnings.filter(text=>!/^((部分)?整形|第\s*\d+\s*步|自动姿态)/.test(text))};
        if(commit({...doc,solution:next,operations,manual:undefined}))setStage(enabled.length?'shaped':'base');
        return;
      }
      void execute(layout?'核验纸瓣布局':regenerate?'生成基形':'更新整形',async(signal,progress)=>{
        const input=buildInput(doc,operations,!regenerate||!!solution?.moves?.length);
        if(layout)input.moves=layout;
        return calculate(input,signal,progress);
      },output=>{
        // Keep an already-checked baseline only if its complete indexed
        // geometry, assignments and semantic regions are unchanged.
        if(!regenerate&&base){
          if(sameIndexedMesh(output.base,base))output.base=base;
          else if(!layout){
            setProblem('重算基形与当前展开图不一致，未将操作套在别的纸面上。先另存工程，再点「生成基形」更新。');
            return;
          }
        }
        if(commit({...doc,operations,solution:output,manual:undefined},linked)){
          setStage(output.shaped?'shaped':'base');
          if(linked)return;
          const stick=selectedStick(doc.tree,selection,mesh);
          setStored({selection:stick?{stick}:{}});
        }
      });
    });
  }
  // Only a new author gesture can enqueue a linked solve. Restoring an
  // undo frame, re-opening a file or switching tabs must never start one.
  const liveRun=useRef(()=>{});
  liveRun.current=()=>changeOperations(doc.operations,true,undefined,true);
  useEffect(()=>{
    const key=scheduled.current;
    if(!key)return;
    const degree=new Map<number,number>();
    const ids=new Set<string>();
    for(const edge of doc.tree.edges){
      ids.add(edgeKey(edge));
      for(const i of [edge.n1,edge.n2])degree.set(i,(degree.get(i)??0)+1);
    }
    if(!active||!live||solution||!doc.solution||doc.manual||key!==sourceKey(doc.tree,doc.strategy,doc.options)||
      [...degree.values()].filter(n=>n===1).length<3||
      doc.operations.some(o=>o.enabled&&o.target&&!ids.has(o.target))){
      scheduled.current=null;return;
    }
    let timer=window.setTimeout(run,520);
    function run(){
      if(scheduled.current!==key||latest.current!==doc||running.current)return;
      if(hasGesture(document)||document.querySelector('dialog[open]')||
        document.activeElement?.matches('input:not([type=range]):not([type=checkbox]),textarea,[contenteditable=true]')){
        timer=window.setTimeout(run,240);return;
      }
      liveRun.current();
    }
    return()=>window.clearTimeout(timer);
  },[doc,active,live,solution]);
  function moveSeam(move:CoMove){
    if(!solution?.seams?.some(s=>s.axis===move.axis&&s.position===move.position&&s.first===move.first&&
      s.second===move.second&&Number.isInteger(move.delta)&&move.delta!==0&&
      move.position+move.delta>=s.min&&move.position+move.delta<=s.max)){
      clear();setProblem('当前分界或移动范围已改变，请重新选择纸瓣。');return;
    }
    changeOperations(doc.operations,false,[...(solution.moves??[]),move]);
  }
  function generate(preserve=true){
    const available=new Set(doc.tree.edges.map(edgeKey));
    const ops=doc.operations.map(o=>preserve?o:{...o,enabled:false});
    if(ops.some(o=>o.enabled&&o.target&&!available.has(o.target))){
      setPending({title:'部分骨枝已变化',text:'原整形步骤引用的分支已删除或分割。可以先生成基形，并保留所有整形步骤为停用状态，重新指定目标后再启用。',action:()=>generate(false)});
      return;
    }
    changeOperations(ops,true);
  }
  function bend(target:string,angle:number,at:number){
    changeOperations([...doc.operations,{...createOperation('bend',target,doc.operations),angle,at}]);
  }
  function edit(lines:CoLine[],picked?:CoSelection){
    const source=manual?.source??(stage==='shaped'?'shaped':'base');
    const original=source==='shaped'?shaped:base;
    if(!original)return;
    const run=()=>void execute('按新折角重建纸面',async signal=>{
      try{
        const rebuilt=await runManual(original,lines,signal);
        return {source,lines:meshLines(rebuilt),mesh:rebuilt};
      }catch(e){signal.throwIfAborted();return {source,lines,issue:message(e)};}
    },data=>{
      const published=commit({...doc,manual:data});
      if(!published)return;
      setStage('manual');
      const l=picked?.edge==null?undefined:lines[picked.edge];
      const eq=(a:number[],b:number[])=>a.every((v,i)=>Math.abs(v-b[i])<1e-9);
      const edge=l?data.lines.findIndex(q=>(eq(q.a,l.a)&&eq(q.b,l.b))||(eq(q.a,l.b)&&eq(q.b,l.a))):-1;
      setStored({mesh:published.manual?.mesh,draft:data.mesh?undefined:JSON.stringify(data.lines),selection:edge>=0?{edge}:{}});
    });
    if(doc.manual&&!manual)replaceManual(run);else run();
  }
  function verify(){
    const source=stage==='manual'?mesh:checkSource(doc);
    if(!source||!verificationTarget){setProblem('当前没有可独立验证的折痕图。');return;}
    setChecking(true);
    void execute('工坊验证平折',async (signal,progress)=>runVerification(source,doc.paperWidth,signal,progress),
      result=>setVerified({source:verificationTarget,width:doc.paperWidth,result}));
  }
  return {tree,solution,mesh,paper,stage,lines,selection,select,setStage,shaped,imported,problem,setProblem,status,
    view,previewTree,previewSeam,previewRecipe,previewBend,previewOptions,changeOptions,
    pending,checking,stop,changeTree,changeOperations,bend,edit,generate,generateTreeMaker,check,verify,moveSeam,live,setLive,
    queued:live&&scheduled.current===sourceKey(doc.tree,doc.strategy,doc.options),
    resetLayout:()=>changeOperations(doc.operations,false,[]),
    closeConfirm:()=>setPending(undefined),confirm:()=>{const next=pending?.action;setPending(undefined);next?.();},
    pose:()=>changeOperations(withPose(doc.operations)),
    setWidth:(paperWidth:number)=>commit({...doc,paperWidth}),
    setStrategy:(strategy:CoDocument['strategy'])=>{if(strategy!==doc.strategy)replaceSource(()=>{
      if(commit({...doc,strategy,manual:undefined})&&liveSetting&&doc.solution)scheduled.current=sourceKey(doc.tree,strategy,doc.options);
    });},
    discard:()=>{if(doc.manual&&commit({...doc,manual:undefined}))setStage(doc.manual.source);},
  };
}

