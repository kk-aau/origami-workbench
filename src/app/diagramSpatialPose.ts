import {buildSpatialPlaneUnions,projectedUnionRegions,planeUnionOrder,type UnionOrder} from './diagramSpatialPlaneUnion';
import {sharedFoldPositions} from './diagramSharedFoldPositions';
import {calibrateSpatialFlatHinges} from './diagramSpatialFlatCalibration';
import {memoDiagramOpen} from '../core/diagramOpenMemo';
import {spatialCellDepths,refineSeparatedSpatialDepth,planSpatialRegionDepths,SpatialDepth} from './diagramSpatialRegionDepth';
import {solveAdaptiveFoldAngles} from '../core/adaptiveFoldAngles';
import {buildDiagramFold,polygonArea} from '../core/geometry';
import type {Doc,FoldGraph,FlatFoldResult,Point,Segment} from '../core/types';
import {solveRigidFoldGeometry,rigidFoldReferenceFace,applyRigidFoldTransform,type RigidFoldTransform3D,type RigidFoldPoint3} from '../core/rigidFoldGeometry';
import {recomputeFlatLayers} from '../core/flatFold';
import {collinearProjectedFace,spatialOverlapRegions} from './modelOverlapRegions';
import type {DiagramPose} from './diagramProject';
import type {DiagramFoldAnchor,DiagramFoldMatrix} from './diagramFoldLinkTypes';
import {solveSpatialLayerContacts,solveSpatialLayerContactsUsing,solveSpatialLayerContactsAsync,spatialContactGeometry,type RestoreContactGroup,type SpatialLayerRequest} from './diagramSpatialLayerSolver';
import {spatialDiagnosticError,findDiagramSpatialCycle,getDiagramSpatialDiagnostic,type DiagramSpatialDiagnostic} from './diagramSpatialDiagnostic';
import {contactGroupGraph} from '../core/contactIslands';
import {projectCertifiedEdgeOnGroups} from './diagramSpatialEdgeOnProof';

export interface DiagramSpatialPose {
  version:1;vertices:RigidFoldPoint3[];faceTransforms:RigidFoldTransform3D[];
  measuredAngles:(number|null)[];camera:{yaw:number;elevation:number;frame?:RigidFoldTransform3D;rotation?:number[];pivot?:RigidFoldPoint3;offset?:RigidFoldPoint3};
  /** Construction frame for new poses. Legacy poses reconstruct directly from the fixed face. */
  referenceFace?:number;
  /** Rebuild the calibrated shared mesh from the CP when restoring a saved pose. */
  flatHingeCalibration?:1|2;
  /** Material-side preferences; imported values must be solved again. */
  layerContacts?:ContactOrders;layerConstraints?:ContactOrders;
}
export const DEFAULT_DIAGRAM_SPATIAL_CAMERA:DiagramSpatialPose['camera']={yaw:0,elevation:0};
export const hasSpatialFoldAngles=(doc:Doc)=>doc.segments.some(s=>(s.assignment==='M'||s.assignment==='V')&&(s.angle===null||typeof s.angle==='number'&&Math.abs(s.angle)!==180));
/** Zero angles still need the angle-aware solver, but do not enable a spatial view. */
export const hasNonFlatFoldAngles=(doc:Doc)=>doc.segments.some(s=>(s.assignment==='M'||s.assignment==='V')&&(s.angle===null||typeof s.angle==='number'&&Math.abs(s.angle)>0&&Math.abs(s.angle)<180));
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const vector=(p:unknown,n:number,limit=1e6):p is number[]=>Array.isArray(p)&&p.length===n&&p.every(v=>finite(v)&&Math.abs(v)<=limit);
function checkCamera(camera:DiagramSpatialPose['camera']){
  if(!camera||!finite(camera.yaw)||!finite(camera.elevation)||Math.abs(camera.yaw)>360||Math.abs(camera.elevation)>360)throw Error('空间视角必须包含有限的旋转角和俯仰角。');
  if(camera.frame)checkTransform(camera.frame);
  if(camera.rotation)checkTransform({rotation:camera.rotation,translation:[0,0,0]});
  if(camera.pivot&&!vector(camera.pivot,3)||camera.offset&&!vector(camera.offset,3))throw Error('视角旋转中心无效。');
}
function cameraTrig(degrees:number):[number,number]{
  if(degrees%90===0){
    const turns=(degrees/90+4)%4;
    return [[1,0,-1,0][turns],[0,1,0,-1][turns]];
  }
  const radians=degrees*Math.PI/180;
  return [Math.cos(radians),Math.sin(radians)];
}
export function projectDiagramSpatialPoint(p:readonly number[],camera=DEFAULT_DIAGRAM_SPATIAL_CAMERA):[number,number,number]{
  checkCamera(camera);if(!vector(p,3))throw Error('空间投影顶点无效。');
  if(camera.frame){const {rotation:r,translation:t}=camera.frame,q=p.map((v,k)=>v-t[k]);p=[r[0]*q[0]+r[3]*q[1]+r[6]*q[2],r[1]*q[0]+r[4]*q[1]+r[7]*q[2],r[2]*q[0]+r[5]*q[1]+r[8]*q[2]];}
  if(camera.rotation){const r=camera.rotation,q=p.map((v,k)=>v-(camera.pivot?.[k]??0));return [0,1,2].map(i=>r[i*3]*q[0]+r[i*3+1]*q[1]+r[i*3+2]*q[2]+(camera.offset?.[i]??0)) as [number,number,number];}
  const [c,s]=cameraTrig(camera.yaw),[ce,se]=cameraTrig(camera.elevation);
  return [c*p[0]+s*p[1],(-s*p[0]+c*p[1])*ce-p[2]*se,(-s*p[0]+c*p[1])*se+p[2]*ce];
}
function checkTransform(t:RigidFoldTransform3D){
  if(!t||!vector(t.rotation,9,1+1e-8)||!vector(t.translation,3))throw Error('空间纸面变换必须是有限的行优先 3×3 旋转矩阵与三维平移。');
  const r=t.rotation;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(Math.abs(r[i]*r[j]+r[i+3]*r[j+3]+r[i+6]*r[j+6]-(i===j?1:0))>1e-8)throw Error('空间纸面变换包含缩放或剪切。');
  const det=r[0]*(r[4]*r[8]-r[5]*r[7])-r[1]*(r[3]*r[8]-r[5]*r[6])+r[2]*(r[3]*r[7]-r[4]*r[6]);
  if(Math.abs(det-1)>1e-8)throw Error('空间纸面变换不是保持材料方向的三维旋转。');
}
export function spatialFaceMatrix(spatial:DiagramSpatialPose,face:number):DiagramFoldMatrix {
  const t=spatial.faceTransforms[face];checkTransform(t);
  const {o,x,y}=projectedFaceBasis(t,spatial.camera);
  return [x[0],x[1],y[0],y[1],o[0],o[1]];
}
function projectedFaceBasis(t:RigidFoldTransform3D,camera:DiagramSpatialPose['camera']){
  // Basis vectors are directions. Subtracting two translated projected
  // points loses the small components that distinguish an edge-on face.
  const directions={...camera,pivot:undefined,offset:undefined,frame:camera.frame&&{...camera.frame,translation:[0,0,0] as RigidFoldPoint3}};
  const r=t.rotation;
  return {o:projectDiagramSpatialPoint(t.translation,camera),
    x:projectDiagramSpatialPoint([r[0],r[3],r[6]],directions),
    y:projectDiagramSpatialPoint([r[1],r[4],r[7]],directions)};
}
export function liftDiagramFoldMatrix(m:DiagramFoldMatrix):RigidFoldTransform3D {
  if(!vector(m,6))throw Error('原固定纸面二维变换无效。');
  const [a,b,c,d,x,y]=m,t={rotation:[a,c,0,b,d,0,0,0,a*d-b*c],translation:[x,y,0] as RigidFoldPoint3};checkTransform(t);return t;
}
function screenVertices(spatial:DiagramSpatialPose):Point[]{
  return spatial.vertices.map(p=>{const [x,y]=projectDiagramSpatialPoint(p,spatial.camera);return [x,y];});
}
function applySpatialProjection(spatial:DiagramSpatialPose,result:FlatFoldResult){
  const graph=result.geometry.graph!,vertices=screenVertices(spatial);
  const certified=projectCertifiedEdgeOnGroups(graph,spatial,vertices,result.geometry.startingFace??0);
  result.geometry.vertices=vertices;graph.vertices_coords=vertices;
  graph.zhezhi_spatialEdgeOnFaces=depthPlanes(spatial,result,new Set(certified)).flatMap((plane,f)=>plane?[]:[f]);
}
export function depthPlanes(spatial:DiagramSpatialPose,result:FlatFoldResult,certified?:Set<number>){
  const graph=result.geometry.graph;
  if(!certified&&graph&&Array.isArray(graph.zhezhi_spatialEdgeOnFaces)&&graph.zhezhi_spatialEdgeOnFaces.length){
    certified=new Set(projectCertifiedEdgeOnGroups(graph,spatial,screenVertices(spatial),result.geometry.startingFace??0));
  }
  return spatial.faceTransforms.map((t,f)=>{
    const {o,x,y}=projectedFaceBasis(t,spatial.camera),d=x[0]*y[1]-x[1]*y[0];
    // Angular roundoff alone cannot decide the coverage of a long, narrow
    // panel. Its projected boundary must also fit on a line in this view.
    if((Math.abs(d)<Number.EPSILON*64||certified?.has(f))&&collinearProjectedFace(result,f))return null;
    if(!d)throw Error('侧立纸面的投影顶点与刚性姿态不一致，请重新计算。');
    const a=(x[2]*y[1]-y[2]*x[1])/d,b=(y[2]*x[0]-x[2]*y[0])/d;
    return {origin:o,a,b,normalSign:Math.sign(d),condition:1+Math.abs(a)+Math.abs(b)};
  });
}
function completeRegions(result:FlatFoldResult){
  const regions=spatialOverlapRegions(result);
  if(regions.omittedThinRegions)throw Error('空间纸面投影存在低于当前坐标精度的区域，未省略纸面；请调整视角。');
  return regions;
}

