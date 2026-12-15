import type {FoldGraph,Point} from '../core/types';
import {flatHingeGroups} from './diagramSpatialLayerSolver';
import {projectDiagramSpatialPoint} from './diagramSpatialCamera';
import type {DiagramSpatialPose} from './diagramSpatialPose';

const closureLimitMm=1e-10;

/** A right-angle hinge on a camera-facing plane places the other bank exactly
 * edge-on. Flat hinges carry the same plane through that bank. Only repair the
 * screen copy, after checking the actual vertices against its projected line. */
export function projectCertifiedEdgeOnGroups(graph:FoldGraph,spatial:DiagramSpatialPose,projected:Point[],startingFace:number):number[] {
  const fixed=spatial.faceTransforms[startingFace],faces=graph.faces_vertices;
  if(!fixed||!faces||!graph.edges_faces||!graph.edges_foldAngle.some(a=>a!==null&&Math.abs(a)===90))return [];
  const camera={...spatial.camera,pivot:undefined,offset:undefined,
    frame:spatial.camera.frame&&{...spatial.camera.frame,translation:[0,0,0] as [number,number,number]}};
  const depth=(v:number[])=>projectDiagramSpatialPoint(v,camera)[2];
  const r=fixed.rotation;
  // In the fixed face's own camera frame these two directions are its local
  // axes by construction. Multiplying the frame by its floating transpose
  // can introduce a tilt even when the user chose the exact front view.
  const sameFrame=camera.frame?.rotation.every((v,i)=>v===r[i]);
  const localView={...camera,frame:undefined};
  const dx=sameFrame?projectDiagramSpatialPoint([1,0,0],localView)[2]:depth([r[0],r[3],r[6]]);
  const dy=sameFrame?projectDiagramSpatialPoint([0,1,0],localView)[2]:depth([r[1],r[4],r[7]]);
  if(dx!==0||dy!==0)return [];
  const owners=flatHingeGroups(graph,spatial),base=owners[startingFace],targets=new Set<number>();
  for(const [edge,banks] of graph.edges_faces.entries()){
    const target=graph.edges_foldAngle[edge],measured=spatial.measuredAngles[edge];
    if(banks.length!==2||graph.edges_assignment[edge]==='B'||target==null||Math.abs(target)!==90||
      measured==null||Math.abs(target-measured)>1e-7)continue;
    const [a,b]=banks.map(f=>owners[f]);
    if(a===base&&b!==base)targets.add(b);
    if(b===base&&a!==base)targets.add(a);
  }
  const candidates=new Map([...targets].map(group=>[group,[] as number[]]));
  faces.forEach((_,f)=>candidates.get(owners[f])?.push(f));
  const certified:number[]=[],written=new Set<number>();
  for(const members of candidates.values()){
    if(members.some(f=>{const n=spatial.faceTransforms[f].rotation;return Math.abs(depth([n[2],n[5],n[8]]))>1e-7*Math.PI/180;}))continue;
    const ids=new Set(members.flatMap(f=>[...faces[f],...(graph.faces_holes?.[f]??[]).flat()]));
    const vertices=[...ids],points=vertices.map(v=>projectDiagramSpatialPoint(spatial.vertices[v],spatial.camera));
    if(!points.length)continue;
    // Use the longest screen extent. Centre the line between the two extreme
    // normal residuals to bound the correction at *every* material vertex.
    let xmin=0,xmax=0,ymin=0,ymax=0;
    for(let i=1;i<points.length;i++){
      if(points[i][0]<points[xmin][0])xmin=i;
      if(points[i][0]>points[xmax][0])xmax=i;
      if(points[i][1]<points[ymin][1])ymin=i;
      if(points[i][1]>points[ymax][1])ymax=i;
    }
    const [a,b]=points[xmax][0]-points[xmin][0]>=points[ymax][1]-points[ymin][1]?[points[xmin],points[xmax]]:[points[ymin],points[ymax]];
    const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
    if(!length)continue;
    const nx=-dy/length,ny=dx/length,offsets=points.map(p=>(p[0]-a[0])*nx+(p[1]-a[1])*ny);
    let lo=Infinity,hi=-Infinity;
    for(const offset of offsets){lo=Math.min(lo,offset);hi=Math.max(hi,offset);}
    const midpoint=(lo+hi)/2;
    const screen=points.map(([x,y],i):Point=>[x+(midpoint-offsets[i])*nx,y+(midpoint-offsets[i])*ny]);
    if(screen.some(([x,y],i)=>Math.hypot(x-points[i][0],y-points[i][1])>closureLimitMm||
      Math.hypot(x-projected[vertices[i]][0],y-projected[vertices[i]][1])>closureLimitMm||
      (written.has(vertices[i])&&(x!==projected[vertices[i]][0]||y!==projected[vertices[i]][1]))))continue;
    vertices.forEach((v,i)=>{projected[v]=screen[i];written.add(v);});
    for(const face of members)certified.push(face);
  }
  return certified;
}
