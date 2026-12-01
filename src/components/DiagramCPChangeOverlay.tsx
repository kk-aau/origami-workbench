import type {Point} from '../core/types';
import type {DiagramCPChange} from '../app/diagramCPPresentation';

export default function DiagramCPChangeOverlay({changes,units,project=(p:Point)=>p}:{changes:readonly DiagramCPChange[];units:number;project?:(p:Point)=>Point}){
  return <g data-cp-step-changes="true" pointerEvents="none" fill="none">{changes.map(({segment:s,kind},i)=>{
    const a=project(s.a),b=project(s.b);
    return <line key={i} data-cp-change={kind} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={kind==='removed'?'#bd6231':'#e3a315'} strokeWidth={6*units} strokeOpacity={.5} strokeLinecap="butt" strokeDasharray={kind==='removed'?`${4*units} ${3*units}`:undefined}/>;
  })}</g>;
}
