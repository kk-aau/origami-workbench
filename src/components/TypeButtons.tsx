import type {Assignment} from '../core/types';
import {COLORS,NAMES} from '../app/state';
const TYPES:Assignment[]=['M','V','B','A','F'];
import {Semantic} from './tutorialAuthor/SemanticWorkspace';
export default function TypeButtons({value,onChange,disabled=false,compact=false}:{value:Assignment|undefined;onChange:(t:Assignment)=>void;disabled?:boolean;compact?:boolean}) {return <div className={'type-buttons '+(compact?'compact':'')}>{TYPES.map(t=><Semantic key={t} anchor={`edit.assignment.${t}`} role="parameter" label={NAMES[t]}><button disabled={disabled} aria-pressed={value===t} onClick={()=>onChange(t)} aria-label={NAMES[t]} title={NAMES[t]+' '+t}><i style={{background:COLORS[t]}}/>{compact&&t==='F'?'折痕':NAMES[t]}{!compact&&<small>{t}</small>}</button></Semantic>)}</div>;}
