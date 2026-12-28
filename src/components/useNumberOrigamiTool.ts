import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {digitTarget as parseNumberOrigami} from '../app/numberOrigamiSearch';
import type {NumberOrigamiModel} from '../app/numberOrigamiPaper';
import {openNumberDesign} from '../app/numberOrigamiWorkspace';
import {startNumberOrigami} from '../app/numberOrigamiTask';
import {numberDivisionChoices,recommendNumberSide} from '../app/numberOrigamiDivisions';
import {download,safeName} from '../app/api';
import type {Doc} from '../core/types';

export type View='color'|'seams'|'depth';
export interface NumberToolProps {
  initialText?:string;
  initialDesign?:Doc;
  newTab?:boolean;
  onGenerated?:(model:NumberOrigamiModel,example:boolean)=>void;
  onAdopt:(model:NumberOrigamiModel)=>Promise<boolean>;
  onSave:(model:NumberOrigamiModel)=>Promise<string>;
  onSaveDesign?:(model:NumberOrigamiModel)=>Promise<string>;
}
const message=(cause:unknown)=>cause instanceof Error?cause.message:String(cause);

/** One controller for both the quick dialog and the full workspace. */
export function useNumberOrigamiTool({onSave,onSaveDesign,onAdopt,newTab=false,initialText,initialDesign,onGenerated}:NumberToolProps){
  const [restored]=useState(()=>{
    if(!initialDesign?.metadata?.numberOrigami)return null;
    try{return openNumberDesign(initialDesign);}catch{return null;}
  });
  const [raw,setRaw]=useState(initialText??restored?.text??'2026');
  const [factor,setFactor]=useState(0);
  const [selected,setSelected]=useState<number|undefined>(restored?.divisions);
  const [model,setModel]=useState<NumberOrigamiModel|null>(restored);
  const [view,setView]=useState<View>('color');
  const depth=view==='depth';
  const [running,setRunning]=useState(false);
  const [action,setAction]=useState<'save'|'design'|'adopt'|'sheet'|null>(null);
  const [status,setStatus]=useState(restored?'已核对并恢复当前设计的折痕和层序。':''),[error,setError]=useState('');
  const task=useRef<ReturnType<typeof startNumberOrigami>|null>(null);
  const input=useRef<HTMLInputElement>(null),locked=useRef(false);
  const parsed=useMemo(()=>{
    try{return {value:parseNumberOrigami(raw)};}
    catch(cause){return {error:message(cause)};}
  },[raw]);
  const valid=parsed.value;
  const choices=useMemo(()=>valid?numberDivisionChoices(valid.text):undefined,[valid]);
  const options=choices?.options.filter(n=>!factor||n%factor===0)??[];
  const automatic=choices&&factor
    ?recommendNumberSide(options,choices.depths)??[24,28,32,25,26,30,...options].find(n=>options.includes(n)):undefined;
  const divisions=selected??automatic;
  const invalidSelection=!!choices&&selected!==undefined&&!options.includes(selected);
  const gridError=!choices?'':invalidSelection?selected+' 等分不适用于当前数字或倍数，请重新选择等分。'
    :!options.length?'当前范围内没有符合条件的等分，请更换倍数。':'';
  const optionLabel=(n:number)=>n+' · '+(choices?.depths[n]?'已验证 · '+choices.depths[n]+' 层':'需搜索');
  const ready=valid&&!gridError&&model?.text===valid.text&&(divisions===undefined||model.divisions===divisions)?model:null;
  const busy=running||!!action;
  useLayoutEffect(()=>()=>{const current=task.current;task.current=null;current?.cancel();},[]);
  const selectInput=useRef(true);
  useLayoutEffect(()=>{
    if(!selectInput.current)return;
    selectInput.current=false;
    input.current?.focus();input.current?.select();
  },[raw]);
  function clearResult(){
    setModel(null);setView('color');setStatus('');setError('');
  }
  function edit(next:string){
    if(locked.current||task.current||next===raw)return;
    setRaw(next);clearResult();
  }
  function changeFactor(next:number){
    if(locked.current||task.current)return;
    setFactor(next);
    if(next&&selected!==undefined&&selected%next!==0)setSelected(undefined);
    clearResult();
  }
  function chooseDigits(next:string){
    if(next===raw){input.current?.focus();input.current?.select();return;}
    selectInput.current=true;
    edit(next);
  }
  function cancel(){
    const current=task.current;task.current=null;current?.cancel();
    setRunning(false);setStatus('已停止生成。');
  }
  async function generate(example=false){
    if(!valid||gridError||locked.current||task.current)return;
    setStatus('正在生成折痕并核对折后显色…');setError('');setRunning(true);
    let current:ReturnType<typeof startNumberOrigami>|null=null;
    try{
      current=startNumberOrigami(raw,progress=>{
        if(task.current===current)setStatus(progress);
      },divisions);task.current=current;
      const result=await current.promise;
      if(task.current!==current)return;
      if(result.text!==valid.text||result.rows.join('\n')!==valid.rows.join('\n'))throw Error('折后显色与输入不一致，请重新生成。');
      if(divisions!==undefined&&result.divisions!==divisions)throw Error('生成结果不符合指定等分，请重新生成。');
      setModel(result);setView('color');onGenerated?.(result,example);
      setStatus('折后显色与目标一致。');
    }catch(cause){
      if(task.current===current){setError(message(cause));setStatus('');}
    }finally{
      if(task.current===current){task.current=null;setRunning(false);}
    }
  }
  async function useResult(kind:NonNullable<typeof action>){
    if(!ready||task.current||locked.current)return;
    locked.current=true;setAction(kind);setError('');setStatus('');
    try{
      if(kind==='save')setStatus(await onSave(ready));
      else if(kind==='sheet'){
        const {numberOrigamiSheet}=await import('../app/numberOrigamiSheet');
        const name=safeName(ready.doc.name)+'-'+ready.divisions+'等分-打线图.svg';
        const result=await download(numberOrigamiSheet(ready),name,'image/svg+xml');
        setStatus(result.status==='saved'?'已保存带纸面标注的打线图。':result.status==='browser'?'已发起打线图下载。':'已取消保存。');
      }
      else if(kind==='design'){
        if(onSaveDesign)setStatus(await onSaveDesign(ready));
      }else if(!await onAdopt(ready))setStatus(newTab?'未打开新标签，生成结果仍保留。':'未替换当前工程，生成结果仍保留。');
      else setStatus('已送到折痕编辑。');
    }catch(cause){setError(message(cause));}
    finally{locked.current=false;setAction(null);}
  }
  function restore(result:NumberOrigamiModel|null,notice=''){
    if(task.current||locked.current)return;
    setRaw(result?.text??'');setSelected(result?.divisions);setFactor(0);
    setModel(result);setView('color');setError('');setStatus(notice);
    selectInput.current=!result;
  }
  return {input,raw,valid,busy,edit,chooseDigits,generate,cancel,running,ready,action,useResult,
    choices,options,selected,setSelected,automatic,changeFactor,factor,clearResult,invalidSelection,optionLabel,divisions,
    error,status,parsed,gridError,view,setView,depth,restore,setError,setStatus};
}
