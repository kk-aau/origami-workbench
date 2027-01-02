import {useEffectEvent,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {digitTarget as parseNumberOrigami} from '../app/numberOrigamiSearch';
import type {NumberOrigamiModel} from '../app/numberOrigamiPaper';
import {openNumberDesign} from '../app/numberOrigamiWorkspace';
import {startNumberOrigami} from '../app/numberOrigamiTask';
import {numberAngleOptions,numberDivisionMenu,numberSheetSide as originalSide,usesNumberBisector} from '../app/numberOrigamiDivisions';
import {allNumberPointsIntegral} from '../app/numberOrigamiMarking';
import localCounts from '../app/numberOrigamiLocalCounts.json';
import {numberPositionSuffix,numberVariantOf,numberVariantsFor,type NumberVariantId} from '../app/numberOrigamiVariants';
import {download,safeName} from '../app/api';
import type {Doc} from '../core/types';
import {numberFamilies} from '../app/numberOrigamiFamilyIndex';

const priority=['family-8888','family-2026','family-9999','family-7497'];
const rank=(id:string)=>priority.includes(id)?priority.indexOf(id):priority.length;
export const families=numberFamilies().sort((a,b)=>rank(a.id)-rank(b.id));
type Family=typeof families[number];
export const familyOf=new WeakMap<NumberOrigamiModel,Family>();
// The request ID for a locally halved grid is twice the paper division.
// Filters, rulers and dimensions always use the design's original unit.
export const markingSide=(model:NumberOrigamiModel)=>model.markingDivisions??model.divisions;
export const isLocalSide=(id:number)=>originalSide(id)!==id;

export type View='color'|'back'|'seams'|'depth';
export interface NumberToolProps {
  initialText?:string;
  initialDesign?:Doc;
  active?:boolean;
  newTab?:boolean;
  onGenerated?:(model:NumberOrigamiModel,example:boolean)=>void;
  onAdopt:(model:NumberOrigamiModel)=>Promise<boolean>;
  onSave:(model:NumberOrigamiModel)=>Promise<string>;
  onSaveDesign?:(model:NumberOrigamiModel)=>Promise<string>;
}
const message=(cause:unknown)=>cause instanceof Error?cause.message:String(cause);
type PendingGeneration={delay:number;example:boolean};

function parseInput(raw:string){
  try{return {value:parseNumberOrigami(raw)};}
  catch(cause){
    const text=raw.trim();
    if(/^[0-9０-９]{0,3}$/.test(text))return {hint:text?'再输入 '+(4-text.length)+' 位数字即可生成。':'输入四位数字后自动生成。'};
    return {error:message(cause)};
  }
}

/** One controller for both the quick dialog and the full workspace. */
export function useNumberOrigamiTool({onSave,onSaveDesign,onAdopt,newTab=false,initialText,initialDesign,onGenerated,active=true}:NumberToolProps){
  const [restored]=useState(()=>{
    if(!initialDesign?.metadata?.numberOrigami)return null;
    try{return openNumberDesign(initialDesign);}catch{return null;}
  });
  const [normalText,setRaw]=useState(restored?.text??initialText??'2026');
  const [shared,setShared]=useState<{family:Family;text:string}>();
  const family=shared?.family,raw=shared?.text??normalText;
  const [requestedFactor,setFactor]=useState(0);
  const [integralFilter,setIntegralFilter]=useState(restored?.markingDivisions!==undefined);
  const integerOnly=!family&&integralFilter;
  const [selected,setSelected]=useState<number|undefined>(restored?markingSide(restored):undefined);
  const [angle,setAngle]=useState(false);
  const [variantId,setVariantId]=useState<NumberVariantId|undefined>(()=>numberVariantOf(restored)?.id);
  const [{model,isRestored},setResult]=useState({model:restored,isRestored:!!restored});
  const [view,setView]=useState<View>('color');
  const depth=view==='depth';
  const [running,setRunning]=useState(false);
  const [queued,setQueued]=useState<PendingGeneration|null>(restored?null:{delay:0,example:true});
  const [composing,setComposing]=useState(false);
  const [retry,setRetry]=useState(false);
  const [action,setAction]=useState<'save'|'design'|'adopt'|'sheet'|null>(null);
  const [status,setStatus]=useState(restored?'已核对并恢复当前设计的折痕和层序。':''),[error,setError]=useState('');
  const task=useRef<ReturnType<typeof startNumberOrigami>|null>(null);
  const input=useRef<HTMLInputElement>(null),locked=useRef(false);
  const parsed=useMemo(()=>parseInput(raw),[raw]);
  const valid=parsed.value;
  const menu=useMemo(()=>valid?numberDivisionMenu(valid.text,integerOnly,requestedFactor):undefined,[valid,integerOnly,requestedFactor]);
  const {choices,options=[],factors=[],factor=0,automatic,localSuggestion}=menu??{};
  const angleOptions=valid&&!integerOnly?numberAngleOptions(valid.text).filter(a=>options.includes(a.side)):[];
  const variants=valid&&!family?numberVariantsFor(valid.text).map(v=>({
    id:v.id,side:v.side,key:integerOnly?2*v.side:v.side,centers:v.centers,slants:v.slants,peak:v.peak,
  })).filter(v=>options.includes(v.key)):[];
  // Only the unpinned interactive recommendation uses the new backing.
  // An integral request must never add half-grid marks without a choice.
  const automaticVariant=integerOnly?undefined:variants.find(v=>v.id==='2027-back');
  const variant=selected===undefined?automaticVariant:variants.find(v=>v.id===variantId);
  const angled=!family&&angle&&angleOptions.some(a=>a.side===selected);
  const selection=!valid?'':variant&&variant.key===selected?variant.id:angled?'angle-'+selected:selected??'';
  const divisions=family?.side??selected??automaticVariant?.key??automatic;
  const invalidSelection=!!choices&&selected!==undefined&&!options.includes(selected);
  // Keep the original side explicit. Choosing a half-grid alternative on
  // the same sheet is a separate user action, even when it is the only one.
  const sameSide=!isRestored&&integerOnly&&invalidSelection&&selected!==undefined
    ?options.find(id=>originalSide(id)===originalSide(selected)):undefined;
  const dimension=selected!==undefined?originalSide(selected):undefined;
  const gridError=family||!choices||isRestored?'':integerOnly&&!choices.verified.length?'该数字暂无整格点方案，可取消「仅整格点」。'
    :integerOnly&&!options.length?'当前倍数下暂无整格点方案，请更换倍数或取消「仅整格点」。'
    :sameSide!==undefined?dimension+' 等分目前仅有'+(isLocalSide(sameSide)?'局部对半':'原网格整格点')+'方案，请确认选择。'
    :localSuggestion&&(selected===undefined||invalidSelection)?'当前倍数下没有原网格整格点方案。可手动选局部对半，或更换倍数。'
    :integerOnly&&invalidSelection?dimension+' 等分在当前筛选下没有整格点方案，请改选等分或取消筛选。'
    :invalidSelection?dimension+' 等分不适用于当前数字或倍数，请重新选择等分。'
    :!options.length?'当前范围内没有符合条件的等分，请更换倍数。':'';
  // Opening an already verified document is independent of today's menu.
  // A missing generation option must not suppress the original CP or save.
  const ready=valid&&(isRestored||!gridError)&&model?.text===valid.text&&(divisions===undefined||markingSide(model)===divisions)?model:null;
  const request=ready?markingSide(ready):!gridError?divisions??choices?.recommended:undefined;
  const planned=ready?.divisions??(request?originalSide(request):undefined);
  const local=!!request&&request!==planned;
  function optionLabel(n:number,automaticLabel=false){
    // A saved design can have different creases even at the same grid and peak.
    const prefix=isLocalSide(n)?'原 '+originalSide(n)+' 格 · 局部对半':n;
    if(!automaticLabel&&isRestored&&ready&&!variant&&selected===n)return prefix+' · 当前设计 · '+ready.maxDepth+' 层';
    if(integerOnly&&isLocalSide(n)){
      // This small index is for the unopened menu only. A saved design can
      // use different cells and must always describe its actual geometry.
      const side=originalSide(n);
      const count=valid&&localCounts[Number(valid.text)]?.find(([k])=>k===side)?.[1];
      return (count?side+' 等分 · '+count+' 格对半':prefix)+' · '+choices?.depths[n]+' 层';
    }
    if(integerOnly&&choices?.depths[n])return n+' · 整格点 · '+choices.depths[n]+' 层';
    if(valid&&choices&&usesNumberBisector(valid.text,n))return n+' · 角平分线 · '+choices.depths[n]+' 层';
    return n+' 等分 · '+choices?.depths[n]+' 层';
  }
  // An intent is consumed once. Restoring a document, changing the view,
  // cancelling and receiving a progress update never create another one.
  // An initial file open runs before the sample. Keep any open failure
  // visible when the panel becomes active again.
  const waiting=!!(active&&queued&&valid&&!composing&&!gridError&&!error&&!ready&&!action&&!running);
  const busy=running||!!action||(waiting&&!queued?.example);
  const startQueued=useEffectEvent((example:boolean)=>{void generate(example);});
  useLayoutEffect(()=>{
    if(!waiting||!queued)return;
    const timer=window.setTimeout(()=>startQueued(queued.example),queued.delay);
    return ()=>window.clearTimeout(timer);
  },[waiting,queued]);
  useLayoutEffect(()=>()=>{const current=task.current;task.current=null;current?.cancel();},[]);
  const selectInput=useRef(true);
  useLayoutEffect(()=>{
    if(!selectInput.current)return;
    selectInput.current=false;
    input.current?.focus();input.current?.select();
  },[raw]);
  function discardRequest(){
    const current=task.current;
    task.current=null;
    current?.cancel();
    setRunning(false);setQueued(null);
  }
  function clearResult(){
    discardRequest();setRetry(false);
    setResult({model:null,isRestored:false});setView('color');setStatus('');setError('');
  }
  function regenerate(delay=0){
    clearResult();
    setQueued({delay,example:false});
  }
  function chooseDivision(value:string){
    if(locked.current||family||!valid)return;
    const special=value.startsWith('angle-');
    const next=variants.find(v=>v.id===value);
    const side=next?.key??(value?Number(special?value.slice(6):value):undefined);
    if(side!==undefined&&!options.includes(side))return;
    if(special&&!angleOptions.some(a=>a.side===side))return;
    setVariantId(next?.id);
    setAngle(special||!!(!integerOnly&&value==='24'&&valid&&usesNumberBisector(valid.text,24)));
    setSelected(side);
    regenerate();
  }
  function changeIntegerOnly(next:boolean){
    if(family||locked.current||next===integerOnly)return;
    setIntegralFilter(next);
    setAngle(false);
    const target=valid&&numberDivisionMenu(valid.text,next,factor);
    setFactor(target?.factor??0);
    // If this exact side only exists with local marks, wait for explicit
    // consent instead of applying a denser grid behind the user's back.
    const side=selected===undefined?undefined:originalSide(selected);
    if(side!==undefined&&target?.options.some(n=>originalSide(n)===side)){
      setSelected(side);
      if(next&&target.options.includes(side))setVariantId(undefined);
    }
    else{setSelected(undefined);setVariantId(undefined);}
    regenerate();
  }
  function chooseFamily(next?:Family,text=next?.states[0]){
    if(locked.current)return;
    if(next&&!family&&invalidSelection){setSelected(undefined);setAngle(false);setVariantId(undefined);}
    setShared(next&&text?{family:next,text}:undefined);
    regenerate();
  }
  function edit(next:string,delay=160){
    if(locked.current||family||next===raw)return;
    setRaw(next);
    const target=parseInput(next).value;
    if(target){
      const nextMenu=numberDivisionMenu(target.text,integerOnly,requestedFactor);
      setFactor(nextMenu.factor);
      if(selected!==undefined&&!nextMenu.options.includes(selected))setSelected(undefined);
    }
    if(variantId){setVariantId(undefined);setSelected(undefined);}
    // Every digit has an exact bisector at 24 divisions. Keep this explicit
    // choice through intermediate input and through primary-only layouts.
    if(selected!==24)setAngle(false);
    regenerate(delay);
  }
  function changeFactor(next:number){
    if(locked.current||family||next===factor||(next&&!factors.some(n=>n===next)))return;
    setFactor(next);
    if(selected!==undefined&&(invalidSelection||(next&&originalSide(selected)%next!==0))){
      setSelected(undefined);setAngle(false);setVariantId(undefined);
    }
    regenerate();
  }
  function chooseDigits(next:string){
    if(next===raw){
      input.current?.focus();input.current?.select();
      if(!ready&&!busy&&!waiting&&!gridError)regenerate();
      return;
    }
    selectInput.current=true;
    edit(next,0);
  }
  function cancel(){
    discardRequest();setRetry(true);setStatus('已停止生成。');
  }
  async function generate(example=false){
    if(!valid||gridError||ready||composing||locked.current||task.current||!active)return;
    setQueued(null);setRetry(false);
    setStatus('正在生成折痕并核对折后显色…');setError('');setRunning(true);
    let current:ReturnType<typeof startNumberOrigami>|null=null;
    try{
      current=startNumberOrigami(raw,progress=>{
        if(task.current===current)setStatus(progress);
      },divisions,family?.id,angled,integerOnly,variant?.id);task.current=current;
      const result=await current.promise;
      if(task.current!==current)return;
      if(result.text!==valid.text||result.rows.join('\n')!==valid.rows.join('\n'))throw Error('折后显色与输入不一致，请重新生成。');
      if(divisions!==undefined&&(markingSide(result)!==divisions||result.divisions!==originalSide(divisions)))
        throw Error('生成结果不符合指定等分，请重新生成。');
      if(integerOnly&&(result.markingDivisions===undefined||!allNumberPointsIntegral(result)))
        throw Error('折痕图未通过整格点核对，请改选等分。');
      if(variant&&numberVariantOf(result)?.id!==variant.id)
        throw Error('生成结果与所选折法不符。');
      if(family){
        if(result.maxDepth!==family.peak)throw Error('生成结果与所选组的层厚不符。');
        familyOf.set(result,family);
      }
      setResult({model:result,isRestored:false});setView('color');onGenerated?.(result,example);
      setStatus('折后显色与目标一致。');
    }catch(cause){
      if(task.current===current){setError(message(cause));setStatus('');setRetry(true);}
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
        const name=safeName(ready.doc.name)+'-'+ready.divisions+'等分'+numberPositionSuffix(ready)+'-打线图.svg';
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
    if(locked.current)return;
    discardRequest();setRetry(false);setComposing(false);
    const group=result&&familyOf.get(result);
    setIntegralFilter(result?.markingDivisions!==undefined);
    setVariantId(group?undefined:numberVariantOf(result)?.id);
    setShared(group&&result?{family:group,text:result.text}:undefined);
    setRaw(result?.text??'');setSelected(result&&!group?markingSide(result):undefined);setAngle(false);setFactor(0);
    setResult({model:result,isRestored:!!result});setView('color');setError('');setStatus(notice);
    selectInput.current=!result;
  }
  return {family,chooseFamily,input,raw,valid,busy,edit,chooseDigits,generate,cancel,running,ready,action,useResult,
    factors,waiting,retry,setComposing,
    integerOnly,changeIntegerOnly,planned,local,sameSide,localSuggestion,variants,variant,automaticVariant,isRestored,
    choices,options,selected,selection,chooseDivision,angleOptions,automatic,changeFactor,factor,clearResult,invalidSelection,optionLabel,divisions,
    error,status,parsed,gridError,view,setView,depth,restore,setError,setStatus};
}
