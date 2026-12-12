import ear from 'rabbit-ear';
import {buildFold,buildDiagramFold,polygonArea,parameter} from '../core/geometry';
import {solveAdaptiveFoldAngles} from '../core/adaptiveFoldAngles';
import {materialFaceInside,materialFaceRings,materialFaceEdgeRings} from '../core/materialRings';
import {materialAreaRings} from '../core/materialWeak';
import {materialOrientation} from '../core/materialTraceGeometry';
import {triangulateMaterialHoleFace} from '../core/materialHoleTriangles';
import {createMaterialTopology,hasMaterialTopology,inspectMaterialTopology} from '../core/materialTopology';
import {rigidFoldReferenceFace,solveRigidFoldGeometry,type RigidFoldPoint3,type RigidFoldTransform3D} from '../core/rigidFoldGeometry';
import type {Assignment,Doc,FoldGraph,Point,Segment} from '../core/types';
import {buildDiagramPoseFold} from './diagramFoldGeometry';
import {diagramFoldStartingFace} from './diagramFoldLink';
import type {DiagramFoldAnchor} from './diagramFoldLinkTypes';
import type {DiagramPose} from './diagramProject';
import {liftDiagramFoldMatrix,validateDiagramSpatialPose} from './diagramSpatialPose';
import {resolveStartingFace,setStartingFace} from './flatFoldSettings';
import {minimizeSeamResidual} from './diagramSeamNumerics';
import {linkedSeamAngle,seamAngleBounds,seamAxisRange,seamResultKinds,type SeamAxisLink} from './diagramSeamAngles';
export type {SeamAxisLink} from './diagramSeamAngles';

type Vec=RigidFoldPoint3;
type Side=1|-1;
type Link={from:number;to:number;edge:number;sign:Side};
export interface SeamModel {
  doc:Doc;graph:FoldGraph;owners:number[][];sides:Side[][];edgeSources:string[][];
  priorAngles:number[];initialAngles:number[];extent:number;root:number;frames:number[][];fixed?:DiagramFoldAnchor;
}
export interface SeamBank {face:number;edge:number;a:Vec;b:Vec;materialSide:Side}
export interface SeamJoin {a:Pick<SeamBank,'edge'|'face'>;b:Pick<SeamBank,'edge'|'face'>;reverse:boolean}
export interface SeamPose {faces:{face:number;rings:Vec[][]}[];banks:SeamBank[];closedAdaptiveCuts?:{edge:number;angle:number}[]}
const identity=()=>[1,0,0,0,1,0,0,0,1,0,0,0];
const matrix=(t:RigidFoldTransform3D)=>{const r=t.rotation;return [r[0],r[3],r[6],r[1],r[4],r[7],r[2],r[5],r[8],...t.translation];};
const transform=(m:number[],[x,y]:Point):Vec=>[m[0]*x+m[3]*y+m[9],m[1]*x+m[4]*y+m[10],m[2]*x+m[5]*y+m[11]];
const subtract=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const distance=(a:Vec,b:Vec)=>Math.hypot(...subtract(a,b));
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(v:Vec):Vec=>{const n=Math.hypot(...v);return [v[0]/n,v[1]/n,v[2]/n];};
const normal=(m:number[]):Vec=>[m[6],m[7],m[8]];
const tidyAngle=(a:number)=>Math.abs(a-Math.round(a/90)*90)<1e-9?Math.round(a/90)*90||0:a;