// A live verified pose retains its full value binding independently of the
// optional shared cache. Weak keys never keep old projects alive. The binding
// is rechecked on every use, so mutating a pose cannot reuse stale evidence.
type ContactOrders=NonNullable<FlatFoldResult['layers']['faceOrders']>;
const liveSpatialProofs=new WeakMap<DiagramSpatialPose,{key:string;layers:FlatFoldResult['layers'];contacts:ContactOrders}>();
// The bounded value cache only accelerates project structuredClone operations.
// Files cannot supply proof; history restoration rebuilds it in order, even
// when a single binding exceeds the shared cache's entire byte budget.
const spatialProofs=new Map<string,{layers:FlatFoldResult['layers'];contacts:ContactOrders;bytes:number}>();let proofBytes=0;
function proofKey(source:FoldGraph,spatial:DiagramSpatialPose,result:FlatFoldResult){return JSON.stringify([source,spatial,result.geometry.vertices,result.geometry.faces,result.geometry.startingFace??0,result.layers.faceOrders??null,result.layers.faceOrder??null]);}
function remember(source:FoldGraph,spatial:DiagramSpatialPose,result:FlatFoldResult,contacts:ContactOrders=[]){
  const key=proofKey(source,spatial,result),layers=structuredClone(result.layers),bytes=2*(key.length+JSON.stringify(layers).length+JSON.stringify(contacts).length);
  contacts=structuredClone(contacts);liveSpatialProofs.set(spatial,{key,layers,contacts});
  const prior=spatialProofs.get(key);if(prior){proofBytes-=prior.bytes;spatialProofs.delete(key);}
  const visiblePairs=new Set((layers.faceOrders??[]).map(([a,b])=>[a,b].sort((x,y)=>x-y).join(':')));
  // An edge-on value can look identical under different valid contact histories.
  // Keep its hidden evidence on this verified object only; a clone must rebuild
  // chronology instead of borrowing another history through the value cache.
  if(bytes>8_000_000||contacts.some(([a,b])=>!visiblePairs.has([a,b].sort((x,y)=>x-y).join(':'))))return;
  spatialProofs.set(key,{layers,contacts,bytes});proofBytes+=bytes;
  while(spatialProofs.size>16||proofBytes>8_000_000){const oldest=spatialProofs.keys().next().value!;proofBytes-=spatialProofs.get(oldest)!.bytes;spatialProofs.delete(oldest);}
}
function materialGraphMatches(source:FoldGraph,result:FlatFoldResult){
  const graph=result.geometry.graph;
  if(!graph||!same(result.geometry.faces,source.faces_vertices)||!same(graph.vertices_coords,result.geometry.vertices))throw Error('空间姿态的显示面与材料面身份不一致。');
  for(const key of ['edges_vertices','edges_assignment','edges_foldAngle','faces_vertices','faces_edges','edges_faces','faces_holes','faces_holeEdges','zhezhi_flatCreases'])if(!same(graph[key]??null,source[key]??null))throw Error('空间姿态材料字段 '+key+' 与来源 CP 不一致。');
}
function validatedSpatialGeometry(pose:DiagramPose){
  return memoDiagramOpen('spatial-geometry',()=>[pose.sourceDoc,pose.spatial,pose.result.geometry],()=>checkSpatialGeometry(pose));
}
function checkSpatialGeometry(pose:DiagramPose){
  const s=pose.spatial;if(!s)throw Error('缺少真实空间姿态。');
  const graph=buildDiagramFold(pose.sourceDoc).graph;materialGraphMatches(graph,pose.result);
  const root=pose.result.geometry.startingFace??0;
  const angles=s.flatHingeCalibration?solveAdaptiveFoldAngles(graph):graph.edges_foldAngle.map((a,e)=>a===null&&['M','V'].includes(graph.edges_assignment[e])?s.measuredAngles[e]:a);
  const check=solveRigidFoldGeometry(graph,{startingFace:root,fixedFaceTransform:s.faceTransforms[root],referenceFace:s.referenceFace,preferStableHinges:s.referenceFace!==undefined,edgesFoldAngle:angles});
  if(check.status!=='ready')throw Error(check.message);
  const tolerance=check.diagnostics.positionToleranceMm*4;
  if(s.vertices.length!==check.vertices.length||check.vertices.some((p,i)=>Math.hypot(...p.map((v,k)=>v-s.vertices[i][k]))>tolerance))throw Error('保存的空间姿态与 CP 折角不一致，请重新计算。');
  if(s.measuredAngles.length!==check.measuredAngles.length||s.measuredAngles.some((a,i)=>a===null?check.measuredAngles[i]!==null:check.measuredAngles[i]===null||Math.abs(a-check.measuredAngles[i]!)>1e-5))throw Error('空间姿态的实际折角记录无效。');
  for(let f=0;f<s.faceTransforms.length;f++){
    const a=s.faceTransforms[f],b=check.faceTransforms[f];
    if(a.rotation.some((v,k)=>Math.abs(v-b.rotation[k])>1e-8)||a.translation.some((v,k)=>Math.abs(v-b.translation[k])>tolerance))throw Error('空间纸面变换与实际姿态不一致。');
  }
  if(s.vertices.some((p,i)=>{const q=projectDiagramSpatialPoint(p,s.camera),shown=pose.result.geometry.vertices[i];return Math.hypot(q[0]-shown[0],q[1]-shown[1])>tolerance;}))throw Error('空间姿态投影与主图不一致。');
  if(!s.flatHingeCalibration)return {graph,check};
  const raw={...s,vertices:sharedFoldPositions(graph,check.vertices,check.faceTransforms,check.measuredAngles),faceTransforms:check.faceTransforms,measuredAngles:check.measuredAngles};
  const calibration=calibrateSpatialFlatHinges(graph,raw,root,s.flatHingeCalibration);
  if(!calibration)throw Error('无法根据来源 CP 和折角重建已保存的平折校准，请重新计算本步。');
  // A valid rigid solve only locates the material approximately. A calibration
  // marker must describe this specific, independently reconstructed mesh.
  // Allow floating-point roundoff at the coordinate's scale, capped by the
  // physical correction budget even for translated models.
  const agrees=(value:number,expected:number)=>Math.abs(value-expected)<=Math.min(1e-10,32*Number.EPSILON*Math.max(1,Math.abs(expected)));
  const agreesVector=(saved:readonly number[],expected:readonly number[])=>saved.every((n,k)=>agrees(n,expected[k]));
  if(s.vertices.some((p,i)=>!agreesVector(p,calibration.vertices[i]))||
    s.faceTransforms.some((t,f)=>!agreesVector(t.rotation,calibration.faceTransforms[f].rotation)||!agreesVector(t.translation,calibration.faceTransforms[f].translation))||
    s.measuredAngles.some((angle,e)=>angle!==null&&!agrees(angle,check.measuredAngles[e]!)))throw Error('保存的平折校准网格或折角与来源 CP 复算结果不一致，请重新计算本步。');
  const rebuilt={...raw,vertices:calibration.vertices,faceTransforms:calibration.faceTransforms};
  const projected=screenVertices(rebuilt);
  projectCertifiedEdgeOnGroups(graph,rebuilt,projected,root);
  if(pose.result.geometry.vertices.some((p,i)=>!agreesVector(p,projected[i])))throw Error('已校准纸面的显示投影与来源 CP 复算结果不一致，请重新计算本步。');
  return {graph,check,calibration};
}
export function validateDiagramSpatialPose(pose:DiagramPose,full=false):void {
  const s=pose.spatial;if(s===undefined)return;
  if(!s||s.version!==1||!Array.isArray(s.vertices)||s.vertices.length!==pose.result.geometry.vertices.length||s.vertices.some(p=>!vector(p,3))||!Array.isArray(s.faceTransforms)||s.faceTransforms.length!==pose.result.geometry.faces.length||!Array.isArray(s.measuredAngles)||s.measuredAngles.some(a=>a!==null&&(!finite(a)||Math.abs(a)>180)))throw Error('空间折叠姿态数据无效。');
  checkCamera(s.camera);s.faceTransforms.forEach(checkTransform);
  if(s.referenceFace!==undefined&&(!Number.isSafeInteger(s.referenceFace)||s.referenceFace<0||s.referenceFace>=s.faceTransforms.length))throw Error('空间姿态的计算基面无效。');
  if(s.flatHingeCalibration!==undefined&&s.flatHingeCalibration!==1&&s.flatHingeCalibration!==2)throw Error('无法识别此空间姿态的平折校准版本。');
  for(const rows of [s.layerContacts,s.layerConstraints])if(rows!==undefined&&(!Array.isArray(rows)||rows.some(row=>!Array.isArray(row)||row.length!==3||row[0]===row[1]||row.slice(0,2).some(f=>!Number.isSafeInteger(f)||f<0||f>=s.faceTransforms.length)||Math.abs(row[2])!==1)))throw Error('保存的立体纸层关系无效。');
  if(pose.result.geometry.vertices.some(p=>!vector(p,2)))throw Error('空间姿态的二维投影数据无效。');
  if(full)validatedSpatialGeometry(pose);
}

