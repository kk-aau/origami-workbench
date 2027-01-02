import {useMemo,useState} from 'react';
import {numberMarkingGuide,type NumberMark} from '../app/numberOrigamiMarking';
import type {NumberOrigamiModel} from '../app/numberOrigamiPaper';
import {numberSheetSide as originalSide} from '../app/numberOrigamiDivisions';
import {isLocalSide,type useNumberOrigamiTool} from './useNumberOrigamiTool';
import './NumberMarkingGuide.css';

export function IntegralFilter({checked,disabled,onChange}:{
  checked:boolean;disabled:boolean;onChange:(value:boolean)=>void;
}){
  return <label className="no-integral" title="优先使用原网格交点。局部对半方案只细分需要取点的格子。">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={event=>onChange(event.target.checked)}/>
    仅整格点
  </label>;
}

type NumberTool=ReturnType<typeof useNumberOrigamiTool>;
export function DivisionOptions({tool}:{tool:NumberTool}){
  const {choices,options,selected,invalidSelection,integerOnly,automatic,optionLabel,angleOptions}=tool;
  const local=options.filter(isLocalSide);
  const regular=options.filter(n=>!isLocalSide(n));
  const rows=(items:number[])=>items.flatMap(n=>[
    <option key={n} value={n}>{optionLabel(n)}</option>,
    ...tool.variants.filter(v=>v.key===n).map(v=>{
      const restored=tool.isRestored&&tool.variant?.id===v.id;
      const label=v.id==='2027-back'?'整片浅背'+(integerOnly?' · '+v.centers+' 格对半':''):
        v.centers+' 格心'+(restored?'':' · '+v.slants+' 段非45°');
      return <option key={v.id} value={v.id}>
        {v.side} 等分 · {label}{restored?' · 当前设计':''} · {v.peak} 层
      </option>;
    }),
  ]);
  return <>
    <option value="">{!choices?'输入四位数字':!options.length?'无可用等分':
      tool.localSuggestion?'请选择局部对半方案':
      tool.automaticVariant?'自动 · '+tool.automaticVariant.side+' 等分 · 整片浅背 · '+tool.automaticVariant.peak+' 层':
      '自动 · '+optionLabel(automatic??choices.recommended,true)}</option>
    {selected!==undefined&&invalidSelection&&<option disabled hidden value={selected}>
      {tool.ready?optionLabel(selected):'请选择折法'}
    </option>}
    {integerOnly&&regular.length>0?<optgroup label="原网格整格点">{rows(regular)}</optgroup>:rows(regular)}
    {local.length>0&&<optgroup label="局部对半 · 仅细分需要的格子">{rows(local)}</optgroup>}
    {angleOptions.length>0&&<optgroup label="角平分线折法">
      {angleOptions.map(({side,peak})=><option key={side} value={'angle-'+side}>{side} · 角平分线 · {peak} 层</option>)}
    </optgroup>}
  </>;
}

export function IntegralNote({tool,disabled}:{tool:NumberTool;disabled:boolean}){
  const {integerOnly,local,planned,invalidSelection,automatic,sameSide,localSuggestion,chooseDivision}=tool;
  if(!integerOnly||!tool.valid)return null;
  const localOnly=local&&tool.options.length>0&&tool.options.every(isLocalSide);
  return <>
    {sameSide!==undefined?<button className="ui-button gen-use-auto" disabled={disabled} onClick={()=>chooseDivision(tool.variant?.id??String(sameSide))}>
      改用 {originalSide(sameSide)} 格 · {tool.variant?tool.variant.centers+' 格心 · ':''}{isLocalSide(sameSide)?'局部对半':'原网格整格点'}
    </button>:localSuggestion&&tool.gridError?<button className="ui-button gen-use-auto" disabled={disabled} onClick={()=>chooseDivision(String(localSuggestion))}>
      改用 {originalSide(localSuggestion)} 格 · 局部对半
    </button>:invalidSelection&&automatic&&<button className="ui-button gen-use-auto" disabled={disabled} onClick={()=>chooseDivision('')}>
      改用自动 · {originalSide(automatic)} 格
    </button>}
    {local&&planned?<span className="no-grid-note">{localOnly?'当前筛选仅有局部对半方案。':''}保留原纸 {planned} 等分。只沿浅紫虚线在格内取中点，其余格子保持原样。</span>:
      !tool.gridError&&<span className="no-grid-note">只取原网格交点，不含格心和半格点。</span>}
  </>;
}

