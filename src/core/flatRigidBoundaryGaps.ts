import {flatCreaseIncidence} from './flatCreaseSupport';
import {distance} from './geometry';
import type {FoldGraph,Point} from './types';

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
  const joints=new Map<number,number>();
  for(const owners of incident)if(owners.length===2){
    const key=jointKey(owners[0],owners[1]);
    joints.set(key,(joints.get(key)??0)+1);
  }
  for(const [e,owners] of incident.entries()){
    if(owners.length!==2||!single[owners[0]].length||!single[owners[1]].length)continue;
    if(joints.get(jointKey(owners[0],owners[1]))!==1)continue;
    const assignment=source.edges_assignment[e];
    if(assignment!=='M'&&assignment!=='V'&&assignment!=='U')continue;
    const [a,b]=source.edges_vertices[e],origin=cp[a],end=cp[b];
    if(!(distance(origin,end)>noise))return false;
    for(const i of single[owners[0]])for(const j of single[owners[1]]){
      if(distance(folded[i],folded[j])>noise)continue;
      // Folding fixes both ends of the hinge. Different distances to either
      // give a lower bound on the gap. Require both measurements to agree:
      // A single noisy hinge endpoint can otherwise imitate an open paper edge.
      const near=Math.abs(distance(cp[i],origin)-distance(cp[j],origin));
      const far=Math.abs(distance(cp[i],end)-distance(cp[j],end));
      if(Math.min(near,far)>noise)return false;
    }
  }
  return true;
}

