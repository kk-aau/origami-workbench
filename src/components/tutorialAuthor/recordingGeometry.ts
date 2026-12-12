import type {Doc,Point,Segment} from '../../core/types';
import {epsilonFor} from '../../core/geometry';
import {strokeContributors} from '../../tutorial/dynamicSlots';
import {editGeometryRevision} from '../../tutorial/targets/edit';
import type {RecordedAction} from '../../tutorial/author/recording';
import type {TargetRef} from '../../tutorial/contracts';
import {readySurfaces} from './surfaces';
export function recordedStroke(before:Doc,line:Segment,drawn:string[],after:Doc,descendants:ReadonlyMap<string,readonly string[]>):Extract<RecordedAction,{kind:'draw'}>|undefined{
 const old=new Set(before.segments.map(s=>s.id));
 const {a,b,assignment}=line,tolerance=epsilonFor(after),family=drawn.flatMap(id=>descendants.get(id)??[]);
 if(!family?.length)return;
 const rows=strokeContributors(after.segments.filter(s=>!old.has(s.id)),before.segments,{x1:a[0],y1:a[1],x2:b[0],y2:b[1],assignment,tolerance});
 const ids=new Set(family);if(!rows.length||rows.length!==ids.size||rows.some(s=>!ids.has(s.id)))return;
 return {kind:'draw',a:[...a],b:[...b],assignment,members:rows.map(s=>s.id),before:editGeometryRevision(before),after:editGeometryRevision(after),tolerance:Math.max(.001,tolerance)};
}
export function fixedEndpoints(documentRef:string,points:Point[],area:'edit'|'diagram'='edit',viewport='edit-canvas'):TargetRef[]{
 const s=readySurfaces(area).find(s=>s.view.documentRef===documentRef&&s.view.viewportId===viewport)?.get();const hitTest=s?.adapter.hitTest,transform=s?.adapter.transform;if(!s||!hitTest||!transform)return [];
 const [a,b,c,d,e,f]=transform(viewport);
 return points.flatMap(([x,y])=>{const hit=hitTest(viewport,[a*x+c*y+e,b*x+d*y+f],['point'])[0];return hit&&s.adapter.resolveTarget(hit,[]).status==='resolved'?[hit]:[];});
}