function faceSample(graph:FoldGraph,f:number):Point{
  const triangles=triangulateMaterialHoleFace(graph,f);
  const area=(t:number[])=>Math.abs(polygonArea(t.map(i=>graph.vertices_coords[i])));
  const tri=triangles.reduce((best,t)=>area(t)>area(best)?t:best);
  return tri.reduce<Point>((p,i)=>[p[0]+graph.vertices_coords[i][0]/3,p[1]+graph.vertices_coords[i][1]/3],[0,0]);
}
function priorFlatFrame(graph:FoldGraph,face:number,shown:Point[]){
  const ring=graph.faces_vertices![face],src=graph.vertices_coords;
  const a=ring[0],b=ring.reduce((best,i)=>Math.hypot(src[i][0]-src[a][0],src[i][1]-src[a][1])>Math.hypot(src[best][0]-src[a][0],src[best][1]-src[a][1])?i:best,a);
  const dx=src[b][0]-src[a][0],dy=src[b][1]-src[a][1],u=shown[b][0]-shown[a][0],v=shown[b][1]-shown[a][1],len=dx*dx+dy*dy;
  const parity=Math.sign(polygonArea(ring.map(i=>src[i]))*polygonArea(ring.map(i=>shown[i])));
  const xx=(u*dx+parity*v*dy)/len,xy=(u*dy-parity*v*dx)/len,yx=(v*dx-parity*u*dy)/len,yy=(v*dy+parity*u*dx)/len;
  const m=matrix(liftDiagramFoldMatrix([xx,yx,xy,yy,shown[a][0]-xx*src[a][0]-xy*src[a][1],shown[a][1]-yx*src[a][0]-yy*src[a][1]]));
  for(const v of materialFaceRings(graph,face).flat()){
    if(distance(transform(m,src[v]),[...shown[v],0])>Math.max(1e-8,Math.sqrt(len)*1e-8))throw Error('操作前包含已拉伸的纸面，请选用平整或立体纸张状态。');
  }
  return m;
}
function startingFrames(graph:FoldGraph,sourceIds:string[][],before?:Doc,pose?:DiagramPose){
  const faces=graph.faces_vertices!;
  if(!pose&&!before)return {frames:faces.map(identity),halfTurnBranch:()=>0};
  const source=pose?buildDiagramPoseFold(pose):buildDiagramFold(before!),prior=source.graph;
  let frames:number[][];
  if(pose?.spatial){
    validateDiagramSpatialPose(pose,true);
    frames=pose.spatial.faceTransforms.map(matrix);
  }
  else if(pose){
    if(pose.result.geometry.status!=='ready'||pose.result.geometry.vertices.length!==prior.vertices_coords.length||
      JSON.stringify(pose.result.geometry.faces)!==JSON.stringify(prior.faces_vertices))throw Error('操作前姿态的材料索引已失效。');
    frames=prior.faces_vertices!.map((_,f)=>priorFlatFrame(prior,f,pose.result.geometry.vertices));
  }
  else {
    const rigid=solveRigidFoldGeometry(prior,{edgesFoldAngle:solveAdaptiveFoldAngles(prior),startingFace:resolveStartingFace(before!,prior).face,referenceFace:rigidFoldReferenceFace(prior),preferStableHinges:true});
    if(rigid.status!=='ready')throw Error('无法确定操作前纸面的位置。'+rigid.message);
    frames=rigid.faceTransforms.map(matrix);
  }
  if(frames.length!==prior.faces_vertices?.length)throw Error('操作前纸层与折痕图无法对应。');
  const parents=faces.map((_,f)=>{
    const center=faceSample(graph,f);
    const candidates=prior.faces_vertices!.flatMap((_,i)=>materialFaceInside(prior,i,center)?[i]:[]);
    if(candidates.length===1)return candidates[0];
    if(!candidates.length)throw Error('操作前 CP 未覆盖所选纸面，无法定位切开后的部件。');
    const ids=new Set(materialFaceEdgeRings(graph,f).flat().flatMap(e=>sourceIds[e]));
    const ranked=candidates.map(i=>({i,hits:materialFaceEdgeRings(prior,i).flat().flatMap(e=>source.edgeSourceIds[e]).filter(id=>ids.has(id)).length})).sort((a,b)=>b.hits-a.hits);
    if(ranked[0].hits<=ranked[1].hits)throw Error('重叠材料的来源纸层无法区分，请保留操作前的纸面边界身份。');
    return ranked[0].i;
  });
  const priorEdges=prior.faces_vertices!.map((_,f)=>new Set(materialFaceEdgeRings(prior,f).flat()));
  function halfTurnBranch(e:number,left:number,right:number){
    const shared=Array.from(priorEdges[parents[left]]).filter(k=>priorEdges[parents[right]].has(k));
    let edge=shared.length===1?shared[0]:shared.find(k=>source.edgeSourceIds[k].some(id=>sourceIds[e].includes(id)));
    if(edge===undefined&&shared.length){
      // A redrawn or split stroke may have fresh IDs. Resolve the previous
      // segment on these same two material faces by its CP interval.
      const [p,q]=graph.edges_vertices[e].map(v=>graph.vertices_coords[v]);
      const mid:Point=[(p[0]+q[0])/2,(p[1]+q[1])/2];
      edge=shared.find(k=>{
        const [a,b]=prior.edges_vertices[k].map(v=>prior.vertices_coords[v]);
        return materialOrientation(a,b,mid)===0&&mid.every((n,i)=>n>=Math.min(a[i],b[i])&&n<=Math.max(a[i],b[i]));
      });
    }
    if(edge===undefined)return 0;
    const kind=prior.edges_assignment[edge];
    return kind==='M'?-1:kind==='V'?1:Math.sign(pose?.spatial?.measuredAngles[edge]??prior.edges_foldAngle[edge]??0);
  }
  return {frames:parents.map(f=>frames[f]),halfTurnBranch};
}

// A dangling, unfolded F mark can appear twice in the face walk. Keep its CP
// edge and ID, but remove the zero-area detour from the preview boundary.
function removeMarkDetours(graph:FoldGraph){
  graph.faces_vertices!.forEach((_,face)=>{
    const edgeRings=materialFaceEdgeRings(graph,face),edges=edgeRings.flat();
    const seen=new Set(edges);
    if(seen.size===edges.length)return;
    for(const e of edges)if(!seen.delete(e)&&graph.edges_assignment[e]!=='F')return;
    const byEnds=new Map(edges.map(e=>[[...graph.edges_vertices[e]].sort((a,b)=>a-b).join(','),e]));
    const rings=materialAreaRings(graph,face);
    const ringEdges=rings.map(ring=>ring.map((v,i)=>{
      const other=ring[(i+1)%ring.length],edge=byEnds.get([Math.min(v,other),Math.max(v,other)].join(','));
      if(edge===undefined)throw Error('已有折痕附近的纸面边界无法对应材料边。');
      return edge;
    }));
    graph.faces_vertices![face]=rings[0];graph.faces_edges![face]=ringEdges[0];
    (graph.faces_holes??=graph.faces_vertices!.map(()=>[]))[face]=rings.slice(1);
    (graph.faces_holeEdges??=graph.faces_vertices!.map(()=>[]))[face]=ringEdges.slice(1);
  });
}

