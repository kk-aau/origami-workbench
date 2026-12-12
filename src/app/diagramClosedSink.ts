import {epsilonFor, pointOnSegment, polygonArea, interpolate} from '../core/geometry';
import {splitDiagramMaterialLines} from './diagramMaterialLineCoordinates';
import {materialPointInside} from '../core/materialTraceGeometry';
import type {Doc, Point, Segment} from '../core/types';
import {swapGeneratedLines} from './drawingSwap';

function edgeKey(a:Point,b:Point):string {
  const x=a.join(','),y=b.join(',');
  return x<y?`${x}/${y}`:`${y}/${x}`;
}

/** Follow the actual material rim. Face clips and camera handles can arrive in
 * a different order after reopening the drawing, so anchor the pen's base
 * assignment and traversal direction in paper coordinates. */
export function closedSinkRim(doc:Doc, ring:Point[], edges:Segment[], seams:Segment[]):Segment[] {
  const vertices=polygonArea(ring)>0?ring:[...ring].reverse();
  const eps=epsilonFor(doc);
  const left=vertices.reduce((min,p)=>Math.min(min,p[0]),Infinity);
  // A projected vertical edge can tilt by roundoff. Both endpoints then
  // qualify as leftmost, so keep the same material end on either camera side.
  let origin=vertices.findIndex(p=>p[0]<=left+eps);
  for(let i=origin+1;i<vertices.length;i++){
    if(vertices[i][0]<=left+eps&&vertices[i][1]<vertices[origin][1])origin=i;
  }
  const byEnds=new Map(edges.map(s=>[edgeKey(s.a,s.b),s]));
  const ordered=vertices.map((_,i)=>{
    const a=vertices[(origin+i)%vertices.length],b=vertices[(origin+i+1)%vertices.length];
    const edge=byEnds.get(edgeKey(a,b))??edges.find(s=>pointOnSegment(a,s,eps)&&pointOnSegment(b,s,eps));
    if(!edge)throw Error('闭合沉折的轮廓与材料边不一致，请检查选面和闭合线段。');
    return {...edge,a,b};
  });
  // Neutral ink lets a seam coincide with the rim, so planarization can
  // retain both owners even when their original assignments differ.
  const planar=splitDiagramMaterialLines({name:doc.name,paper:doc.paper,segments:[...ordered,...seams].map((s,i)=>
    ({...s,id:String(i),assignment:'B',angle:0}))});
  const crossings=new Map<string,{inside:number;outside:number}>();
  const rim:{segment:Segment;protected:boolean}[]=[];
  planar.segments.forEach(({a,b},i)=>{
    const owners=planar.sourceIds[i].map(Number);
    const edge=ordered[owners[0]];
    const seam=owners.some(index=>index>=ordered.length);
    if(edge)rim.push({segment:{...edge,id:`closed-rim:${i}`,a,b},protected:seam});
    // Count incident seam arms on each side. Subdivision and reversed
    // duplicates collapse to one crossing, a tangent has no opposing arm.
    if(seam&&!edge){
      const side=materialPointInside(interpolate(a,b,.5),ring)?'inside':'outside';
      for(const point of [a,b]){
        const key=point.join(','),counts=crossings.get(key)??{inside:0,outside:0};
        counts[side]++;
        crossings.set(key,counts);
      }
    }
  });
  const previous=(i:number)=>(i+rim.length-1)%rim.length;
  const switches=rim.map(({segment})=>{
    const hit=crossings.get(segment.a.join(','));
    return !!hit&&Math.min(hit.inside,hit.outside)%2===1;
  });
  // A true paper edge separates the ends of an ink run. A complete material
  // loop must return to its starting assignment after the last crossing.
  const paper=(i:number)=>rim[i].segment.assignment==='B';
  let start=rim.findIndex((_,i)=>paper(previous(i))&&!paper(i));
  if(start<0&&switches.filter(Boolean).length%2){
    // A coincident selected span owns its own ink, breaking the writable run.
    start=rim.findIndex((part,i)=>rim[previous(i)].protected&&!part.protected);
    if(start<0)throw Error('闭合沉折的外圈穿过了奇数次闭合线，山谷无法首尾相接。请补选另一侧的闭合线段。');
  }
  const result:Segment[]=[];
  let reverse=false;
  for(let j=0;j<rim.length;j++){
    const i=(Math.max(0,start)+j)%rim.length;
    const {segment,protected:keep}=rim[i];
    if(paper(i)){reverse=false;continue;}
    if(j>0&&!paper(previous(i))&&switches[i])reverse=!reverse;
    if(!keep)result.push(reverse?swapGeneratedLines([segment],true)[0]:segment);
  }
  return result;
}