function flatPreviousLayers(previous:DiagramPose,graph:FoldGraph){
  materialGraphMatches(graph,previous.result);
  const root=previous.result.geometry.startingFace??0,face=graph.faces_vertices?.[root];
  if(!face)throw Error('前一步固定纸面无效。');
  const original=graph.vertices_coords,shown=previous.result.geometry.vertices,a=face[0];let b=face[1];
  for(const v of face)if(Math.hypot(original[v][0]-original[a][0],original[v][1]-original[a][1])>Math.hypot(original[b][0]-original[a][0],original[b][1]-original[a][1]))b=v;
  const length=Math.hypot(original[b][0]-original[a][0],original[b][1]-original[a][1]),u:Point=[(original[b][0]-original[a][0])/length,(original[b][1]-original[a][1])/length],v:Point=[(shown[b][0]-shown[a][0])/length,(shown[b][1]-shown[a][1])/length],parity=Math.sign(polygonArea(face.map(i=>original[i]))*polygonArea(face.map(i=>shown[i])));
  const xx=v[0]*u[0]+parity*v[1]*u[1],xy=v[0]*u[1]-parity*v[1]*u[0],yx=v[1]*u[0]-parity*v[0]*u[1],yy=v[1]*u[1]+parity*v[0]*u[0],fixed=liftDiagramFoldMatrix([xx,yx,xy,yy,shown[a][0]-xx*original[a][0]-xy*original[a][1],shown[a][1]-yx*original[a][0]-yy*original[a][1]]);
  const rigid=solveRigidFoldGeometry(graph,{startingFace:root,fixedFaceTransform:fixed});
  if(rigid.status!=='ready'||rigid.vertices.some((p,i)=>Math.hypot(p[0]-shown[i][0],p[1]-shown[i][1],p[2])>rigid.diagnostics.positionToleranceMm*4))throw Error('前一步不是与来源 CP 一致的刚性平折姿态，不能继承纸层。');
  const index=previous.layerSolutionIndex??previous.result.layers.solutionIndex??0;
  if(!Number.isSafeInteger(index)||index<0)throw Error('前一步纸层候选编号无效。');
  // Re-solve against verified geometry, without trusting the saved faceOrder.
  const rebuilt=recomputeFlatLayers(previous.result,{solutionIndex:index});
  if(rebuilt.layers.status!=='solved')throw Error('前一步纸层尚未重新确认：'+rebuilt.layers.message);
  return rebuilt.layers;
}
function previousLayers(previous:DiagramPose,graph:FoldGraph,geometryChecked=false){
  if(!previous.spatial)return flatPreviousLayers(previous,graph);
  if(!geometryChecked)validateDiagramSpatialPose(previous,true);
  const key=proofKey(graph,previous.spatial,previous.result),live=liveSpatialProofs.get(previous.spatial);
  if(live?.key===key)return structuredClone(live.layers);
  const proof=spatialProofs.get(key);
  if(proof){liveSpatialProofs.set(previous.spatial,{key,layers:proof.layers,contacts:proof.contacts});return structuredClone(proof.layers);}
  // Strict depth can be rebuilt alone. Coplanar ancestry must be restored first.
  return spatialLayers(previous.result,previous.spatial,graph);
}
function previousContacts(previous:DiagramPose,graph:FoldGraph):ContactOrders {
  previousLayers(previous,graph);
  return previous.spatial?liveSpatialProofs.get(previous.spatial)?.contacts??[]:[];
}
/** Camera-independent, geometrically checked touching material banks. */
export function diagramSpatialContactOrders(pose:DiagramPose,history:readonly DiagramPose[]=[]):ContactOrders {
 if(!pose.spatial)return [];
 const source=buildDiagramFold(pose.sourceDoc).graph;
 const hasProof=(item:DiagramPose,graph:FoldGraph)=>{
   if(!item.spatial)return false;
   const key=proofKey(graph,item.spatial,item.result);
   return liveSpatialProofs.get(item.spatial)?.key===key||spatialProofs.has(key);
 };
 if(!history.length||hasProof(pose,source))return structuredClone(previousContacts(pose,source));
 // A detached snapshot may have lost its run-time contact proof. Stop at the
 // closest verified pose or flat CP, then restore only its spatial successors.
 let i=history.length-1;
 while(i>=0){
   const previous=history[i];
   if(!previous.spatial||hasProof(previous,buildDiagramFold(previous.sourceDoc).graph))break;
   i--;
 }
 let previous=i>=0?history[i]:undefined;
 for(const item of history.slice(i+1)){
   const copy=structuredClone(item);
   restoreDiagramSpatialLayers(copy,previous);
   previous=copy;
 }
 const current=structuredClone(pose);
 restoreDiagramSpatialLayers(current,previous);
 return structuredClone(previousContacts(current,source));
}
/** An internal unchanged snapshot copy can retain its originating live proof.
 * JSON and arbitrary structured clones still have to rebuild their ancestry. */