function previewRoot(doc:Doc,graph:FoldGraph,fixed?:DiagramFoldAnchor,requested?:number){
  const physical=buildDiagramFold(doc).graph;
  const reference=fixed?diagramFoldStartingFace(doc,fixed,physical):requested??resolveStartingFace(doc,physical).face;
  if(!physical.faces_vertices?.[reference])throw Error('当前固定纸面没有对应的材料区域，请重新选择固定面。');
  // Indexed material has identical face IDs in both graphs, even if two
  // physical sheets have identical unfolded coordinates.
  if(hasMaterialTopology(doc))return reference;
  if(fixed){
    if(!materialFaceInside(physical,reference,fixed.point))throw Error('固定点位于纸面外或孔洞内，请在固定侧纸面内部重新指定。');
    const hit=graph.faces_vertices!.findIndex((_,f)=>materialFaceInside(graph,f,fixed.point));
    if(hit>=0)return hit;
  }
  // Existing F marks may split the fixed material face into selection areas.
  // If the fixed point lies on a mark, its adjacent pieces remain equivalent
  // until driven. The final CP must still pass the real fixed-point check.
  const face=graph.faces_vertices!.findIndex((_,i)=>{
    if(!materialFaceInside(physical,reference,faceSample(graph,i)))return false;
    if(!fixed)return true;
    return materialFaceEdgeRings(graph,i).flat().some(e=>{
      const [a,b]=graph.edges_vertices[e].map(v=>graph.vertices_coords[v]);
      return materialOrientation(a,b,fixed.point)===0&&
        fixed.point.every((v,k)=>v>=Math.min(a[k],b[k])&&v<=Math.max(a[k],b[k]));
    });
  });
  if(face===-1)throw Error('当前固定纸面没有对应的材料区域，请重新选择固定面。');
  return face;
}

export function prepareSeamAssembly(after:Doc,before?:Doc,previousPose?:DiagramPose,fixed?:DiagramFoldAnchor,rootFace?:number):SeamModel {
  // F marks can be explicitly cut or driven in this tool, so use the material
  // subdivision that includes them. The persisted step still uses its normal CP.
  const {graph,edgeSourceIds}=buildFold(after),faces=graph.faces_vertices;
  if(!faces?.length)throw Error('请先画好本步 CP 的纸边和折痕。');
  const represented=new Set(edgeSourceIds.flat());
  const omitted=after.segments.find(s=>s.assignment!=='A'&&!represented.has(s.id));
  if(omitted)throw Error('折痕 '+omitted.id+' 没有形成有效长度的材料边，请先处理退化线段。');
  if(!hasMaterialTopology(after))removeMarkDetours(graph);
  const owners=graph.edges_vertices.map(()=>[] as number[]),sides=owners.map(()=>[] as Side[]);
  faces.forEach((face,f)=>{
    const sign=Math.sign(polygonArea(face.map(v=>graph.vertices_coords[v])));
    materialFaceRings(graph,f).forEach((ring,h)=>{
      const edges=materialFaceEdgeRings(graph,f)[h];
      ring.forEach((v,k)=>{const e=edges[k];owners[e].push(f);sides[e].push((sign*(graph.edges_vertices[e][0]===v?1:-1)) as Side);});
    });
  });
  owners.forEach((row,e)=>{
    if(graph.edges_assignment[e]==='B'){
      if(row.length!==1)throw Error('CP 中有纸边没有对应唯一的材料面，请检查纸张轮廓。');
    }else if(row.length||graph.edges_assignment[e]!=='F'){
      if(row.length!==2||row[0]===row[1]||sides[e][0]===sides[e][1])
        throw Error('第 '+(e+1)+' 条折痕两侧尚未分成独立纸面，请先将端点接到纸边或折痕交点。');
    }
  });
  const root=previewRoot(after,graph,fixed,rootFace);
  const {frames,halfTurnBranch}=startingFrames(graph,edgeSourceIds,before,previousPose);
  const anchored=fixed?matrix(fixed.spatialTransform??liftDiagramFoldMatrix(fixed.matrix)):identity();
  const inverse=ear.math.invertMatrix3(frames[root]);
  if(!inverse)throw Error('操作前固定面的姿态无法对齐。');
  const registration=ear.math.multiplyMatrices3(anchored,inverse);
  frames.forEach((m,i)=>{frames[i]=i===root?anchored:ear.math.multiplyMatrices3(registration,m);});
  const points=graph.vertices_coords,origin=points[0];
  const extent=points.reduce((size,p)=>Math.max(size,Math.hypot(p[0]-origin[0],p[1]-origin[1])),1);
  const model:SeamModel={doc:after,graph,owners,sides,edgeSources:edgeSourceIds,extent,root,frames,priorAngles:[],initialAngles:[],fixed};
  model.priorAngles=owners.map((faces,e)=>{
    if(faces.length!==2)return 0;
    const measured=dihedral(model,frames,e,graph.edges_assignment[e]==='M'?-180:180);
    if(Math.abs(measured)!==180)return measured;
    // The two coincident face planes alone cannot distinguish +180 and -180.
    const branch=halfTurnBranch(e,faces[0],faces[1]);
    return branch?branch*180:measured;
  });
  model.initialAngles=graph.edges_foldAngle.map((angle,e)=>{
    if(angle!==null)return angle;
    const kind=graph.edges_assignment[e];
    if(owners[e].length!==2||!['M','V','U'].includes(kind))return 0;
    const prior=model.priorAngles[e];
    if(Math.abs(prior)===180&&kind!=='U')return kind==='M'?-180:180;
    return kind==='M'?Math.min(0,prior):kind==='V'?Math.max(0,prior):prior;
  });
  return model;
}

