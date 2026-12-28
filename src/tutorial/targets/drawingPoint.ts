import type {Point} from '../../core/types';
import type {TargetRef} from '../contracts';
import {candidate,inside,reference,type CPScope,type GeometryTargetIndex} from './cp';
import {distanceToLine} from './shapes';

function onSheet(index:GeometryTargetIndex,p:Point,edit:boolean){
  if(!edit)return index.rows.some(row=>row.kind==='material-face'&&(
    inside(p,row.rings)||row.rings.some(r=>r.some((a,i)=>distanceToLine(p,a,r[(i+1)%r.length])<=1e-9))
  ));
  let within=false,boundary=false;
  const open=new Set<string>();
  for(const row of index.rows){
    if(row.kind!=='edge'||row.locator.assignment!=='B')continue;
    const [a,b]=row.rings[0];
    for(const v of [a,b]){
      const key=v.join(',');
      if(!open.delete(key))open.add(key);
    }
    if(distanceToLine(p,a,b)<=1e-9)boundary=true;
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<a[0]+(p[1]-a[1])*(b[0]-a[0])/(b[1]-a[1]))within=!within;
  }
  return !open.size&&(within||boundary);
}
function drawingScope(s:CPScope){
  return s.phase==='main'&&!!s.documentRef&&(s.workspaceId==='edit'?s.viewportId==='edit-canvas':
    s.viewportId==='diagram-main'&&!!s.businessStepId&&!!s.stateId);
}
function vertices(index:GeometryTargetIndex,p:Point){
  return index.pick(p,'point',undefined,0).filter(row=>Array.isArray(row.locator.sourceIds));
}
export function recordingPoints(index:GeometryTargetIndex,s:CPScope,points:Point[]):TargetRef[]{
  if(!drawingScope(s))return [];
  const edit=s.workspaceId==='edit',refs:TargetRef[]=[];
  for(const p of points){
    if(p.length!==2||!p.every(Number.isFinite)||!onSheet(index,p,edit))return [];
    const [x,y]=p,exact=vertices(index,p);
    // An annotation or a freshly drawn crease may have a different id on replay.
    const row=!edit&&exact.length===1?exact[0]:candidate('point',{drawingPoint:edit&&exact.length?'vertex':'model',x,y},[[p]],'');
    refs.push(reference(row,s));
  }
  return refs;
}
export function drawingPoint(index:GeometryTargetIndex,s:CPScope,ref:TargetRef){
  const {x,y,drawingPoint:kind}=ref.locator,edit=s.workspaceId==='edit';
  if(!drawingScope(s)||Object.keys(ref.locator).length!==3||typeof x!=='number'||typeof y!=='number'||!Number.isFinite(x)||!Number.isFinite(y))return;
  const p:Point=[x,y];
  if(kind!=='model'&&!(edit&&kind==='vertex'&&vertices(index,p).length))return;
  if(onSheet(index,p,edit))return candidate('point',ref.locator,[[p]],'');
}
