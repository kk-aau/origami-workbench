import {flatCreaseIncidence} from './flatCreaseSupport';
import {distance} from './geometry';
import type {FoldGraph,Point} from './types';

/** Flat marks can divide a single hinge without creating new material faces.
 * Use its outer endpoints only after checking that the indexed edges form
 * one continuous, straight chain. Never bridge disjoint hinges by proximity. */
function hingeEnds(source:FoldGraph,edges:number[],noise:number){
  if(edges.length===1)return source.edges_vertices[edges[0]];
  const neighbors=new Map<number,number[]>();
  for(const e of edges){
    const [a,b]=source.edges_vertices[e];
    for(const v of [a,b]){
      const row=neighbors.get(v)??[];
      row.push(v===a?b:a);
      if(row.length>2)return;
      neighbors.set(v,row);
    }
  }
  const ends=[...neighbors.keys()].filter(v=>neighbors.get(v)!.length===1);
  if(ends.length!==2)return;
  const cp=source.vertices_coords,p=cp[ends[0]],q=cp[ends[1]];
  const dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy);
  let previous=-1,current=ends[0],along=0;
  for(let i=0;i<edges.length;i++){
    const next=neighbors.get(current)!.find(v=>v!==previous);
    if(next===undefined)return;
    const x=cp[next][0]-p[0],y=cp[next][1]-p[1],projection=x*dx+y*dy;
    if(projection<=along||Math.abs(x*dy-y*dx)>noise*length)return;
    previous=current;current=next;along=projection;
  }
  if(current===ends[1])return ends;
}

function cornerCosine(points:Point[],v:number,[a,b]:number[]){
  const p=points[v],u=points[a],w=points[b];
  return ((u[0]-p[0])*(w[0]-p[0])+(u[1]-p[1])*(w[1]-p[1]))/(distance(p,u)*distance(p,w));
}

/** Paper-edge corners each carried by a single face have a second, local
 * measurement when their faces share a hinge. Traversal uncertainty anywhere
 * else in the CP cannot turn a measurable gap across that hinge into contact. */
export function acceptsRigidBoundaryGaps(source:FoldGraph,folded:Point[],epsilon:number):boolean {
  const cp=source.vertices_coords,faces=source.faces_vertices;
  if(!faces||folded.length!==cp.length||!(epsilon>0))return false;
  const incident=flatCreaseIncidence(source).edges_faces!;
  const adjacent=cp.map(()=>[] as number[]);
  for(const [e,[a,b]] of source.edges_vertices.entries())if(source.edges_assignment[e]==='B'){
    adjacent[a].push(b);
    adjacent[b].push(a);
  }
  // An intermediate mark on a straight paper edge is not a paper corner.
  // Two different subdivisions of the same overlapping edge need not coincide.
  const boundary=new Set<number>();
  adjacent.forEach((neighbors,v)=>{
    if(neighbors.length!==2)return;
    const p=cp[v],a=cp[neighbors[0]],b=cp[neighbors[1]];
    const dx=a[0]-p[0],dy=a[1]-p[1],ex=b[0]-p[0],ey=b[1]-p[1];
    if(dx*ex+dy*ey>=0||Math.abs(dx*ey-dy*ex)>epsilon*distance(a,b))boundary.add(v);
  });
  const first=new Int32Array(cp.length).fill(-1);
  for(const [f,ring] of faces.entries())for(const v of ring)if(boundary.has(v)){
    if(first[v]===-1)first[v]=f;
    else if(first[v]!==f)first[v]=-2;
  }
  const single=faces.map(()=>[] as number[]);
  for(const v of boundary)if(first[v]>=0)single[first[v]].push(v);
  let scale=1;
  for(const points of [cp,folded])for(const [x,y] of points)scale=Math.max(scale,Math.abs(x),Math.abs(y));
  const noise=128*Number.EPSILON*scale;
  if(!Number.isFinite(noise)||noise>=epsilon)return false;
  const jointKey=(a:number,b:number)=>Math.min(a,b)*faces.length+Math.max(a,b);
  const joints=new Map<number,number[]>();
  for(const [e,owners] of incident.entries()){
    if(owners.length!==2||owners[0]===owners[1]||!single[owners[0]].length||!single[owners[1]].length)continue;
    const assignment=source.edges_assignment[e];
    if(assignment!=='M'&&assignment!=='V'&&assignment!=='U')continue;
    const key=jointKey(owners[0],owners[1]),edges=joints.get(key);
    if(edges)edges.push(e);else joints.set(key,[e]);
  }
  for(const edges of joints.values()){
    const ends=hingeEnds(source,edges,noise);
    if(!ends)continue;
    const owners=incident[edges[0]],origin=cp[ends[0]],end=cp[ends[1]];
    if(!(distance(origin,end)>noise))return false;
    for(const i of single[owners[0]])for(const j of single[owners[1]]){
      const separation=distance(folded[i],folded[j]);
      if(separation>noise)continue;
      // Folding fixes both ends of the hinge. Different distances to either
      // give a lower bound on the gap. Require both measurements to agree:
      // A single noisy hinge endpoint can otherwise imitate an open paper edge.
      // These four distances are local to the unfolded hinge. A long chain
      // of reflections (or a translated view) cannot increase their error.
      const a0=distance(cp[i],origin),b0=distance(cp[j],origin);
      const a1=distance(cp[i],end),b1=distance(cp[j],end);
      const uncertainty=8*Number.EPSILON*Math.max(a0,b0,a1,b1);
      const near=Math.abs(a0-b0),far=Math.abs(a1-b1);
      if(Math.min(near,far)>separation+uncertainty)return false;
      if(Math.max(near,far)<=separation+uncertainty)continue;
      // An off-centre fold endpoint on a straight rim does not change the
      // paper's corner angles. In contrast, moving a material corner along
      // a circle around one end can preserve that radius but change the angle.
      // Reject a placement erasing this second independent difference.
      const angleDifference=(points:Point[])=>Math.abs(cornerCosine(points,i,adjacent[i])-cornerCosine(points,j,adjacent[j]));
      if(angleDifference(cp)>angleDifference(folded)+32*Number.EPSILON)return false;
    }
  }
  return true;
}

