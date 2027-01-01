import {BoundsIndex} from '../../core/boundsIndex';
import {buildFold,parameter,polygonArea} from '../../core/geometry';
import {buildExactModelTopology,walkExactCoverage} from '../../core/modelExactTopology';
import {rigidFoldReferenceFace,solveRigidFoldGeometry} from '../../core/rigidFoldGeometry';
import type {FoldGraph,Point} from '../../core/types';
import {checkManualLines,matchesManualLines,parentEdges} from './manualLines';
import {meshLines,validateMesh} from './mesh';
import type {CoLine,CoMesh} from './protocol';

const assignment=({angle,border}:CoLine)=>border?'B':angle<0?'M':angle>0?'V':'F';
// CoLine stores an angle, not a replacement assignment. In particular a
// zero target alone cannot distinguish an unchanged M, V or U from F.
function materialAssignment(source:CoMesh,parent:number,line:CoLine){
  if(parent>=0&&line.angle===source.angles[parent]&&line.border===(source.assignments[parent]==='B'))
    return source.assignments[parent];
  return assignment(line);
}
const same=(a:Point,b:Point)=>a[0]===b[0]&&a[1]===b[1];

// Overlay the two subdivisions in *material* coordinates. A face spanning
// several old faces keeps their region only when all cells agree.
function materialRegions(source:CoMesh,xy:Point[],faces:number[][],edges:CoMesh['edges'],parents:number[]){
  const vertices=[...xy,...source.xy];
  // A computed intersection may round off a sloping edge by one ULP.
  // Give both copies of that edge the very same split vertices. Comparing
  // one whole segment with its rounded halves would invent a thin cell.
  const cuts=new Map<number,Set<number>>();
  parents.forEach((p,i)=>{
    if(p<0)return;
    const [a,b]=source.edges[p];
    for(const v of edges[i]){
      if(same(xy[v],source.xy[a])||same(xy[v],source.xy[b]))continue;
      if(!cuts.has(p))cuts.set(p,new Set());
      cuts.get(p)!.add(v);
    }
  });
  const directed=new Map<string,number[]>();
  for(const [p,ids] of cuts){
    const [a,b]=source.edges[p],axis={a:source.xy[a],b:source.xy[b]};
    const sorted=[...ids].sort((i,j)=>parameter(xy[i],axis)-parameter(xy[j],axis));
    directed.set(a+':'+b,sorted);
    directed.set(b+':'+a,[...sorted].reverse());
  }
  const oldRings=source.faces.map(row=>row.flatMap((a,i)=>{
    const cuts=directed.get(a+':'+row[(i+1)%row.length]);
    return [a+xy.length,...(cuts??[])];
  }));
  const rings=[...faces,...oldRings];
  const topology=buildExactModelTopology({
    geometry:{status:'ready',message:'',vertices,faces:rings},
    layers:{status:'unknown',message:''},warnings:[],
  });
  const owners=faces.map(()=>new Set<number|null>());
  walkExactCoverage(topology,{onCell(_,covered){
    let current=-1,old=-1;
    for(const f of covered){
      if(f<faces.length)current=f;
      else old=f-faces.length;
    }
    if(covered.size!==2||current<0||old<0)throw Error('手改前后原纸覆盖不一致，存在缺口或重叠。');
    owners[current].add(source.faceRegions[old]);
  }});
  return owners.map(regions=>{
    if(!regions.size)throw Error('无法确认手改纸面的原纸归属。');
    return regions.size===1?[...regions][0]:null;
  });
}

type Paper=Pick<CoMesh,'xy'|'edges'|'angles'|'assignments'|'faces'|'faceRegions'> & {parents:number[]};

// A pose angle is not evidence of a base angle. The optional FOLD array
// describes a whole base, so even one lost active segment invalidates it.
function inheritedBaseAngles(source:CoMesh,{xy,edges,parents}:Paper){
  const base=source.baseAngles;
  if(!base)return;
  const parts=base.map(()=>[] as [number,number][]);
  parents.forEach((p,i)=>{
    if(p>=0&&base[p]!==0)parts[p].push(edges[i]);
  });
  for(const [p,angle] of base.entries()){
    if(angle===0)continue;
    const [a,b]=source.edges[p],axis={a:source.xy[a],b:source.xy[b]};
    const t=(i:number)=>parameter(xy[i],axis);
    const chain=parts[p].map(([i,j])=>t(i)<t(j)?[i,j]:[j,i]).sort(([i],[j])=>t(i)-t(j));
    let end=axis.a;
    for(const [i,j] of chain){
      if(!same(end,xy[i])||!(t(i)<t(j)))return;
      end=xy[j];
    }
    if(!same(end,axis.b))return;
  }
  return parents.map(p=>p<0?0:base[p]);
}

