import {useEffect,useState} from 'react';

export function NumberInput({label,value,min,max,step=1,disabled=false,onChange,onInvalid,onEdit}:{label:string;value:number;min:number;max:number;step?:number;disabled?:boolean;onChange:(value:number)=>void;onInvalid?:(value:number)=>void;onEdit?:()=>void}){
  const [draft,setDraft]=useState(String(value));
  useEffect(()=>{setDraft(String(value));},[value]);
  const number=Number(draft),invalid=draft!==''&&(!Number.isFinite(number)||number<min||number>max);
  return <input aria-label={label} aria-invalid={invalid||undefined} type="number" min={min} max={max} step={step} value={draft} disabled={disabled}
    onChange={event=>{onEdit?.();const text=event.target.value;setDraft(text);const next=Number(text);if(text!==''&&Number.isFinite(next)){if(next>=min&&next<=max)onChange(next);else onInvalid?.(next);}}}
    onBlur={()=>setDraft(String(value))} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}/>;
}

export function NumberSetting({label,value,min,max,step,help,disabled,onChange}:{label:string;value:number;min:number;max:number;step:number;help:string;disabled:boolean;onChange:(value:number)=>void}){
  return <div className="sim-number-setting"><span>{label}<small>{help}</small></span>
    <input type="range" style={{'--level':(value-min)*100/(max-min)+'%'} as React.CSSProperties} aria-label={label} min={min} max={max} step={step} value={value} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}/>
    <NumberInput label={`${label}数字`} value={value} min={min} max={max} step={step} disabled={disabled} onChange={onChange}/>
  </div>;
}