type Guide=ReturnType<typeof numberMarkingGuide>;
type Step={guide:Guide;index:number;visible:boolean;focus:boolean};

export function useNumberMarking(model:NumberOrigamiModel|null){
  const guide=useMemo(()=>{
    if(!model)return;
    const all=numberMarkingGuide(model);
    // Collinear subdivisions stay in the report for auditing. Cycling
    // between points on the drawing should visit only real construction marks.
    return {...all,points:all.points.filter(p=>!p.straight)};
  },[model]);
  const [selection,setSelection]=useState<Step>();
  // A different document can have the same digits, divisions and mark IDs.
  const step=selection?.guide===guide?selection:undefined;
  const index=step?.index??0;
  const mark=guide?.points[index];
  const active=step?.visible===false?undefined:mark;
  function select(next:number,visible=true,focus=false){
    if(guide?.points[next])setSelection({guide,index:next,visible,focus});
  }
  return {guide,index,mark,active,select,hide:()=>select(index,false),focus:step?.focus?step:undefined};
}

const kinds:Record<NumberMark['kind'],string>={bisector:'角平分线',center:'格心',half:'半格',other:'交点'};
export function MarkingGuide({marking,onActivate}:{
  marking:ReturnType<typeof useNumberMarking>;onActivate?:()=>void;
}){
  const {guide,index,mark,active,select}=marking;
  if(!guide)return null;
  if(!mark)return <div className="no-integral-result">{guide.summary}</div>;
  const count=guide.points.length;
  function show(next:number,focus=false){
    onActivate?.();
    select(next,true,focus);
  }
  return <div className="no-marking" role="group" aria-label="非整格点取线指引">
    <div className="no-mark-head">
      <strong>取线指引</strong>
      <button type="button" title="放大并定位当前折点" onClick={()=>show(index,true)}>定位</button>
      <button type="button" aria-pressed={!!active} title="紫色虚线用于取点，不写入 CP"
        onClick={()=>active?select(index,false):show(index)}>辅助线</button>
    </div>
    <div className="no-mark-summary">{guide.subdividedCells?
      '仅 '+guide.subdividedCells+' 格需要对半 · '+count+' 个取点':guide.summary}</div>
    <div className="no-mark-step">
      <button type="button" aria-label="上一点" disabled={count<2} onClick={()=>show((index+count-1)%count)}>‹</button>
      <select aria-label="选择非整格点" value={index} onChange={event=>show(Number(event.target.value))}>
        {guide.points.map(({id,kind,straight},i)=><option key={id} value={i}>{id} · {straight?'直线免取':kinds[kind]}</option>)}
      </select>
      <button type="button" aria-label="下一点" disabled={count<2} onClick={()=>show((index+1)%count)}>›</button>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <div className="no-mark-coords"><b>{mark.id} {mark.formula}</b><span>{index+1} / {count}</span></div>
      <div>{mark.how}</div>
    </div>
    {guide.cells.length>0&&<details className="no-cell-guide">
      <summary>按格子左上角坐标定位</summary>
      <div className="no-cell-list">
        {guide.cells.map(({x,y,horizontal,vertical,ids})=>{
          const direction=horizontal&&vertical?'横竖各对半':horizontal?'取横向中线':'取竖向中线';
          const next=guide.points.findIndex(p=>ids.includes(p.id));
          const at='('+x+','+y+')';
          return <button type="button" key={at} aria-pressed={!!active&&ids.includes(active.id)} disabled={next<0}
            title={direction+' · 折点 '+ids.join('、')} aria-label={at+' '+direction}
            onClick={()=>show(next,true)}>
            <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor">
              <rect x="1" y="1" width="14" height="14" opacity=".55"/>
              <path d={(horizontal?'M1 8H15':'')+(vertical?'M8 1V15':'')} strokeWidth="1.6"/>
            </svg>
            {at}
          </button>;
        })}
      </div>
    </details>}
    <div className="no-mark-note">从纸张左上角向右、向下数原格。紫色虚线仅辅助取点。</div>
  </div>;
}
