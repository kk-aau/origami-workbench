import {useEffect,useState} from 'react';

export default function Parameter({label,value,min,max,step=1,integer=false,set,disabled}:{
  label:string;value:number;min:number;max:number;step?:number;integer?:boolean;set:(n:number,fromStart?:boolean)=>void;disabled?:boolean;
}){
  const [text,edit]=useState<string>(),[error,fail]=useState(false);
  useEffect(()=>{edit(undefined);fail(false);},[value]);
  function finish(){
    if(text===undefined)return;
    const n=Number(text);
    edit(undefined);
    if(!text.trim()||!Number.isFinite(n)||n<min||n>max||integer&&!Number.isInteger(n)){fail(true);return;}
    fail(false);if(n!==value)set(n);
  }
  return <div className="maze-param"><label>{label}
    <input type="number" aria-label={label} min={min} max={max} step={integer?1:'any'} value={text??value}
      disabled={disabled} aria-invalid={error} onChange={e=>{edit(e.target.value);fail(false);}} onBlur={finish}
      onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();edit(undefined);fail(false);}
        else if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>
  </label>
    <button title={'减少'+label} aria-label={'减少'+label} disabled={disabled||value<=min}
      onClick={e=>set(Math.max(min,Number((value-step).toPrecision(12))),e.shiftKey)}>−</button>
    <button title={'增加'+label} aria-label={'增加'+label} disabled={disabled||value>=max}
      onClick={e=>set(Math.min(max,Number((value+step).toPrecision(12))),e.shiftKey)}>+</button>
    {error&&<small role="alert">请输入 {min} 至 {max} {integer?'之间的整数':'之间的数值'}</small>}
  </div>;
}