export function cloneDiagramPoseWithSpatialProof(pose:DiagramPose):DiagramPose {
  const copy=structuredClone(pose),proof=pose.spatial&&liveSpatialProofs.get(pose.spatial);
  if(proof){
    const source=buildDiagramFold(pose.sourceDoc).graph;
    if(proof.key===proofKey(source,pose.spatial!,pose.result))remember(source,copy.spatial!,copy.result,proof.contacts);
  }
  return copy;
}
/** Whole CP-region coverage prevents child vertices from concealing a bridge
 * across a concave parent or a hole. */
export function diagramMaterialParentFaces(source:FoldGraph,old:FoldGraph,scope:'solver'|'preview'='solver'):number[]{
  // Both material graphs are rebuilt from the CP. An angle-only change can
  // reuse the identical face IDs, including each face's hole boundaries.
  if(same(source.vertices_coords,old.vertices_coords)&&same(source.faces_vertices,old.faces_vertices)&&same(source.faces_holes??[],old.faces_holes??[])){
    return source.faces_vertices!.map((_,face)=>face);
  }
  const offset=source.vertices_coords.length,count=source.faces_vertices!.length,vertices=[...source.vertices_coords,...old.vertices_coords],faces=[...source.faces_vertices!,...old.faces_vertices!.map(r=>r.map(v=>v+offset))],holes=[...source.faces_vertices!.map((_,f)=>source.faces_holes?.[f]??[]),...old.faces_vertices!.map((_,f)=>(old.faces_holes?.[f]??[]).map(r=>r.map(v=>v+offset)))];
  const graph:FoldGraph={vertices_coords:vertices,faces_vertices:faces,faces_holes:holes,edges_vertices:[],edges_assignment:[],edges_foldAngle:[]};
  const result:FlatFoldResult={geometry:{status:'ready',message:'',vertices,faces,graph},layers:{status:'unknown',message:''},warnings:[]},parents=Array.from({length:count},()=>new Set<number>());
  const regions=scope==='solver'?completeRegions(result):spatialOverlapRegions(result);
  if(regions.omittedThinRegions)return parents.map(()=>-1);
  for(const cell of regions.cells)for(const f of cell.faces.filter(f=>f<count)){
    const covered=cell.faces.filter(f=>f>=count).map(f=>f-count);
    if(covered.length!==1)parents[f].add(-1);else parents[f].add(covered[0]);
  }
  return parents.map(p=>p.size===1?[...p][0]:-1);
}

/** Tests affine depth over every actual overlap region. An interior sign
 * crossing proves intersection, but this is not full collision/path certification. */