function dihedral(model:SeamModel,frames:number[][],e:number,branch:number){
  const index=model.sides[e].indexOf(1),left=frames[model.owners[e][index]],right=frames[model.owners[e][1-index]];
  const [a,b]=model.graph.edges_vertices[e].map(v=>transform(left,model.graph.vertices_coords[v]));
  const angle=Math.atan2(dot(normal(right),cross(normal(left),unit(subtract(b,a)))),dot(normal(left),normal(right)))*180/Math.PI;
  return Math.abs(Math.abs(angle)-180)<1e-8?(branch<0?-180:180):tidyAngle(angle);
}

function hingeForest(model:SeamModel,cutEdges:readonly number[]){
  const cuts=new Set(cutEdges),adj=model.frames.map(()=>[] as Link[]);
  const acrossCuts=model.frames.map(()=>[] as number[]);
  for(const e of cuts)if(model.owners[e]?.length!==2)throw Error('切缝只能选择两侧都有材料面的内部边。');
  model.owners.forEach(([a,b],edge)=>{
    if(b===undefined)return;
    if(cuts.has(edge)){acrossCuts[a].push(b);acrossCuts[b].push(a);return;}
    adj[a].push({from:a,to:b,edge,sign:model.sides[edge][1]});
    adj[b].push({from:b,to:a,edge,sign:model.sides[edge][0]});
  });
  const tree:Link[]=[],loops:Link[]=[],seen=new Set<number>(),used=new Set<number>();
  // Anchor a detached component on the side adjoining the previous fixed
  // region. Face numbering can otherwise pin opposite sides of one split axis.
  const roots=[model.root];
  for(const root of roots){
    if(seen.has(root))continue;
    seen.add(root);const queue=[root];
    for(const face of queue){
      for(const neighbour of acrossCuts[face])if(!seen.has(neighbour))roots.push(neighbour);
      for(const link of adj[face]){
        if(used.has(link.edge))continue;
        used.add(link.edge);
        if(seen.has(link.to))loops.push(link);
        else {seen.add(link.to);queue.push(link.to);tree.push(link);}
      }
    }
  }
  if(seen.size!==adj.length)throw Error('原 CP 含未连接固定面的独立纸片，需先明确各纸片的相对姿态。');
  return {tree,loops};
}
type Forest=ReturnType<typeof hingeForest>;
function atHinge(model:SeamModel,m:number[],link:Link,angles:readonly number[]){
  const angle=angles[link.edge];
  if(!angle)return m;
  const [a,b]=model.graph.edges_vertices[link.edge].map(v=>model.graph.vertices_coords[v]);
  const rotation=ear.math.makeMatrix3Rotate(link.sign*angle*Math.PI/180,unit([b[0]-a[0],b[1]-a[1],0]),[...a,0]);
  return ear.math.multiplyMatrices3(m,rotation);
}
function validateAngles(model:SeamModel,angles:readonly number[]){
  if(angles.length!==model.owners.length||angles.some(a=>!Number.isFinite(a)||Math.abs(a)>180))throw Error('折角幅值必须在 0° 至 180° 之间。');
  if(angles.some((a,e)=>a!==0&&model.owners[e].length!==2))throw Error('只有连接两个纸面的折痕可以转动。');
}
function checkDraft(model:SeamModel,cuts:readonly number[],angles:readonly number[],kinds:readonly string[]){
  if(kinds.length!==angles.length)throw Error('折痕类型与材料边数量不符。');
  const cutSet=new Set(cuts);
  for(const [e,kind] of kinds.entries()){
    const original=model.graph.edges_assignment[e];
    if(kind!==original&&(model.owners[e].length!==2||!['M','V'].includes(kind)))throw Error('只能更改内部折痕的山谷类型。');
    if(cutSet.has(e)&&isKnownCut(model,e)&&(kind!==original||angles[e]!==model.graph.edges_foldAngle[e]))throw Error('已知折角的切缝须保留其类型和角度。');
    if(kind==='M'&&angles[e]>0||kind==='V'&&angles[e]<0)throw Error('第 '+(e+1)+' 条折痕的折角与所选山谷类型不符。');
  }
}
function worldFrames(model:SeamModel,forest:Forest,angles:readonly number[]){
  validateAngles(model,angles);
  const frames=[...model.frames];
  for(const link of forest.tree)frames[link.to]=atHinge(model,frames[link.from],link,angles);
  return frames;
}
function loopResidual(model:SeamModel,forest:Forest,frames:number[][],angles:readonly number[]){
  const r:number[]=[];
  for(const link of forest.loops){
    const want=atHinge(model,frames[link.from],link,angles),got=frames[link.to];
    for(let k=0;k<12;k++)r.push((want[k]-got[k])/(k>=9?model.extent:1));
  }
  return r;
}
const closedLoopComponent=(value:number)=>Number.isFinite(value)&&Math.abs(value)<=1e-8;
function checkLoops(model:SeamModel,forest:Forest,frames:number[][],angles:readonly number[]){
  if(!loopResidual(model,forest,frames,angles).every(closedLoopComponent))throw Error('未切开的折痕形成闭环，当前折角不能同时达到。请增加切缝或一起调整相连的转轴。');
}
export function initializeSeamAngles(model:SeamModel,cuts:readonly number[]):number[]{
  const forest=hingeForest(model,cuts),angles=[...model.initialAngles];
  const free=angles.flatMap((_,e)=>model.graph.edges_foldAngle[e]===null&&['M','V'].includes(model.graph.edges_assignment[e])&&!cuts.includes(e)&&model.owners[e].length===2?[e]:[]);
  if(!free.length){
    checkLoops(model,forest,worldFrames(model,forest,angles),angles);
    return angles;
  }
  const residual=(x:number[])=>{
    free.forEach((e,i)=>{angles[e]=x[i];});
    return loopResidual(model,forest,worldFrames(model,forest,angles),angles);
  };
  const solved=minimizeSeamResidual(free.map(e=>angles[e]),free.map(e=>seamAngleBounds(model.graph.edges_assignment[e])),residual,r=>r.every(closedLoopComponent));
  if(!solved)throw Error('由已知折角生成三维预览时未能闭合，请调整切缝或检查本步驱动折角。');
  free.forEach((e,i)=>{angles[e]=tidyAngle(solved[i]);});
  return angles;
}
function bank(model:SeamModel,frames:number[][],edge:number,face:number):SeamBank {
  const i=model.owners[edge]?.indexOf(face);
  if(i===undefined||i<0)throw Error('对接边不属于所选纸面。');
  const [a,b]=model.graph.edges_vertices[edge].map(v=>transform(frames[face],model.graph.vertices_coords[v]));
  return {edge,face,a,b,materialSide:model.sides[edge][i]};
}
export function seamPose(model:SeamModel,cuts:readonly number[],angles:readonly number[],kinds:readonly string[]=model.graph.edges_assignment):SeamPose{
  const forest=hingeForest(model,cuts),frames=worldFrames(model,forest,angles);
  checkLoops(model,forest,frames,angles);
  return {
    faces:frames.map((m,face)=>({face,rings:materialFaceRings(model.graph,face).map(r=>r.map(v=>transform(m,model.graph.vertices_coords[v])))})),
    banks:model.owners.flatMap((faces,e)=>faces.map(f=>bank(model,frames,e,f))),
    closedAdaptiveCuts:cuts.filter(e=>!isKnownCut(model,e)&&cutRejoined(model,frames,e))
      .map(edge=>({edge,angle:recoveredCutAngle(model,frames,edge,kinds[edge],angles[edge])})),
  };
}
function validateJoins(model:SeamModel,cuts:readonly number[],joins:readonly SeamJoin[]){
  const allowed=new Set(cuts);
  for(const j of joins){
    const {a,b}=j;
    if(a.face===b.face&&a.edge===b.edge)throw Error('请选择两条不同的边界。');
    if(a.edge===b.edge&&j.reverse)throw Error('原切缝两侧必须按材料原端点接回，请取消交换端点。');
    for(const end of [a,b])if(!model.owners[end.edge]?.includes(end.face)||model.owners[end.edge].length!==1&&!allowed.has(end.edge))throw Error('对接需要选择纸边或切开后的边界。');
    const len=(e:number)=>{const [p,q]=model.graph.edges_vertices[e].map(v=>model.graph.vertices_coords[v]);return Math.hypot(p[0]-q[0],p[1]-q[1]);};
    if(Math.abs(len(a.edge)-len(b.edge))>model.extent*1e-8)throw Error('两条所选边界的长度不相等，无法整边对接。');
  }
}
function isKnownCut(model:SeamModel,e:number){
  return ['M','V','U'].includes(model.graph.edges_assignment[e])&&model.graph.edges_foldAngle[e]!==null;
}
function cutAngle(model:SeamModel,frames:number[][],edge:number,kind:string,current:number){
  return dihedral(model,frames,edge,kind==='M'?-180:kind==='V'?180:current);
}
function cutRejoined(model:SeamModel,frames:number[][],e:number){
  const [f,g]=model.owners[e],a=bank(model,frames,e,f),b=bank(model,frames,e,g);
  return Math.max(distance(a.a,b.a),distance(a.b,b.b))<=model.extent*1e-8;
}
const cutFlatTolerance=1e-6;
const sameMeasuredAngle=(a:number,b:number)=>Math.abs(a-b)<=32*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
function recoveredCutAngle(model:SeamModel,frames:number[][],e:number,kind:string,current:number){
  const measured=cutAngle(model,frames,e,kind,current);
  // A neutral edge should not change type due to the final bit of an atan2
  // round trip. A flat cut also has no resolved opposite branch inside its
  // angular tolerance; the whole sheet will still be checked before saving.
  if(sameMeasuredAngle(measured,current))return current;
  const opposite=kind==='M'&&measured>0||kind==='V'&&measured<0;
  return (opposite||kind==='F'||kind==='U')&&Math.abs(measured)<=cutFlatTolerance?0:measured;
}
function joinResidual(model:SeamModel,frames:number[][],joins:readonly SeamJoin[],kinds:readonly string[]){
  return joins.flatMap(j=>{
    const a=bank(model,frames,j.a.edge,j.a.face),b=bank(model,frames,j.b.edge,j.b.face);
    const result=[...subtract(a.a,j.reverse?b.b:b.a),...subtract(a.b,j.reverse?b.a:b.b)].map(v=>v/model.extent);
    if(a.edge===b.edge){
      const kind=kinds[a.edge],target=model.graph.edges_foldAngle[a.edge];
      if(isKnownCut(model,a.edge)){
        const error=(cutAngle(model,frames,a.edge,model.graph.edges_assignment[a.edge],target!)-target!)*Math.PI/180;
        result.push(Math.sin(error),1-Math.cos(error));
      }else if(kind==='M'||kind==='V'){
        const measured=cutAngle(model,frames,a.edge,kind,0);
        result.push(Math.abs(measured)<=cutFlatTolerance?0:(kind==='M'?Math.max(0,measured):Math.min(0,measured))*Math.PI/180);
      }
    }
    return result;
  });
}
export function solveSeamJoins(model:SeamModel,cuts:readonly number[],angles:readonly number[],axes:readonly number[],joins:readonly SeamJoin[],links:readonly SeamAxisLink[]=[],kinds:readonly string[]=model.graph.edges_assignment):number[]{
  validateJoins(model,cuts,joins);
  if(!joins.length)throw Error('请先选择要对接的两条边界。');
  validateAngles(model,angles);
  checkDraft(model,cuts,angles,kinds);
  const forest=hingeForest(model,cuts);
  const variables=new Set(axes),coupled=new Map<number,SeamAxisLink>();
  for(const link of links){
    if(link.edge===link.driver)continue;
    if(!variables.has(link.driver)||![-1,1].includes(link.sign)||coupled.has(link.edge))throw Error('纸层联动转轴的设置无效。');
    coupled.set(link.edge,link);variables.delete(link.edge);
  }
  const drivers=[...variables],allAxes=[...drivers,...coupled.keys()];
  if(allAxes.some(e=>model.owners[e]?.length!==2||cuts.includes(e)))throw Error('转轴需要选择仍连接两个纸面的折痕。');
  const groups=new Map(drivers.map(e=>[e,[] as SeamAxisLink[]]));
  for(const link of links){
    const group=groups.get(link.driver);
    if(!group)throw Error('纸层联动转轴组互相冲突。');
    if(link.edge!==link.driver)group.push(link);
  }
  const values=(x:number[],branches:readonly string[])=>{
    const result=[...angles];
    drivers.forEach((driver,i)=>{
      result[driver]=x[i];
      const delta=x[i]-angles[driver];
      for(const {edge,sign} of groups.get(driver)!)result[edge]=linkedSeamAngle(branches[edge],angles[edge],delta,sign);
    });
    return result;
  };
  const acceptable=(r:number[])=>{
    const joinSize=r.length-12*forest.loops.length;
    return r.every((v,i)=>i<joinSize?Number.isFinite(v)&&Math.abs(v)<=1e-11:closedLoopComponent(v));
  };
  function search(branches:readonly string[],seed=drivers.map(e=>angles[e]),constraints=joins){
    const ranges=drivers.map(driver=>seamAxisRange(branches,angles,driver,groups.get(driver)!));
    if(ranges.some(([lo,hi])=>lo>hi))return null;
    const start=seed.map((v,i)=>Math.min(ranges[i][1],Math.max(ranges[i][0],v)));
    const residual=(x:number[])=>{
      const target=values(x,branches),frames=worldFrames(model,forest,target);
      return [...joinResidual(model,frames,constraints,branches),...loopResidual(model,forest,frames,target)];
    };
    const solved=minimizeSeamResidual(start,ranges,residual,acceptable);
    return solved&&{solved,ranges,residual,branches};
  }
  const moving=new Set(allAxes);
  const adaptiveCuts=cuts.filter(e=>!isKnownCut(model,e));
  const pairedCuts=new Set(joins.filter(j=>j.a.edge===j.b.edge&&!isKnownCut(model,j.a.edge)).map(j=>j.a.edge));
  let candidate=search(kinds);
  if(!candidate&&pairedCuts.size){
    // A rejoined adaptive cut has a measured angle, not an independent
    // variable. First allow that measurement to change without reversing axes.
    candidate=search(kinds.map((k,e)=>pairedCuts.has(e)?'U':k));
  }
  if(!candidate&&allAxes.some(e=>kinds[e]==='M'||kinds[e]==='V')){
    const free=kinds.map((kind,e)=>moving.has(e)||pairedCuts.has(e)?'U':kind);
    candidate=search(free);
  }
  if(!candidate)throw Error('沿所选转轴未能让边界对齐。请检查两端对应方向，增加可转折痕，或先手动转动一侧再对接。');
  const measuredResult=(x:number[],branches:readonly string[])=>{
    const result=values(x,branches);
    if(!adaptiveCuts.length)return result;
    const frames=worldFrames(model,forest,result);
    for(const e of adaptiveCuts){
      if(!cutRejoined(model,frames,e))continue;
      result[e]=recoveredCutAngle(model,frames,e,kinds[e],angles[e]);
    }
    return result;
  };
  {
    const first=measuredResult(candidate.solved,candidate.branches);
    const crossed=[...allAxes,...adaptiveCuts].filter(e=>kinds[e]==='M'&&first[e]>0||kinds[e]==='V'&&first[e]<0);
    const constraints=[...joins];
    for(const e of adaptiveCuts)if(crossed.includes(e)&&!pairedCuts.has(e)){
      const [a,b]=model.owners[e];
      constraints.push({a:{edge:e,face:a},b:{edge:e,face:b},reverse:false});
    }
    // Pin every branch which already matches. For each remaining reversal,
    // try to recover the drafted direction while retaining those pins. Seed
    // from the solved magnitudes as well as the original solve above.
    const keep=kinds.slice();
    for(const e of crossed)keep[e]='U';
    for(const e of crossed){
      keep[e]=kinds[e];
      const seed=candidate.solved.map((v,i)=>keep[drivers[i]]==='M'?-Math.abs(v):keep[drivers[i]]==='V'?Math.abs(v):v);
      const restored=search(keep.slice(),seed,constraints);
      if(restored)candidate=restored;
      else keep[e]='U';
    }
  }
  const {solved,ranges,residual,branches}=candidate;
  // If a crease was split at a CP crossing, prefer its unchanged sibling's
  // exact angle over creating separate strokes for floating-point noise. Keep
  // the candidate only when every original closure and join still verifies.
  const byStroke=new Map<string,number[]>();
  const remember=(e:number,angle:number)=>{
    for(const id of model.edgeSources[e]){
      const values=byStroke.get(id)??[];
      values.push(angle);byStroke.set(id,values);
    }
  };
  angles.forEach((angle,e)=>{if(!moving.has(e))remember(e,angle);});
  const snapped=solved.map((angle,i)=>{
    const e=drivers[i];
    const existing=model.edgeSources[e].flatMap(id=>byStroke.get(id)??[]).find(v=>Math.abs(v-angle)<1e-9);
    const opposite=kinds[e]==='M'&&angle>0||kinds[e]==='V'&&angle<0;
    const value=angle===angles[e]?angle:existing??(opposite&&Math.abs(angle)<=1e-6?0:tidyAngle(angle));
    remember(e,value);
    return value;
  });
  const inRange=snapped.every((angle,i)=>angle>=ranges[i][0]&&angle<=ranges[i][1]);
  const result=measuredResult(inRange&&acceptable(residual(snapped))?snapped:solved,branches);
  const actual=seamResultKinds(kinds,angles,result);
  if(actual.some((kind,e)=>(kinds[e]==='M'||kinds[e]==='V')&&kind!==kinds[e])){
    const frames=worldFrames(model,forest,result);
    checkDraft(model,cuts,result,actual);
    checkLoops(model,forest,frames,result);
    if(joinResidual(model,frames,joins,actual).some(v=>!Number.isFinite(v)||Math.abs(v)>1e-11))throw Error('切换折痕类型后未能复核对接边。');
    // Other temporary cuts may still be open while a user joins in stages.
    // Validate the whole sheet immediately when all its cuts are back.
    if(cuts.every(e=>cutRejoined(model,frames,e)))finishSeamAssembly(model,cuts,result,joins,actual);
  }
  return result;
}

