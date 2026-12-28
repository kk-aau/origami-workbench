import {PatternSlider,type SliderSpec} from './PatternSlider';
import {createContext,useContext,useId,useState,type ComponentProps,type ReactNode} from 'react';
import {CanvasSectionTitle} from '../CanvasSectionTitle';
import {evaluateScalar} from '../../app/pattern/expressions';
import type {EditorProps,Scalar} from '../../app/pattern/model';

export const FieldsContext=createContext<Pick<EditorProps,'notice'|'values'>>({values:{},notice:()=>{}});
export function fmt(value:number){return Number.isFinite(value)?String(Number(value.toPrecision(8))):'—';}
export function explain(err:unknown){return err instanceof Error?err.message:String(err);}

export function Section({icon,label,children,extra}:{
  icon:ComponentProps<typeof CanvasSectionTitle>['icon'];label:string;children:ReactNode;extra?:ReactNode;
}){
  const [collapsed,collapse]=useState(false),bodyId=useId();
  return <section className="pi-section">
    <div className="pi-title">
      <CanvasSectionTitle {...{icon,label,bodyId,collapsed}} toggle={()=>collapse(!collapsed)}/>
      {extra&&<div onClick={()=>collapse(false)}>{extra}</div>}
    </div>
    <div className="pi-body" id={bodyId} hidden={collapsed}>{children}</div>
  </section>;
}

export function Choice<T extends string>({label,value,options,onValue,disabled=[],mixed}:{
  label:string;value:T;options:Record<T,string>;onValue:(next:T)=>void;disabled?:T[];mixed?:boolean;
}){
  return <label className="pi-field"><span>{label}</span>
    <select aria-label={label} value={mixed?'':value} onChange={e=>onValue(e.target.value as T)}>
      {mixed&&<option disabled value="">多个值</option>}
      {(Object.keys(options) as T[]).map(key=><option key={key} disabled={disabled.includes(key)} value={key}>{options[key]}</option>)}
    </select>
  </label>;
}

export function Switch({label,value,onValue}:{label:string;value:boolean;onValue:(checked:boolean)=>void}){
  return <label className="pi-row pi-check">{label}
    <input type="checkbox" aria-label={label} checked={value} onChange={e=>onValue(e.target.checked)}/>
  </label>;
}

// Draft text stays local until the edit is complete. Esc cancels before blur.
export function TextField({label,value,display,onValue,placeholder,hint,invalid,disabled}:{
  label:string;value:string;display?:string;onValue:(value:string)=>void;placeholder?:string;hint?:string;invalid?:boolean;disabled?:boolean;
}){
  const {notice}=useContext(FieldsContext);
  const [draft,setDraft]=useState<string>();
  const [focused,setFocused]=useState(false);
  return <input type="text" aria-label={label} aria-invalid={invalid} placeholder={placeholder}
    disabled={disabled} title={hint} spellCheck={false} value={draft??(focused?value:display??value)}
    onFocus={e=>{
      // Set exact digits before select-all or paste so that a later React
      // commit can't collapse a selection made against the rounded readout.
      if(display!==undefined&&display!==value&&draft===undefined){
        e.currentTarget.value=value;
        e.currentTarget.select();
      }
      setFocused(true);
    }}
    onChange={e=>setDraft(e.target.value)}
    onKeyDown={e=>{
      if(e.nativeEvent.isComposing)return;
      if(e.key==='Enter'||e.key==='Escape'){
        e.stopPropagation();
        e.preventDefault();
        if(e.key==='Escape')setDraft(undefined);
        else e.currentTarget.blur();
      }
    }}
    onBlur={()=>{
      setFocused(false);setDraft(undefined);
      if(draft!==undefined&&draft.trim()!==value){
        try{onValue(draft.trim());}catch(err){notice(explain(err));}
      }
    }}/>;
}

export function scalarInput(raw:string):Scalar{
  if(!raw)throw Error('请输入数值或公式。');
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw))return raw;
  const n=Number(raw);
  if(!Number.isFinite(n))throw Error('数值超出范围。');
  return n;
}

export function Field({label,value,onValue,hint,disabled,mixed,numeric,slider,ariaLabel=label}:{
  label:string;value:Scalar;onValue:(value:Scalar)=>void;hint?:string;disabled?:boolean;mixed?:boolean;numeric?:boolean;slider?:SliderSpec;ariaLabel?:string;
}){
  const {values}=useContext(FieldsContext);
  const [replace,setReplace]=useState<Scalar>();
  let result:number|undefined,error:string|undefined;
  const formula=typeof value==='string'&&!mixed;
  if(formula){
    try{result=evaluateScalar(value,values);}catch(err){error=explain(err);}
  }
  // Suppress round-off noise in the unedited readout. Focusing the field
  // still exposes its complete stored value, including authored precision.
  const input=(shown:Scalar)=><TextField label={ariaLabel} value={mixed?'':String(shown)}
      display={typeof shown==='number'&&!mixed&&slider?fmt(shown):undefined} placeholder={mixed?'多个值':undefined}
      disabled={disabled} invalid={!!error} hint={hint??(numeric?'输入数值':'输入数值或公式')}
      onValue={raw=>{
        const next=scalarInput(raw);
        if(numeric&&typeof next==='string')throw Error(label+'需要数值。');
        if(formula&&typeof next==='number'&&!(error&&replace===value))throw Error('请先解除「'+label+'」的公式关联，再输入数值。');
        setReplace(undefined);
        onValue(next);
      }}/>;
  return <div className={slider?'pi-field pi-slider wb-ranges':'pi-field'}>
    <span title={hint}>{label}</span>
    {slider?<PatternSlider label={ariaLabel} spec={slider} disabled={!!disabled||formula||!!mixed}
      value={typeof value==='number'?value:result??slider.min} onValue={onValue}>
      {shown=>input(formula?value:shown)}
    </PatternSlider>:input(value)}
    {formula&&<div className="pi-derived">
      {error?<span role="alert">{error}</span>:<span>= {fmt(result!)}</span>}
      {!disabled&&result!==undefined&&<button type="button" className="pi-link" aria-label={'解除'+ariaLabel+'公式关联'}
        title="保留当前计算值并解除公式关联" onClick={()=>onValue(result!)}>解除关联</button>}
      {!disabled&&error&&<button type="button" className="pi-link" aria-label={'解除'+ariaLabel+'无效公式'} aria-pressed={replace===value}
        onClick={()=>setReplace(replace===value?undefined:value)}>{replace===value?'输入新值解除，点此取消':'解除无效公式'}</button>}
    </div>}
  </div>;
}
