import ear from 'rabbit-ear';
import {buildDiagramFold,collinearOverlap,distance,epsilonFor,interpolate,parameter,pointOnSegment,segmentIntersection} from '../core/geometry';
import {materialPointInside} from '../core/materialTraceGeometry';
import type {Doc,Point,Segment} from '../core/types';
import type {AutomaticSinkPattern} from './diagramSinkBoundary';

const isFold=(s:Segment)=>s.assignment==='M'||s.assignment==='V';
const side=(a:Point,b:Point):Segment=>({id:'rim',a,b,assignment:'F',angle:0});

function slices(s:Segment,cutters:Segment[],eps:number):Segment[]{
  const cuts=[0,1],length=distance(s.a,s.b);if(length<=eps)return [];
  for(const cutter of cutters){
    const hit=segmentIntersection(s,cutter,eps);if(hit)cuts.push(Math.max(0,Math.min(1,hit.t)));
    if(collinearOverlap(s,cutter,eps))for(const p of [cutter.a,cutter.b])cuts.push(Math.max(0,Math.min(1,parameter(p,s))));
  }
  cuts.sort((a,b)=>a-b);
  return cuts.slice(1).flatMap((end,i)=>(end-cuts[i])*length>eps?[{...s,a:interpolate(s.a,s.b,cuts[i]),b:interpolate(s.a,s.b,end)}]:[]);
}
function covered(s:Segment,others:Segment[],eps:number){
  const spans=others.filter(t=>collinearOverlap(s,t,eps)).map(t=>[parameter(t.a,s),parameter(t.b,s)].sort((a,b)=>a-b)).sort((a,b)=>a[0]-b[0]);
  const tolerance=eps/distance(s.a,s.b);let end=0;
  for(const [lo,hi] of spans){if(lo>end+tolerance)return false;end=Math.max(end,hi);if(end>=1-tolerance)return true;}
  return false;
}
/** Open sink is a transition, not a shape in one CP. Require a NEW uniform
 * M/V cycle and a bidirectional, complete reversal of its interior M/V spans.
 * IDs, direction, segmentation, outside spans and the presence of a tip do
 * not establish or invalidate that transition. */
export function openSinkTransitions(before:Doc,after:Doc):AutomaticSinkPattern[]{
  const eps=Math.max(epsilonFor(before),epsilonFor(after));
  const oldLines=before.segments.filter(s=>s.assignment!=='A');
  const added=after.segments.filter(isFold).flatMap(s=>slices(s,oldLines,eps).filter(part=>!oldLines.some(old=>collinearOverlap(part,old,eps))));
  if(added.length<3)return [];
  const graph=buildDiagramFold({...after,segments:[...after.segments.filter(s=>s.assignment==='B'),...added.map((s,i)=>({...s,id:'new-rim-'+i}))]}).graph;
  const result:AutomaticSinkPattern[]=[];
  for(const assignment of ['M','V'] as const){
    const edges=graph.edges_vertices.filter((_,i)=>graph.edges_assignment[i]===assignment);
    const cycles=ear.graph.makePlanarFaces({vertices_coords:graph.vertices_coords,edges_vertices:edges}).faces_vertices;
    for(const cycle of cycles){
      if(cycle.length<3||new Set(cycle).size!==cycle.length)continue;
      const points=cycle.map(v=>graph.vertices_coords[v]);
      const ring=points.filter((p,i)=>!pointOnSegment(p,side(points[(i+points.length-1)%points.length],points[(i+1)%points.length]),eps));
      if(ring.length<3)continue;
      const boundary=ring.map((p,i)=>side(p,ring[(i+1)%ring.length]));
      const interior=(doc:Doc)=>doc.segments.filter(isFold).flatMap(s=>slices(s,boundary,eps).filter(part=>{
        const mid=interpolate(part.a,part.b,.5);
        return !boundary.some(edge=>pointOnSegment(mid,edge,eps))&&materialPointInside(mid,ring);
      }));
      const initial=interior(before),final=interior(after);
      const reversed=(a:Segment[],b:Segment[])=>a.every(s=>covered(s,b.filter(t=>t.assignment!==s.assignment),eps)&&!b.some(t=>t.assignment===s.assignment&&collinearOverlap(s,t,eps)));
      if(!initial.length||!final.length||!reversed(initial,final)||!reversed(final,initial))continue;
      // The planner can use a shared tip when one exists, but recognition does
      // not require one (parallel folds and isolated interior spans are valid).
      const center=initial.flatMap(s=>[s.a,s.b]).find(p=>materialPointInside(p,ring)&&initial.length>=3&&initial.every(s=>pointOnSegment(p,s,eps)));
      result.push({ring,assignment,crossingLines:initial,...(center?{center}:{})});
    }
  }
  return result;
}
