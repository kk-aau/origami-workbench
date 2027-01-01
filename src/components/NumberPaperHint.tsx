import {useMemo} from 'react';
import type {Doc} from '../core/types';
import {openNumberDesign} from '../app/numberOrigamiWorkspace';
import {numberPaperGuide as paper} from '../app/numberOrigamiPaperGuide';
import './NumberPaperHint.css';

/** Never label an edited or reoriented CP using stale generator metadata. */
export default function NumberPaperHint({doc,divisions,onGrid}:{doc:Doc;divisions:number;onGrid:(n:number)=>void}){
  const model=useMemo(()=>{
    try{return openNumberDesign(doc);}catch{return null;}
  },[doc]);
  if(!model)return null;
  return <div className="number-paper-hint" role="note" aria-label="数字折纸打线面">
    <strong>{model.text} · {model.divisions} 等分</strong>
    {model.markingDivisions!==undefined&&<span>{model.markingDivisions===model.divisions?'整格点':'标记格局部对半'}</span>}
    <span>{paper.instruction}</span>
    <span>{paper.opposite}朝下</span>
    {divisions!==model.divisions&&<button onClick={()=>onGrid(model.divisions)}>应用 {model.divisions} 等分网格</button>}
  </div>;
}
