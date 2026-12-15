import {useState} from 'react';
import type {FlatFoldResult} from '../core/types';
import type {DiagramAdvice} from '../app/diagramWorkflowAdvice';
import AppDialog from './AppDialog';
import FlatConflictDetails from './FlatConflictDetails';

interface Props {
  step:string;
  advice:DiagramAdvice;
  result?:FlatFoldResult;
  retry?:()=>void;
  stop?:()=>void;
  onPrevious?:()=>void;
  previousLabel?:string;
  onLocateFace?:(face:number)=>void;
  onUpdate?:()=>void;
  laterLabel?:string;
  onLater?:()=>void;
}

export default function DiagramCalculationNotice({step,advice,result,retry,stop,onPrevious,previousLabel,onLocateFace,onUpdate,laterLabel,onLater}:Props){
  const [open,setOpen]=useState(false),[index,setIndex]=useState(0),[compact,setCompact]=useState(false);
  const {kind,title,help,detail,conflicts}=advice;
  const showDetails=!!detail||!!conflicts?.length;
  const previous=onPrevious&&<button type="button" onClick={onPrevious}>回第 {previousLabel} 步检查折痕</button>;
  const retryButton=retry&&<button type="button" onClick={()=>{setOpen(false);retry();}}>重新分析层序</button>;
  return <section className="diagram-workflow-guide" data-diagram-advice={kind} aria-label="折图检查">
    <div role="status" className="diagram-workflow-message"><strong>{kind==='later'?'':'第 '+step+' 步 · '}{title}</strong>{!compact&&<span>{help}</span>}</div>
    <div className="diagram-workflow-options">
      {showDetails&&<button type="button" onClick={()=>setOpen(true)}>查看原因</button>}
      {stop&&<button type="button" onClick={stop}>停止分析</button>}
      {onUpdate&&<button type="button" onClick={onUpdate}>重算操作前 CP</button>}
      {onLater&&<button type="button" onClick={onLater}>查看第 {laterLabel} 步</button>}
      {!compact&&retryButton}
      {!stop&&<button type="button" aria-expanded={!compact} onClick={()=>setCompact(!compact)}>{compact?'展开':'收起'}</button>}
    </div>
    {open&&showDetails&&<AppDialog title={'第 '+step+' 步 · '+title} onClose={()=>setOpen(false)} bodyClassName="diagram-workflow-details"
      footer={<>{previous}{retryButton}<button type="button" onClick={()=>setOpen(false)}>返回绘图</button></>}>
      {detail&&<p>{detail}</p>}
      {result&&!!conflicts?.length&&<FlatConflictDetails result={result} conflicts={conflicts} index={Math.min(index,conflicts.length-1)}
        onSelect={setIndex} onSelectFace={onLocateFace?face=>{setOpen(false);onLocateFace(face);}:undefined}/>}
      <p className="note">{help}</p>
    </AppDialog>}
  </section>;
}
