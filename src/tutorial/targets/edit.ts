import type {SnapPoint} from '../../app/snapPoints';
import type {Doc} from '../../core/types';
import {epsilonFor} from '../../core/geometry';
import {candidate,GeometryTargetIndex,ringKey} from './cp';

const revisions=new WeakMap<Doc,string>();
let sequence=0;
export function editGeometryRevision(doc:Doc){
  let value=revisions.get(doc);if(!value){value=String(++sequence);revisions.set(doc,value);}return value;
}
// CreaseCanvas supplies its existing snap topology and visible interaction
// document. No new planar subdivision is needed in the drawing workspace.
export function editGeometryTargets(doc:Doc,points:readonly SnapPoint[]){
  const eps=epsilonFor(doc),visible=new Set(doc.segments.map(s=>s.id));
  const rows=doc.segments.map(s=>candidate('edge',{grain:'source',segmentId:s.id,assignment:s.assignment,endpoints:ringKey([s.a,s.b],eps)},[[s.a,s.b]],''));
  for(const p of points){
    const sources=p.segmentIds.filter(id=>visible.has(id)).sort();
    if(sources.length)rows.push(candidate('point',{position:ringKey([p.point],eps),sourceIds:sources},[[p.point]],''));
  }
  return new GeometryTargetIndex(rows);
}
