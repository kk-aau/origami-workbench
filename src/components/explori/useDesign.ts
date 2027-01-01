import {useCallback,useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,type ForwardedRef} from 'react';
import {selectProjectFile} from '../../app/selectProjectFile';
import {rememberNativeSave} from '../../app/nativeSaveReceipt';
import {confirmWorkbench} from '../../ui/decisions';
import {layoutTree22,newDesign22,readDesign22} from '../../app/explori/document';
import {assignment22,initial22,name22,output22,sameCandidate22,type File22} from '../../app/explori/design';
import {check22,creaseDoc22,type FlatRequest22} from '../../app/explori/material';
import type {Candidate22,Crease22,Design22,Material22,Query22,Sketch22} from '../../app/explori/protocol';
import type {GenerationHandle,GenerationProps} from '../GenerationWorkspace';
import {useSearch22} from './useSearch';

function history22(design:Design22){
  return {past:[] as Design22[],design,future:[] as Design22[]};
}
interface Proof {cp:Crease22[];width:number;result:Material22}
type Work='verify'|'open'|'send'|'save';

export function useDesign22({active,onSaveGridFile,onStatus,onDesignTransfer}:GenerationProps,ref:ForwardedRef<GenerationHandle>){
  const [history,update]=useState(()=>history22(initial22()));
  const {design,past,future}=history;
  const [baseline,saved]=useState(design);
  const [notice,say]=useState(''),[error,fail]=useState('');
  const [busy,setBusy]=useState<Work>();
  const [progress,setProgress]=useState('');
  const [proof,verified]=useState<Proof>();
  const owner=useRef(crypto.randomUUID()),picker=useRef<HTMLInputElement>(null);
  const task=useRef<AbortController|null>(null);
  const {tree,paperWidth,query}=design;
  const search=useSearch22(tree,query,active);
  const current=design.choice??search.match;
  const selected=useMemo(()=>current&&design.assigned?{...current,cp:design.assigned}:current,[current,design.assigned]);
  const material=proof&&proof.cp===selected?.cp&&proof.width===paperWidth?proof.result:undefined;
  const dirty=baseline!==design&&JSON.stringify(baseline)!==JSON.stringify(design);
  const title=name22(tree);
  const locked=!!busy;
  const clear=()=>{say('');fail('');};
  function commit(next:Design22){
    if(next===design)return;
    clear();verified(undefined);
    update(h=>h.design===design?{past:[...h.past,h.design],design:next,future:[]}:h);
  }
  function redraw(next:Sketch22){
    if(!task.current)commit({...design,tree:next,choice:undefined,assigned:undefined});
  }
  function configure(next:Query22){
    if(!task.current&&JSON.stringify(query)!==JSON.stringify(next)){
      commit({...design,query:next,choice:undefined,assigned:undefined});
    }
  }
  function choose(next:Candidate22){
    if(!task.current&&!sameCandidate22(current,next))commit({...design,choice:next,assigned:undefined});
  }
  function reuse(){
    if(!current||task.current)return;
    try{
      redraw(layoutTree22(current.tree));
      say('已按候选的枝长重新展开树图，可以接着改。');
    }catch(e){fail(String(e));}
  }
  const travel=useCallback((undo:boolean)=>{
    if(task.current)return;
    clear();verified(undefined);
    update(h=>{
      const dest=undo?h.past.at(-1):h.future[0];
      if(!dest)return h;
      return undo?{past:h.past.slice(0,-1),design:dest,future:[h.design,...h.future]}:
        {past:[...h.past,h.design],design:dest,future:h.future.slice(1)};
    });
  },[]);
  useEffect(()=>{
    if(!active)return;
    const key=(e:KeyboardEvent)=>{
      if(e.isComposing||e.altKey||document.querySelector('dialog[open],[aria-modal=true]'))return;
      if(e.key==='Escape'&&busy==='verify'){
        e.preventDefault();e.stopPropagation();task.current?.abort();return;
      }
      if(locked||!(e.ctrlKey||e.metaKey)||(e.target as Element)?.closest?.('input,textarea,select,[contenteditable]'))return;
      const k=e.key.toLowerCase();
      if(k==='z'||k==='y'){e.preventDefault();e.stopPropagation();travel(k==='z'&&!e.shiftKey);}
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  },[active,locked,busy,travel]);
  useLayoutEffect(()=>{if(!active&&busy==='verify')task.current?.abort();},[active,busy]);
  useEffect(()=>()=>{task.current?.abort();task.current=null;},[]);
  async function run(kind:Work,text:string,fn:(signal:AbortSignal)=>Promise<void>){
    if(task.current)return;
    const control=new AbortController();
    task.current=control;setBusy(kind);setProgress(text);clear();
    try{await fn(control.signal);}
    catch(e){
      if(control.signal.aborted){if(task.current===control)say('已停止，保留当前设计。');}
      else fail(e instanceof Error?e.message:String(e));
    }
    finally{if(task.current===control){task.current=null;setProgress('');setBusy(undefined);}}
  }
  async function replace(next:Design22,signal:AbortSignal){
    if(signal.aborted)return;
    if(dirty&&!await confirmWorkbench('继续将替换当前树形和候选。',{title:'放弃未保存的树形设计？',
      accept:'放弃修改并继续',cancel:'返回编辑',danger:true}))return;
    if(signal.aborted)return;
    verified(undefined);clear();owner.current=crypto.randomUUID();
    update(history22(next));saved(next);
  }
  const newDesign=()=>run('open','正在新建…',signal=>replace(newDesign22(),signal));
  const open=(file?:File)=>run('open','正在打开…',async signal=>{
    const input=file??await selectProjectFile(picker.current,'project');
    if(!input||signal.aborted)return;
    const next=readDesign22(await input.text());
    await replace(next,signal);
  });
  const save=(kind:File22)=>run('save','正在准备文件…',async signal=>{
    const file=output22(kind,design,current);
    const receipt=await onSaveGridFile(file,kind==='design');
    if(signal.aborted)return;
    if(receipt.status==='cancelled'){say('已取消保存。');return;}
    if(receipt.status==='browser'){say('已发起下载，请核对文件。');return;}
    if(kind==='design'){rememberNativeSave(receipt,'generate-file',owner.current);saved(design);}
    say('已保存 '+file.name);
  });
  const transfer=(target:'edit'|'sim')=>run('send','正在发送折痕副本…',async signal=>{
    if(!selected||!onDesignTransfer)return;
    const doc=creaseDoc22(selected,paperWidth);
    if(target==='sim'&&doc.segments.some(s=>s.assignment==='U'))throw Error('还有未定铰线，请先补配山谷。');
    if(await onDesignTransfer(doc,target)&&!signal.aborted)say('已发送当前折痕副本，原树图已保留。');
  });
  function verify(mode:FlatRequest22['mode']){
    if(!selected||!current)return;
    const source=mode==='repair'?current:selected;
    return run('verify','检查折后几何…',async signal=>{
      const result=await check22(source,paperWidth,mode,signal,t=>{if(!signal.aborted)setProgress(t);});
      signal.throwIfAborted();
      if(result.layers==='solved'&&result.changed.length){
        const assigned=assignment22(current,result);
        commit({...design,choice:current,assigned});
        verified({cp:assigned,width:paperWidth,result});
        say('已创建山谷副本，'+result.changed.length+' 段线型已调整。原始候选仍可恢复。');
      }else if(source===selected){
        verified({cp:source.cp,width:paperWidth,result});
      }else say(result.message);
    });
  }
  useImperativeHandle(ref,()=>({
    status:()=>({name:title,present:true,dirty,busy:locked}),
    pending:()=>({count:Number(dirty),canSaveOnClose:dirty&&!locked}),
    saveOwner:()=>owner.current,newDesign,open,save:()=>save('design'),
    exportCP:()=>save(selected?.cp.some(([k])=>k===0||k===4)?'fold':'cp'),
  }));
  useLayoutEffect(()=>onStatus(),[active,dirty,design,locked,baseline]);
  return {design,selected,current,notice,error,material,documentId:owner.current,search,locked,dirty,progress,canUndo:!!past.length,
    canRedo:!!future.length,picker,busy,canSend:!!onDesignTransfer,fail,clear,travel,choose,redraw,reuse,configure,
    save,open,newDesign,transfer,verify,stop:()=>{if(busy==='verify')task.current?.abort();},
    setWidth:(paperWidth:number)=>{if(!task.current&&paperWidth!==design.paperWidth)commit({...design,paperWidth});},
    restore:()=>{if(!task.current&&design.assigned)commit({...design,assigned:undefined});}
  };
}

