import type {Assignment} from '../core/types';
import {COLORS,NAMES} from '../app/state';
const TYPES:Assignment[]=['M','V','B','A','F'];
import {Semantic} from './tutorialAuthor/SemanticWorkspace';
export default function TypeButtons({value,onChange,disabled=false,compact=false,semanticScope='preset'}:{
  value:Assignment|undefined;onChange:(t:Assignment)=>void;disabled?:boolean;compact?:boolean;semanticScope?:'preset'|'selection';
}){
  const preset=semanticScope==='preset';
  return <div className={'type-buttons '+(compact?'compact':'')}>{TYPES.map(t=>
    <Semantic key={t} anchor={preset?`edit.preset.${t}`:`edit.selection.assignment.${t}`} role="control"
      label={`${preset?'新线':'选中线'} · ${NAMES[t]}`}
      currentValue={preset?{anchor:`edit.assignment.${t}`,label:NAMES[t]}:undefined}>
      <button disabled={disabled} aria-pressed={value===t} onClick={()=>onChange(t)} aria-label={NAMES[t]} title={NAMES[t]+' '+t}>
        <i style={{background:COLORS[t]}}/>{compact&&t==='F'?'折痕':NAMES[t]}{!compact&&<small>{t}</small>}
      </button>
    </Semantic>
  )}</div>;
}