function materialPaper(source:CoMesh,lines:CoLine[]):Paper{
  const old=meshLines(source);
  if(lines.length===old.length&&lines.every(({a,b},i)=>
    same(a,old[i].a)&&same(b,old[i].b)||same(a,old[i].b)&&same(b,old[i].a))){
    // An angle edit retains the upstream subdivision, including tiny edges
    // and collinear subsegments. Only the 2D topology is reused.
    return {
      xy:source.xy.map(p=>[...p]),edges:source.edges.map(e=>[...e]),faces:source.faces.map(f=>[...f]),
      faceRegions:[...source.faceRegions],angles:lines.map(l=>l.angle),
      assignments:lines.map((line,i)=>materialAssignment(source,i,line)),
      parents:lines.map((_,i)=>i),
    };
  }
  // Work at a power-of-two scale so the editor's absolute millimetre
  // precision floor cannot coalesce nearby vertices on a unit square.
  const scale=256,mm=([x,y]:Point):Point=>[x*scale,y*scale];
  const {graph,warnings}=buildFold({
    schemaVersion:2,name:'手改折痕',paper:{width:scale,height:scale},
    segments:lines.map((l,i)=>({id:String(i+1),a:mm(l.a),b:mm(l.b),assignment:assignment(l),angle:l.angle})),
  });
  if(warnings.length)throw Error(warnings[0]);
  if(!graph.faces_vertices?.length||graph.faces_holes?.some(row=>row.length))
    throw Error('请检查纸边是否闭合，折痕端点是否接到纸边或其它折痕。');
  // Preserve original endpoint bits at T joins and at reversed segments.
  const ends=lines.flatMap(({a,b})=>[a,b]);
  const endpoints=new BoundsIndex(ends.map(([x,y])=>[x,y,x,y]));
  const xy=graph.vertices_coords.map(([u,v]):Point=>{
    const x=u/scale,y=v/scale;
    const [i]=endpoints.query([x,y,x,y],1e-13);
    return i===undefined?[x,y]:[...ends[i]];
  });
  const faces=graph.faces_vertices.map(f=>polygonArea(f.map(v=>xy[v]))<0?f:[...f].reverse());
  const edges=graph.edges_vertices,parts=edges.map(([a,b],i)=>({
    a:xy[a],b:xy[b],border:graph.edges_assignment[i]==='B',angle:graph.edges_foldAngle[i]!,
  }));
  const parents=parentEdges(old,parts);
  return {xy,edges,faces,angles:parts.map(p=>p.angle),
    assignments:parts.map((line,i)=>materialAssignment(source,parents[i],line)),
    parents,faceRegions:materialRegions(source,xy,faces,edges,parents)};
}

/** Reconstruct a rigid endpoint from absolute CP angles. A previous 3D
 * pose, projected overlaps and saved layer order never enter the solver. */
export function rebuildManual(source:CoMesh,lines:CoLine[]):CoMesh{
  validateMesh(source);
  checkManualLines(lines);
  let paper:Paper;
  try{paper=materialPaper(source,lines);}
  catch(error){throw Error('手改图分面失败。'+(error instanceof Error?error.message:'请检查折痕交点和纸边。'));}
  const {xy,edges,faces,angles,assignments,parents,faceRegions}=paper;
  const graph:FoldGraph={vertices_coords:xy,edges_vertices:edges,faces_vertices:faces,
    edges_assignment:assignments,edges_foldAngle:angles};
  const pose=solveRigidFoldGeometry(graph,{startingFace:rigidFoldReferenceFace(graph)});
  if(pose.status!=='ready'){
    const where=pose.edge===undefined?'':`第 ${pose.edge+1} 段折痕。`;
    throw Error(where+pose.message.replaceAll('mm','（以纸宽为单位）'));
  }
  // The solver works in CP coordinates. Restore +Y up for the 3D frame,
  // leaving +Z toward the observer, with valley positive and mountain negative.
  const baseAngles=inheritedBaseAngles(source,paper);
  const mesh:CoMesh={
    xy,edges,faces,angles,assignments,faceRegions,grid:source.grid,regions:structuredClone(source.regions),
    xyz:pose.vertices.map(([x,y,z])=>[x,1-y,z]),
    ...(baseAngles?{baseAngles}:{}),
    shaping:parents.map(p=>source.shaping?.[p]??false),
  };
  validateMesh(mesh);
  if(!matchesManualLines(mesh,lines))throw Error('交点分割后无法完整对应手改折痕，请检查近邻端点和重合线。');
  return mesh;
}
