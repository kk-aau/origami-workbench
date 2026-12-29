import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {digitTarget as parseNumberOrigami} from '../app/numberOrigamiSearch';
import type {NumberOrigamiModel} from '../app/numberOrigamiPaper';
import {openNumberDesign} from '../app/numberOrigamiWorkspace';
import {startNumberOrigami} from '../app/numberOrigamiTask';
import {numberAngleOptions,numberDivisionChoices,recommendNumberSide,usesNumberBisector} from '../app/numberOrigamiDivisions';
import {download,safeName} from '../app/api';
import type {Doc} from '../core/types';
import {numberFamilies} from '../app/numberOrigamiFamilyIndex';

const priority=['family-8888','family-2026','family-9999','family-7497'];
const rank=(id:string)=>priority.includes(id)?priority.indexOf(id):priority.length;
export const families=numberFamilies().sort((a,b)=>rank(a.id)-rank(b.id));
type Family=typeof families[number];
export const familyOf=new WeakMap<NumberOrigamiModel,Family>();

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
  const [normalText,setRaw]=useState(initialText??restored?.text??'2026');
  const [shared,setShared]=useState<{family:Family;text:string}>();
  const family=shared?.family,raw=shared?.text??normalText;
  const [factor,setFactor]=useState(0);
  const [selected,setSelected]=useState<number|undefined>(restored?.divisions);
  const [angle,setAngle]=useState(false);
  const [{model,isRestored},setResult]=useState({model:restored,isRestored:!!restored});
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
  const angleOptions=valid?numberAngleOptions(valid.text).filter(a=>options.includes(a.side)):[];
  const angled=!family&&angle&&angleOptions.some(a=>a.side===selected);
  const selection=angled?'angle-'+selected:selected??'';
  const automatic=choices&&factor
    ?recommendNumberSide(options,choices.depths,choices.optimized,choices.originalDepths,choices.previous)??[24,28,32,25,26,30,...options].find(n=>options.includes(n)):undefined;
  const divisions=family?.side??selected??automatic;
  const invalidSelection=!!choices&&selected!==undefined&&!options.includes(selected);
  const gridError=family||!choices?'':invalidSelection?selected+' 等分不适用于当前数字或倍数，请重新选择等分。'
    :!options.length?'当前范围内没有符合条件的等分，请更换倍数。':'';
  const ready=valid&&!gridError&&model?.text===valid.text&&(divisions===undefined||model.divisions===divisions)?model:null;
  function optionLabel(n:number){
    // A saved design can have different creases even at the same grid and peak.
    if(isRestored&&ready&&selected===n)return n+' · 当前设计 · '+ready.maxDepth+' 层';
    if(valid&&choices&&usesNumberBisector(valid.text,n))return n+' · 角平分线 · '+choices.depths[n]+' 层';
    return n+' · '+(choices?.depths[n]
      ?(choices.optimized.includes(n)?'已优化':'已验证')+' · '+choices.depths[n]+' 层':'需搜索');
  }
  const busy=running||!!action;
  useLayoutEffect(()=>()=>{const current=task.current;task.current=null;current?.cancel();},[]);
  const selectInput=useRef(true);
  useLayoutEffect(()=>{
    if(!selectInput.current)return;
    selectInput.current=false;
    input.current?.focus();input.current?.select();
  },[raw]);
  function clearResult(){
    setResult({model:null,isRestored:false});setView('color');setStatus('');setError('');
  }
  function chooseDivision(value:string){
    if(locked.current||task.current)return;
    const special=value.startsWith('angle-');
    setAngle(special||!!(value==='24'&&valid&&usesNumberBisector(valid.text,24)));
    setSelected(value?Number(special?value.slice(6):value):undefined);
    clearResult();
  }
  function chooseFamily(next?:Family,text=next?.states[0]){
    if(locked.current||task.current)return;
    setShared(next&&text?{family:next,text}:undefined);
    clearResult();
  }
  function edit(next:string){
    if(locked.current||task.current||next===raw)return;
    setRaw(next);
    // Every digit has an exact bisector at 24 divisions. Keep this explicit
    // choice through intermediate input and through primary-only layouts.
    if(selected!==24)setAngle(false);
    clearResult();
  }
  function changeFactor(next:number){
    if(locked.current||task.current)return;
    setFactor(next);
    if(next&&selected!==undefined&&selected%next!==0){setSelected(undefined);setAngle(false);}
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
      },divisions,family?.id,angled);task.current=current;
      const result=await current.promise;
      if(task.current!==current)return;
      if(result.text!==valid.text||result.rows.join('\n')!==valid.rows.join('\n'))throw Error('折后显色与输入不一致，请重新生成。');
      if(divisions!==undefined&&result.divisions!==divisions)throw Error('生成结果不符合指定等分，请重新生成。');
      if(family){
        if(result.maxDepth!==family.peak)throw Error('生成结果与所选组的层厚不符。');
        familyOf.set(result,family);
      }
      setResult({model:result,isRestored:false});setView('color');onGenerated?.(result,example);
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
    const group=result&&familyOf.get(result);
    setShared(group&&result?{family:group,text:result.text}:undefined);
    setRaw(result?.text??'');setSelected(group?undefined:result?.divisions);setAngle(false);setFactor(0);
    setResult({model:result,isRestored:!!result});setView('color');setError('');setStatus(notice);
    selectInput.current=!result;
  }
  return {family,chooseFamily,input,raw,valid,busy,edit,chooseDigits,generate,cancel,running,ready,action,useResult,
    choices,options,selected,selection,chooseDivision,angleOptions,automatic,changeFactor,factor,clearResult,invalidSelection,optionLabel,divisions,
    error,status,parsed,gridError,view,setView,depth,restore,setError,setStatus};
}