interface SpatialInheritance {graph:FoldGraph;parents:number[];orders:ContactOrders}
function prepareSpatialLayers(result:FlatFoldResult,spatial:DiagramSpatialPose,source:FoldGraph,previous?:DiagramPose,prepared?:SpatialInheritance,chosen?:ContactOrders){
  if(previous?.spatial&&!prepared)validateDiagramSpatialPose(previous,true);
  const planes=depthPlanes(spatial,result),faces=result.geometry.faces,vertices=result.geometry.vertices,relations=new Map<number,[number,number]>();
  const diagnostic=(kind:DiagramSpatialDiagnostic['kind'],message:string,faceIds:number[],polygon?:Point[],cycle?:number[])=>{
    // Build the two material footprints only on failure. A projected overlap
    // cell itself is not a world-space collision polygon.
    return spatialDiagnosticError(source,spatial,{kind,message,faceIds,...(cycle?{cycle}:{}),...(polygon?{region:[...new Set(faceIds)].map(faceId=>{
      const m=spatialFaceMatrix(spatial,faceId),det=m[0]*m[3]-m[1]*m[2];
      const verticesCP=polygon.map(([x,y]):Point=>[(m[3]*(x-m[4])-m[2]*(y-m[5]))/det,(-m[1]*(x-m[4])+m[0]*(y-m[5]))/det]);
      return {faceId,verticesCP,vertices3D:verticesCP.map(p=>applyRigidFoldTransform(spatial.faceTransforms[faceId],p))};
    })}:{})});
  };
  const screenNormals=faces.map(face=>Math.sign(polygonArea(face.map(v=>vertices[v]))));
  const pairKey=(a:number,b:number)=>Math.min(a,b)*faces.length+Math.max(a,b);
  // A real fully folded hinge determines its two material banks even when
  // those banks were edge-on in the predecessor camera. Rebuild this local
  // contact from the verified angle and assignment, never a saved screen rank.
  const adjacent=new Map<number,number>();
  source.edges_faces?.forEach((banks,e)=>{
    const angle=spatial.measuredAngles[e],kind=source.edges_assignment[e];
    if(banks.length!==2||typeof angle!=='number'||Math.abs(Math.abs(angle)-180)>1e-7||!['M','V'].includes(kind))return;
    const [a,b]=banks,normal=screenNormals[a];if(!normal)return;
    const sign=(kind==='M'?1:-1)*normal;
    adjacent.set(a*faces.length+b,sign);adjacent.set(b*faces.length+a,-sign);
  });
  let inheritance:SpatialInheritance|undefined=prepared;
  const inheritedSource=()=>{
    if(!previous)return undefined;
    if(!inheritance){
      const graph=buildDiagramFold(previous.sourceDoc).graph;
      const layers=previousLayers(previous,graph,true);
      // For sheets that close together in this step, their previous visible
      // side is a preference. The current material overlap is checked before
      // this lookup and the contact solver still validates the new order.
      const hidden=previous.spatial?liveSpatialProofs.get(previous.spatial)!.contacts:[];
      const orders=[...(layers.faceOrders??[]),...hidden];
      inheritance={graph,parents:diagramMaterialParentFaces(source,graph),orders};
    }
    return inheritance;
  };
  const materialNormals=(graph:FoldGraph)=>graph.faces_vertices!.map(face=>Math.sign(polygonArea(face.map(v=>graph.vertices_coords[v]))));
  const normals=materialNormals(source);
  let priorIndex:Map<number,ContactOrders[number]>|undefined,priorNormals:number[]=[];
  const inheritedRow=(a:number,b:number)=>{
    const origin=inheritedSource();if(!origin)return;
    const {parents,graph,orders}=origin,pa=parents[a],pb=parents[b];
    if(pa<0||pb<0||pa===pb)return;
    const n=graph.faces_vertices!.length;
    if(!priorIndex){
      priorIndex=new Map();priorNormals=materialNormals(graph);
      for(const row of orders){
        const key=Math.min(row[0],row[1])*n+Math.max(row[0],row[1]);
        if(!priorIndex.has(key))priorIndex.set(key,row);
      }
    }
    return priorIndex.get(Math.min(pa,pb)*n+Math.max(pa,pb));
  };
  const inherited=(a:number,b:number)=>{
    const row=inheritedRow(a,b);if(!row)return 0;
    const forward=row[0]===inheritance!.parents[a],child=forward?b:a,parent=row[1];
    return (forward?1:-1)*row[2]*screenNormals[child]*normals[child]*priorNormals[parent];
  };
  // A new fold can reorder touching stacks. Previous relations are preferences,
  // not certificates for the new geometry: solve each actual coplanar group
  // against its current hinges before combining contacts with strict depth.
  // Camera-only projections already carry verified contacts and need no solve.
  let contactArgs:Parameters<typeof solveSpatialLayerContacts>|undefined;
  if(previous&&!prepared&&!chosen){
    contactArgs=[source,spatial,[],undefined,result,true,(a,b)=>{
      const row=inheritedRow(a,b);if(!row)return;
      const forward=row[0]===inheritance!.parents[a],second=forward?b:a;
      const sign=row[2]*normals[second]*priorNormals[row[1]];
      if(forward)return [a,b,sign];
      if(screenNormals[a]&&screenNormals[b])return [a,b,-sign*screenNormals[a]*screenNormals[b]];
      return [b,a,sign];
    }];
  }else if(!chosen&&(spatial.layerContacts?.length||spatial.layerConstraints?.length)){
    contactArgs=[source,spatial,[]];
  }
  let magnitude=1;for(const p of spatial.vertices)for(const n of p)magnitude=Math.max(magnitude,Math.abs(n));
  const roundoff=magnitude*Number.EPSILON*512;
  const material=spatialContactGeometry(source,spatial);
  const unions=buildSpatialPlaneUnions(source,spatial,planes,(a,b)=>material.coplanar(a,b)&&material.coplanar(b,a));
  const pairOverlap=new Map<number,boolean|undefined>();
  function coplanarOverlap(a:number,b:number){
    const key=pairKey(a,b);
    if(!pairOverlap.has(key)){
      let overlap:boolean|undefined;
      if(material.coplanar(a,b)&&material.coplanar(b,a)){
        const graph=contactGroupGraph([a,b],source,v=>material.footprintPoint(a,v),spatial.measuredAngles);
        const input:FlatFoldResult={geometry:{status:'ready',message:'',vertices:graph.vertices_coords,faces:graph.faces_vertices!,graph},layers:{status:'unknown',message:''},warnings:[]};
        const regions=spatialOverlapRegions(input);
        overlap=regions.cells.some(cell=>cell.faces.length===2)||spatialOverlapRegions(input,'exact').cells.some(cell=>cell.faces.length===2);
      }
      pairOverlap.set(key,overlap);
    }
    return pairOverlap.get(key);
  }
  const materialSides=new Map<number,number|null>();
  function materialOrder(a:number,b:number,contactVertex:ReturnType<typeof material.contactRimWitness>){
    const key=pairKey(a,b);
    const first=Math.min(a,b),second=Math.max(a,b);
    if(!materialSides.has(key)){
      const ab=material.halfSpaceSide(first,second,contactVertex)*-planes[first]!.normalSign;
      const ba=material.halfSpaceSide(second,first,contactVertex)*planes[second]!.normalSign;
      // Opposite half-space bounds cannot both hold on a positive projected
      // overlap. The two finite sheets only share the projected boundary.
      materialSides.set(key,ab&&ba&&ab!==ba?null:ab||ba);
    }
    const side=materialSides.get(key);
    return side===null?null:(side??0)*(a===first?1:-1);
  }
  const unionPlanes=unions.planes.map(plane=>planes[plane.root]!);
  const directions={...spatial.camera,pivot:undefined,offset:undefined,frame:spatial.camera.frame&&{...spatial.camera.frame,translation:[0,0,0] as RigidFoldPoint3}};
  const cuts=new Map<number,UnionOrder>();
  const orderFor=(a:number,b:number)=>{
    const key=a*unions.planes.length+b;
    let order=cuts.get(key);
    if(!order){
      order=planeUnionOrder(unions.planes[a],unions.planes[b],unionPlanes[a],unionPlanes[b],
        p=>projectDiagramSpatialPoint(p,spatial.camera),p=>projectDiagramSpatialPoint(p,directions));
      cuts.set(key,order);
    }
    return order;
  };
  const {cells:unionCells,incomplete}=projectedUnionRegions(unions.planes,p=>projectDiagramSpatialPoint(p,spatial.camera));
  function finish(selected:ContactOrders,computed?:ReadonlyMap<number,Int8Array>,calibratedContactPairs=0){
    // Classify occupied union regions before resolving their CP face owners.
    // Mixed signs require the split geometry for attribution. A uniform
    // certified overlap can reuse one result for every underlying paper layer.
    const coverage=new Map<UnionOrder,number>();
    for(const [index,cell] of unionCells.entries()){
      const depths=computed?.get(index)??spatialCellDepths(cell,unionPlanes,roundoff);
      let pair=0;
      for(let i=0;i<cell.faces.length;i++)for(let j=i+1;j<cell.faces.length;j++){
        const a=cell.faces[i],b=cell.faces[j],cut=orderFor(a,b);
        const raw=depths[pair++];
        if(incomplete.has(a)||incomplete.has(b))continue;
        const sign=cut.whole||raw||cut.at(cell.polygon);
        const prior=coverage.get(cut);
        coverage.set(cut,prior===undefined||prior===sign?sign:SpatialDepth.Intersection);
      }
    }
    const regions=planes.some(Boolean)?completeRegions(result):{cells:[]};
    const selectedPairs=new Map(selected.map(([a,b,s])=>[a*faces.length+b,s]));
    const contactVertex=material.contactRimWitness(selected);
    const selectedSign=(a:number,b:number)=>(selectedPairs.get(a*faces.length+b)??0)*screenNormals[b]||
      -(selectedPairs.get(b*faces.length+a)??0)*screenNormals[a];
    const contacts=new Map<number,ContactOrders[number]>(selected.map(row=>[pairKey(row[0],row[1]),row]));
    const addRelation=(a:number,b:number,sign:number,contact:boolean)=>{
      const pair:[number,number]=sign>0?[b,a]:[a,b],key=pairKey(a,b),prior=relations.get(key);
      if(prior&&(prior[0]!==pair[0]||prior[1]!==pair[1]))throw diagnostic('layer-conflict','同一对纸面在不同区域的前后关系相反，当前纸层格式不能完整表示。',[a,b]);
      relations.set(key,pair);
      if(contact)contacts.set(key,[pair[1],pair[0],screenNormals[pair[0]]]);
      return pair;
    };
    for(const cell of regions.cells){
      const cellOrders=new Map<UnionOrder,number>();
      const unionDepth=(a:number,b:number)=>{
        if(a===b)return SpatialDepth.Contact;
        const i=Math.min(a,b),j=Math.max(a,b),cut=orderFor(i,j);
        let depth=cellOrders.get(cut);
        if(depth===undefined){
          const uniform=coverage.get(cut);
          depth=cut.whole||(uniform===1||uniform===-1?uniform:cut.at(cell.polygon));
          if(!depth)depth=refineSeparatedSpatialDepth(cell.polygon,unionPlanes[i],unionPlanes[j]);
          cellOrders.set(cut,depth);
        }
        return a>b&&Math.abs(depth)===1?-depth:depth;
      };
      const local=new Map<number,number[]>(),unresolved:{a:number;b:number;contact:boolean}[]=[];
      for(let i=0;i<cell.faces.length;i++)for(let j=i+1;j<cell.faces.length;j++){
        const a=cell.faces[i],b=cell.faces[j];
        const pa=unions.owner[a],pb=unions.owner[b];
        // The verified contact covers this pair's entire material overlap.
        // Other, more distant faces can put the two banks in separate render
        // unions. Extrapolating those union planes cannot invalidate the pair.
        const signFromContact=selectedSign(a,b);
        const materialOverlap=pa===pb?undefined:signFromContact?true:coplanarOverlap(a,b);
        if(materialOverlap===false)continue;
        const side=pa!==pb&&!materialOverlap?materialOrder(a,b,contactVertex):0;
        if(side===null)continue;
        const depth=materialOverlap?SpatialDepth.Contact:side||unionDepth(pa,pb);
        // A screen-depth tie can come from projection roundoff far from the
        // origin. Only material planes can certify contact for future folds.
        if(depth===SpatialDepth.Contact&&pa!==pb&&!materialOverlap){
          unresolved.push({a,b,contact:false});continue;
        }
        if(depth===SpatialDepth.EdgeOn)throw Error('侧立纸面出现非零面积投影，无法确认遮挡。');
        if(depth===SpatialDepth.NonFinite)throw Error('空间深度精度无效。');
        if(depth===SpatialDepth.Intersection){
          throw diagnostic('intersection','空间纸面 F'+(a+1)+' 与 F'+(b+1)+' 在重叠区域内部相交，请调整折角。',[a,b],cell.polygon);
        }
        const sign=depth||(adjacent.get(a*faces.length+b)??(selectedSign(a,b)||inherited(a,b)));
        if(!sign){
          if(pa===pb&&!unions.planes[pa].touches(a,b))continue;
          unresolved.push({a,b,contact:true});continue;
        }
        const [bottom,top]=addRelation(a,b,sign,depth===SpatialDepth.Contact);
        const above=local.get(bottom)??[];
        above.push(top);
        local.set(bottom,above);
      }
      const cycle=findDiagramSpatialCycle(cell.faces,local);
      if(cycle){
        const ids=[...new Set(cycle)];
        // Topology can certify a positive area whose distinct corners round to
        // one display coordinate. Depth at that point cannot certify a cycle
        // between transverse sheets. Keep the cell and its full diagnostic.
        const point=cell.polygon[0];
        if(cell.area>0&&point&&cell.polygon.every(([x,y])=>x===point[0]&&y===point[1])&&cycle.some((f,i)=>{
          if(!i)return false;
          const a=spatial.faceTransforms[cycle[i-1]].rotation,b=spatial.faceTransforms[f].rotation;
          return Math.abs(a[2]*b[2]+a[5]*b[5]+a[8]*b[8])<1-1e-10;
        }))throw diagnostic('projection-precision','这处重叠区域有面积，但所有角点投影到同一坐标，当前视角的深度精度无法验证这些纸面的前后关系。',ids,cell.polygon,cycle);
        throw diagnostic('layer-cycle','同一重叠区域的纸层关系形成循环，无法确认遮挡。',ids,cell.polygon,cycle);
      }
      if(!unresolved.length)continue;
      // A newly folded hinge can connect two already verified touching stacks.
      // Infer only through faces covering this same region: global reachability
      // would incorrectly turn valid cyclic local stacking into a whole-face rank.
      const reach=new Map<number,Set<number>>();
      const above=(face:number)=>{
        const known=reach.get(face);if(known)return known;
        const found=new Set<number>(),queue=[...(local.get(face)??[])];
        for(let head=0;head<queue.length;head++){
          const next=queue[head];if(found.has(next))continue;
          found.add(next);queue.push(...(local.get(next)??[]));
        }
        reach.set(face,found);return found;
      };
      for(const {a,b,contact} of unresolved){
        const ab=above(a).has(b),ba=above(b).has(a);
        if(!ab&&!ba&&!contact)throw diagnostic('projection-precision',`纸面 F${a+1} 与 F${b+1} 在此视角下的深度差低于坐标精度，无法确认遮挡。`,[a,b],cell.polygon);
        if(!ab&&!ba)throw diagnostic('missing-layer-order','空间纸面 F'+(a+1)+' 与 F'+(b+1)+' 共面，缺少已验证的前一步纸层；请按步骤顺序恢复。',[a,b],cell.polygon);
        addRelation(a,b,ab?-1:1,contact);
      }
    }
    // The contact solve used each plane's material coordinates, so its results
    // already include edge-on contacts. A parent contact alone cannot establish
    // that two subdivided children still overlap.
    const next=faces.map(()=>[] as number[]),incoming=faces.map(()=>0);for(const [a,b] of relations.values()){next[a].push(b);incoming[b]++;}
    const queue=incoming.flatMap((n,f)=>n===0?[f]:[]),order:number[]=[];
    for(let head=0;head<queue.length;head++){const f=queue[head];order.push(f);for(const g of next[f])if(--incoming[g]===0)queue.push(g);}
    const faceOrders:[number,number,number][]=[...relations.values()].map(([bottom,top])=>[top,bottom,screenNormals[bottom]]);
    const layers:FlatFoldResult['layers']={status:'solved',message:'已按真实空间深度及验证后的共面关系确认投影遮挡；不代表连续路径或完整碰撞认证。',...(order.length===faces.length?{faceOrder:order}:{}),faceOrders,solutionIndex:0};
    if(calibratedContactPairs>0)layers.calibratedContactPairs=calibratedContactPairs;
    layers.relativeConstraints=(spatial.layerConstraints??[]).flatMap(([a,b,sign])=>{const normal=Math.sign(polygonArea(faces[b].map(v=>vertices[v])));return normal?[sign*normal>0?{above:a,below:b}:{above:b,below:a}]:[];});
    remember(source,spatial,{...result,layers},[...contacts.values()]);return layers;
  }
  return {contactArgs,cells:unionCells,planes:unionPlanes,roundoff,chosen,finish};
}
type SpatialLayersInput=Parameters<typeof prepareSpatialLayers>;
export type RestoreContactSolution=(compute:()=>ContactOrders)=>ContactOrders;
function resolveSpatialLayers(work:ReturnType<typeof prepareSpatialLayers>,reuse?:RestoreContactSolution,group?:RestoreContactGroup){
  const args=work.contactArgs;
  if(!args)return work.finish(work.chosen??[]);
  let calibratedContactPairs=0;
  const compute=()=>{
    const answer=solveSpatialLayerContactsUsing(group,...args);
    calibratedContactPairs=answer.calibratedContactPairs;
    return answer.contacts;
  };
  const contacts=reuse?reuse(compute):compute();
  return work.finish(contacts,undefined,calibratedContactPairs);
}
function spatialLayers(...input:SpatialLayersInput):FlatFoldResult['layers']{
  return resolveSpatialLayers(prepareSpatialLayers(...input));
}
async function spatialLayersAsync(...input:SpatialLayersInput):Promise<FlatFoldResult['layers']>{
  const work=prepareSpatialLayers(...input);
  const answer=work.contactArgs?await solveSpatialLayerContactsAsync(...work.contactArgs):undefined;
  const depths=await planSpatialRegionDepths(work.cells,work.planes,work.roundoff);
  return work.finish(answer?.contacts??work.chosen??[],depths,answer?.calibratedContactPairs);
}
function spatialPoseGeometry(doc:Doc,startingFace=0,fixed?:DiagramFoldAnchor,previous?:DiagramPose,camera=previous?.spatial?.camera??DEFAULT_DIAGRAM_SPATIAL_CAMERA,worldCamera=false){
  checkCamera(camera);const graph=buildDiagramFold(doc).graph;
  const referenceFace=rigidFoldReferenceFace(graph);
  const solved=solveRigidFoldGeometry(graph,{startingFace,referenceFace,preferStableHinges:true,edgesFoldAngle:solveAdaptiveFoldAngles(graph),...(fixed?{fixedFaceTransform:fixed.spatialTransform??liftDiagramFoldMatrix(fixed.matrix)}:{})});
  if(solved.status!=='ready')throw Error(solved.message);
  const rootFrame=solved.faceTransforms[startingFace];
  // A fixed face often retains the exact same material frame across steps.
  // Going through world space in that case accumulates numerical drift in
  // both the camera rotation and pivot on every click of Next.
  if(previous?.spatial&&fixed&&!worldCamera&&camera.frame&&
    (!same(camera.frame.rotation,rootFrame.rotation)||!same(camera.frame.translation,rootFrame.translation))){
    const old=camera.frame,next=rootFrame,r=camera.rotation??(()=>{const [c,s]=cameraTrig(camera.yaw),[ce,se]=cameraTrig(camera.elevation);return [c,s,0,-s*ce,c*ce,-se,-s*se,c*se,ce];})();
    const multiply=(a:readonly number[],b:readonly number[])=>Array.from({length:9},(_,k)=>{const i=Math.floor(k/3),j=k%3;return a[3*i]*b[j]+a[3*i+1]*b[j+3]+a[3*i+2]*b[j+6];});
    const transpose=(a:readonly number[])=>[a[0],a[3],a[6],a[1],a[4],a[7],a[2],a[5],a[8]];
    const worldPivot=applyRigidFoldTransform(old,camera.pivot??[0,0,0]),delta=worldPivot.map((v,k)=>v-next.translation[k]),t=transpose(next.rotation);
    camera={...camera,rotation:multiply(multiply(r,transpose(old.rotation)),next.rotation),pivot:[0,1,2].map(i=>t[3*i]*delta[0]+t[3*i+1]*delta[1]+t[3*i+2]*delta[2]) as [number,number,number]};
  }
  camera={...camera,frame:structuredClone(worldCamera?{rotation:[1,0,0,0,1,0,0,0,1],translation:[0,0,0]}:rootFrame)};
  const spatial:DiagramSpatialPose={version:1,referenceFace,vertices:sharedFoldPositions(graph,solved.vertices,solved.faceTransforms,solved.measuredAngles),faceTransforms:solved.faceTransforms,measuredAngles:solved.measuredAngles,camera:{...camera}};
  const result:FlatFoldResult={geometry:{status:'ready',message:'已按设定折角生成真实空间姿态。',vertices:[],faces:structuredClone(graph.faces_vertices!),graph:structuredClone(graph),startingFace},layers:{status:'unknown',message:'正在确认空间遮挡。'},warnings:[]};
  applySpatialProjection(spatial,result);
  return {result,spatial,graph};
}
function canCalibrate(error:unknown){
  const kind=getDiagramSpatialDiagnostic(error)?.kind;
  return kind!==undefined&&kind!=='missing-layer-order';
}
function* spatialGeometryCandidates(original:ReturnType<typeof spatialPoseGeometry>){
  yield original;
  const {graph}=original;
  const versions=graph.edges_foldAngle.some(a=>a===90||a===-90)?[2,1] as const:[1] as const;
  for(const version of versions){
    const correction=calibrateSpatialFlatHinges(graph,original.spatial,original.result.geometry.startingFace??0,version);
    if(!correction)continue;
    const spatial:DiagramSpatialPose={...original.spatial,vertices:correction.vertices,faceTransforms:correction.faceTransforms,flatHingeCalibration:version};
    const result:FlatFoldResult={...original.result,geometry:{...original.result.geometry,graph:{...original.result.geometry.graph!}}};
    applySpatialProjection(spatial,result);
    yield {graph,spatial,result};
  }
}
export function createDiagramSpatialPose(...args:Parameters<typeof spatialPoseGeometry>){
  let failure:unknown;
  for(const {result,spatial,graph} of spatialGeometryCandidates(spatialPoseGeometry(...args))){
    try{result.layers=spatialLayers(result,spatial,graph,args[3]);return {result,spatial};}
    catch(error){if(!canCalibrate(error))throw error;failure=error;}
  }
  throw failure;
}
export async function createDiagramSpatialPoseAsync(...args:Parameters<typeof spatialPoseGeometry>){
  let failure:unknown;
  for(const {result,spatial,graph} of spatialGeometryCandidates(spatialPoseGeometry(...args))){
    try{result.layers=await spatialLayersAsync(result,spatial,graph,args[3]);return {result,spatial};}
    catch(error){if(!canCalibrate(error))throw error;failure=error;}
  }
  throw failure;
}
/** Reorient an already solved physical pose. No adaptive angle solve, root
 * selection or material transform is changed by a camera gesture. Serialized
 * history is verified on private copies before any contact relation is reused. */