function writeAngles(model:SeamModel,angles:number[],draftKinds:readonly string[]):Doc{
  const {doc,graph}=model;
  const kinds=angles.map((angle,e):Assignment=>{
    const kind=draftKinds[e] as Assignment;
    if(kind==='F'||kind==='U'){
      if(kind==='U'&&angle===model.initialAngles[e])return kind;
      if(angle!==0)return angle<0?'M':'V';
    }
    return kind;
  });
  const bySource=new Map<string,number[]>();
  model.edgeSources.forEach((ids,e)=>ids.forEach(id=>{const row=bySource.get(id)??[];row.push(e);bySource.set(id,row);}));
  const value=(e:number)=>{
    if(kinds[e]==='B'||kinds[e]==='F'||kinds[e]==='U'&&angles[e]===0&&graph.edges_foldAngle[e]===null)return graph.edges_foldAngle[e];
    return angles[e];
  };
  const ids=new Set(doc.segments.map(s=>s.id));
  for(const item of doc.objects??[])ids.add(item.id);
  const segments=doc.segments.flatMap((s):Segment[]=>{
    const parts=bySource.get(s.id);if(!parts?.length)return [s];
    if(parts.every(e=>kinds[e]===s.assignment&&value(e)===s.angle))return [s];
    if(parts.every(e=>kinds[e]===kinds[parts[0]]&&value(e)===value(parts[0])))return [{...s,assignment:kinds[parts[0]],angle:value(parts[0])}];
    const pieces=parts.map(e=>{
      let [a,b]=graph.edges_vertices[e].map(v=>graph.vertices_coords[v]);
      if(parameter(a,s)>parameter(b,s))[a,b]=[b,a];
      return {a,b,e};
    }).sort((a,b)=>parameter(a.a,s)-parameter(b.a,s));
    return pieces.map(({a,b,e},i)=>{
      let id=s.id;if(i){id=s.id+'-seam-'+i;while(ids.has(id))id+='-';ids.add(id);}
      return {...s,id,a,b,assignment:kinds[e],angle:value(e)};
    });
  });
  if(segments.length===doc.segments.length&&segments.every((s,i)=>s===doc.segments[i]))return doc;
  const result={...doc,segments};
  if(hasMaterialTopology(doc)){
    const m=inspectMaterialTopology(doc);if(!m.ok)throw Error(m.reason);
    const g={...m.graph,edges_assignment:kinds,edges_foldAngle:angles.map((_,e)=>value(e))};
    result.metadata={...doc.metadata,materialTopology:createMaterialTopology(result,g,m.edgeSegmentIds,{startingFace:m.startingFace})};
  }
  return result;
}
export function finishSeamAssembly(model:SeamModel,cuts:readonly number[],angles:readonly number[],joins:readonly SeamJoin[],kinds:readonly string[]=model.graph.edges_assignment):Doc{
  validateJoins(model,cuts,joins);
  const forest=hingeForest(model,cuts),frames=worldFrames(model,forest,angles);
  checkDraft(model,cuts,angles,kinds);
  checkLoops(model,forest,frames,angles);
  const completed=[...angles];
  for(const e of cuts){
    if(!cutRejoined(model,frames,e))throw Error('第 '+(e+1)+' 条临时切缝仍然张开，请先将原纸两侧接回。');
    const kind=kinds[e],known=model.graph.edges_foldAngle[e];
    if(isKnownCut(model,e)){
      const measured=cutAngle(model,frames,e,kind,known!);
      if(Math.abs(Math.abs(known!-measured)-360)>1e-5&&Math.abs(known!-measured)>1e-5)throw Error('第 '+(e+1)+' 条切缝的实际折角与本步已知折角不同。请调整转轴，或将此折痕设为自适应。');
      completed[e]=known!;
    }else completed[e]=recoveredCutAngle(model,frames,e,kind,angles[e]);
  }
  const actual=seamResultKinds(kinds,angles,completed);
  if(joinResidual(model,frames,joins,actual).some(x=>!Number.isFinite(x)||Math.abs(x)>1e-8))throw Error('有一对边界尚未按目标折角对齐，请先执行对接。');
  let doc=writeAngles(model,completed,actual);
  const rebuilt=buildDiagramFold(doc).graph,indexed=hasMaterialTopology(doc);
  const materialFace=(f:number)=>{
    if(indexed)return f;
    const p=faceSample(model.graph,f);
    const id=rebuilt.faces_vertices!.findIndex((_,i)=>materialFaceInside(rebuilt,i,p));
    if(id<0)throw Error('写回后的 CP 无法对应原来的材料面。');
    return id;
  };
  const root=model.fixed?diagramFoldStartingFace(doc,model.fixed,rebuilt):materialFace(model.root);
  if(!model.fixed&&resolveStartingFace(doc,rebuilt).face!==root)doc=setStartingFace(doc,root,rebuilt);
  const complete=solveRigidFoldGeometry(rebuilt,{startingFace:root,referenceFace:rigidFoldReferenceFace(rebuilt),
    edgesFoldAngle:rebuilt.edges_foldAngle.map(a=>a??0),preferStableHinges:true,
    fixedFaceTransform:model.fixed&&(model.fixed.spatialTransform??liftDiagramFoldMatrix(model.fixed.matrix))});
  if(complete.status!=='ready')throw Error('完整纸面校验失败。'+complete.message);
  // Verify the geometry written to the ordinary CP, including transformed F
  // marks and strokes split into multiple angle intervals. An indexed sheet
  // can have distinct vertices at coincident CP coordinates.
  const points=new Map(rebuilt.vertices_coords.map((p,i)=>[p.join(','),complete.vertices[i]]));
  for(const [f,frame] of frames.entries()){
    let rebuiltFrame:number[]|undefined;
    for(const v of materialFaceRings(model.graph,f).flat()){
      const cp=model.graph.vertices_coords[v];
      const saved=indexed?complete.vertices[v]:points.get(cp.join(','));
      let position=saved;
      if(!position){
        // Splitting an authored stroke can re-evaluate a CP intersection with
        // tiny floating-point roundoff; use its verified containing rigid face.
        rebuiltFrame??=matrix(complete.faceTransforms[materialFace(f)]);
        position=transform(rebuiltFrame,cp);
      }
      if(distance(transform(frame,cp),position)>complete.diagnostics.positionToleranceMm)
        throw Error('写回后的完整纸张与当前三维预览不一致，请检查固定面和切缝。');
    }
  }
  return doc;
}
