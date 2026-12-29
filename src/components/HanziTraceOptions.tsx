import {useState} from 'react';

export function useTrace(){
  const [reference,setReference]=useState(false);
  const [original,setOriginal]=useState(false);
  const [opacity,setOpacity]=useState(24);
  const overlay=(char:string)=>original?{char,opacity:opacity/100}:undefined;
  return {reference,setReference,original,setOriginal,opacity,setOpacity,overlay};
}

export function TraceOptions({trace:t,hasDefault}:{trace:ReturnType<typeof useTrace>;hasDefault:boolean}){
  return <div className="hg-traces">
    {t.original&&<input type="range" aria-label="原字形浓度" min="8" max="60" step="2" value={t.opacity}
      title={'原字形浓度 '+t.opacity+'%'} onChange={e=>t.setOpacity(Number(e.currentTarget.value))}/>}
    <label title="在网格下方显示原字，临摹底稿不会保存到字形">
      <input type="checkbox" checked={t.original} onChange={e=>t.setOriginal(e.target.checked)}/>叠加原字形
    </label>
    <label title="对照系统生成的网格字形">
      <input type="checkbox" checked={t.reference} disabled={!hasDefault&&!t.reference} onChange={e=>t.setReference(e.target.checked)}/>叠加默认字形
    </label>
  </div>;
}