export function reprojectDiagramSpatialPose(pose:DiagramPose,camera:DiagramSpatialPose['camera'],history:readonly DiagramPose[]=[]):{result:FlatFoldResult;spatial:DiagramSpatialPose}{
  return createDiagramSpatialProjector(pose,history)(camera);
}
/** An isolated preview session verifies history once. Its immutable material
 * and contact proof is reused for every camera frame, never borrowed by files. */
export function createDiagramSpatialProjector(pose:DiagramPose,history:readonly DiagramPose[]=[]){
  const verified=structuredClone(history);prepareDiagramSpatialHistory(verified);
  const prepareView=spatialProjectionGeometry(pose,verified);
  return (camera:DiagramSpatialPose['camera'])=>{
    const {result,spatial,args}=prepareView(camera);
    result.layers=spatialLayers(...args);return {result,spatial};
  };
}
export async function reprojectDiagramSpatialPoseAsync(pose:DiagramPose,camera:DiagramSpatialPose['camera'],history:readonly DiagramPose[]=[]){
  const verified=structuredClone(history);await prepareDiagramSpatialHistoryAsync(verified);
  const {result,spatial,args}=spatialProjectionGeometry(pose,verified)(camera);
  result.layers=await spatialLayersAsync(...args);return {result,spatial};
}
function spatialProjectionGeometry(pose:DiagramPose,verified:readonly DiagramPose[]){
  validateDiagramSpatialPose(pose,true);
  if(!pose.spatial)throw Error('当前纸面没有可转动的立体姿态。');
  if(pose.paperDeformation?.nodes.length)throw Error('请先退出拖角状态再转动空间视角。');
  const base=structuredClone(pose),source=buildDiagramFold(base.sourceDoc).graph;
  if(verified.length){
    base.result.layers=spatialLayers(base.result,base.spatial!,source,verified.at(-1));
  }else base.result.layers=previousLayers(pose,source);
  if(!verified.length)remember(source,base.spatial!,base.result,previousContacts(pose,source));
  const contacts=previousContacts(base,source),prepared:SpatialInheritance={graph:source,parents:source.faces_vertices!.map((_,f)=>f),orders:contacts};
  return (camera:DiagramSpatialPose['camera'])=>{
    checkCamera(camera);
    const spatial:DiagramSpatialPose={...base.spatial!,camera:{...camera,frame:base.spatial!.camera.frame}};
    const result:FlatFoldResult={...base.result,geometry:{...base.result.geometry,graph:{...base.result.geometry.graph!}},layers:{status:'unknown',message:'正在确认新视角遮挡。'}};
    applySpatialProjection(spatial,result);
    const args:SpatialLayersInput=[result,spatial,source,base,prepared,contacts];
    return {result,spatial,args};
  };
}
export function adjustDiagramSpatialLayers(pose:DiagramPose,request:SpatialLayerRequest,history:readonly DiagramPose[]=[]):{result:FlatFoldResult;spatial:DiagramSpatialPose}{
  const base={...pose,...createDiagramSpatialProjector(pose,history)(pose.spatial!.camera)},source=buildDiagramFold(base.sourceDoc).graph;
  const solved=solveSpatialLayerContacts(source,base.spatial,diagramSpatialContactOrders(base),request,base.result);
  const spatial={...base.spatial,layerContacts:solved.contacts,layerConstraints:solved.constraints};
  const result={...base.result,layers:spatialLayers(base.result,spatial,source,base,undefined,solved.contacts)};
  result.layers.message=solved.message;remember(source,spatial,result,solved.contacts);
  return {result,spatial};
}
export async function adjustDiagramSpatialLayersAsync(pose:DiagramPose,request:SpatialLayerRequest,history:readonly DiagramPose[]=[]){
  const base={...pose,...await reprojectDiagramSpatialPoseAsync(pose,pose.spatial!.camera,history)};
  const source=buildDiagramFold(base.sourceDoc).graph;
  const solved=await solveSpatialLayerContactsAsync(source,base.spatial,diagramSpatialContactOrders(base),request,base.result);
  const spatial={...base.spatial,layerContacts:solved.contacts,layerConstraints:solved.constraints};
  const result={...base.result,layers:await spatialLayersAsync(base.result,spatial,source,base,undefined,solved.contacts)};
  result.layers.message=solved.message;remember(source,spatial,result,solved.contacts);
  return {result,spatial};
}
/** Saved orders are replaced, never reused as proof. Call in chronological order. */
function restoredGeometry(pose:DiagramPose){
  validateDiagramSpatialPose(pose);
  const {graph,check,calibration}=validatedSpatialGeometry(pose),spatial=pose.spatial!;
  // Canonicalize tolerated JSON roundoff before evaluating the depth planes.
  spatial.vertices=calibration?.vertices??sharedFoldPositions(graph,check.vertices,check.faceTransforms,check.measuredAngles);
  spatial.faceTransforms=calibration?.faceTransforms??check.faceTransforms;spatial.measuredAngles=check.measuredAngles;
  applySpatialProjection(spatial,pose.result);
  return graph;
}
function applyRestoredLayers(pose:DiagramPose,layers:FlatFoldResult['layers']){
  pose.result.layers=layers;
  if(pose.result.layers.faceOrder)pose.displayOrder=[...pose.result.layers.faceOrder];else delete pose.displayOrder;
}
export function restoreDiagramSpatialLayers(pose:DiagramPose,previous?:DiagramPose,restoreContacts?:RestoreContactSolution,group?:RestoreContactGroup):void {
  const graph=restoredGeometry(pose);
  const work=prepareSpatialLayers(pose.result,pose.spatial!,graph,previous);
  applyRestoredLayers(pose,resolveSpatialLayers(work,restoreContacts,group));
}
export async function prepareDiagramSpatialHistoryAsync(poses:readonly (DiagramPose|null|undefined)[]){
  let previous:DiagramPose|undefined;
  for(const pose of poses){
    if(!pose)continue;
    if(pose.spatial){
      const graph=restoredGeometry(pose);
      applyRestoredLayers(pose,await spatialLayersAsync(pose.result,pose.spatial,graph,previous));
    }
    previous=pose;
  }
}
/** Worker inputs need contact ancestry rebuilt after crossing the clone boundary. */
export function prepareDiagramSpatialHistory(poses:readonly (DiagramPose|null|undefined)[]):void {
  let previous:DiagramPose|undefined;
  for(const pose of poses){if(!pose)continue;if(pose.spatial)restoreDiagramSpatialLayers(pose,previous);previous=pose;}
}
export function completedSpatialCreases(pose:DiagramPose):Segment[]{
  validateDiagramSpatialPose(pose,true);const graph=buildDiagramFold(pose.sourceDoc).graph,s=pose.spatial!;
  return graph.edges_vertices.flatMap(([a,b],e)=>typeof s.measuredAngles[e]==='number'&&Math.abs(s.measuredAngles[e]!)>1e-5&&['M','V'].includes(graph.edges_assignment[e])?[{id:'completed:'+e,a:graph.vertices_coords[a],b:graph.vertices_coords[b],assignment:graph.edges_assignment[e] as 'M'|'V',angle:s.measuredAngles[e]!}]:[]);
}
