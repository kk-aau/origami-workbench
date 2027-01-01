import {useLayoutEffect,useRef,useState} from 'react';
import type {ReliefLetterDesign} from '../app/reliefLetterDesign';
import type {ReliefLetterFold} from '../app/reliefLetter';

interface Props {
  design:ReliefLetterDesign;
  fold?:ReliefLetterFold;
  disabled:boolean;
  commit:(design:ReliefLetterDesign)=>void;
  travel:(undo:boolean)=>void;
  suggestedRange?:[number,number];
}
const display=(mm:number)=>Number(Math.abs(mm)<.1?mm.toPrecision(3):mm.toFixed(3));
const keys=['ArrowUp','ArrowRight','ArrowLeft','ArrowDown','Home','End','PageUp','PageDown'];

export default function ReliefHeightControl({design,fold,disabled,commit,travel,suggestedRange}:Props){
  const {rise,heightRatio,paperWidth}=design;
  const [text,edit]=useState<string>();
  const [error,fail]=useState('');
  const gesture=useRef<{mm?:number;cancelled?:boolean}|null>(null);
  const target=heightRatio===undefined?fold?.wall:heightRatio*paperWidth;
  const source=design.kind==='drawing'?design.shape:design.text;
  // Keep keyboard focus and the previous limits while this same drawing
  // is being rebuilt. Never present the previous wall as the new result.
  const [last,setLast]=useState<{source:typeof source;rise:typeof rise;paperWidth:number;range:ReliefLetterFold['heightRange']}>();
  useLayoutEffect(()=>{
    if(fold)setLast({source,rise,paperWidth,range:fold.heightRange});
  },[fold,source,rise,paperWidth]);
  const range=fold?.heightRange??suggestedRange??(last?.source===source&&last.rise===rise&&last.paperWidth===paperWidth?last.range:undefined);
  const [min,max]=range??[];
  const value=text??(target===undefined?'':String(display(target)));
  const bounds=range?display(range[0])+'–'+display(range[1])+' mm':'';
  function cancel(){gesture.current=null;edit(undefined);fail('');}
  useLayoutEffect(cancel,[design,disabled]);
  function submit(mm:number){
    cancel();
    if(!(mm/paperWidth>0&&mm/paperWidth<1)){fail('高度应大于零且小于纸宽。');return;}
    if(range){
      // A rounded limit shown next to the slider must itself be usable.
      if(mm<range[0]&&mm===display(range[0]))mm=range[0];
      else if(mm>range[1]&&mm===display(range[1]))mm=range[1];
      if(mm<range[0]||mm>range[1]){fail('超出范围，已保留原高度。');return;}
    }
    const ratio=mm/paperWidth;
    if(target!==mm&&heightRatio!==ratio)commit({...design,heightRatio:ratio});
  }
  function finishSlider(){
    const change=gesture.current;
    if(!change)return;
    if(change.cancelled||change.mm===undefined)cancel();else submit(change.mm);
  }
  return <>
    <div className="maze-switch maze-source" role="group" aria-label={design.text+'字浮雕高度'}>
      {(['low','high'] as const).map(mode=><button key={mode} disabled={disabled}
        aria-pressed={heightRatio===undefined&&rise===mode}
        onClick={()=>{cancel();commit({...design,rise:mode,heightRatio:undefined});}}>
        {mode==='low'?'低浮雕':'高浮雕'}
      </button>)}
    </div>
    <div className="relief-height" role="group" aria-label="凸起高度"
      onKeyDown={e=>{
        if(e.key==='Escape'){
          e.stopPropagation();e.preventDefault();
          if(gesture.current)gesture.current.cancelled=true;
          edit(undefined);fail('');return;
        }
        if(!(e.ctrlKey||e.metaKey)||e.altKey||text!==undefined)return;
        const k=e.key.toLowerCase();
        if(k==='z'||k==='y'){e.stopPropagation();e.preventDefault();travel(k==='z'&&!e.shiftKey);}
      }}>
      <label>凸起高度 (mm)
        <input aria-label="凸起高度 (mm)" type="number" inputMode="decimal" placeholder="自动"
          disabled={disabled} min={min} max={max} step="any" value={value} aria-invalid={!!error}
          onChange={e=>{edit(e.target.value);fail('');}}
          onBlur={e=>{if(text!==undefined)submit(e.currentTarget.valueAsNumber);}}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>
      </label>
      <input aria-label="凸起高度滑条" type="range" min={min??0} max={max??1} step="any"
        disabled={disabled||!range||min===max} value={range?Number(value):0}
        aria-valuetext={range?value+' mm':'等待计算高度范围'}
        onPointerDown={e=>{if(e.button===0)gesture.current={};}}
        onPointerUp={finishSlider} onPointerCancel={cancel}
        onLostPointerCapture={finishSlider}
        onKeyDown={e=>{if(keys.includes(e.key))gesture.current??={};}}
        onKeyUp={e=>{if(keys.includes(e.key))finishSlider();}}
        onBlur={finishSlider}
        onChange={e=>{
          if(gesture.current?.cancelled)return;
          fail('');
          const raw=e.currentTarget.valueAsNumber;
          const mm=range?Math.max(range[0],Math.min(range[1],display(raw))):raw;
          if(!gesture.current){submit(mm);return;}
          gesture.current.mm=mm;
          edit(String(display(mm)));
        }}/>
      <div>
        <span>{bounds?(fold?'范围 ':'上次范围 ')+bounds:'生成后显示可调范围'}</span>
        {fold&&<output data-wall={fold.wall}>实际 {display(fold.wall)} mm</output>}
      </div>
      {error&&<small role="alert">{error}</small>}
    </div>
  </>;
}
