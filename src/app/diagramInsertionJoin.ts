import {computeFlatFold,recomputeFlatLayers} from '../core/flatFold';
import {diagnoseFlatLayerCoverage} from '../core/flatLayerSelfDiagnosis';
import {distance,epsilonFor,polygonArea} from '../core/geometry';
import {applyRigidFoldTransform,type RigidFoldTransform3D} from '../core/rigidFoldGeometry';
import type {FlatFoldResult,FoldGraph,Point} from '../core/types';
import {buildDiagramPoseFold} from './diagramFoldGeometry';
import {diffDiagramFoldCP} from './diagramFoldLink';
import type {DiagramFoldMatrix} from './diagramFoldLinkTypes';
import {paperPrintMatrix} from './diagramPaperPatternSVG';
import type {DiagramCPState,DiagramPose} from './diagramProject';
import {isDiagramPaperPoseIsometric} from './diagramPaperPose';
import {diagramSpatialContactOrders,hasSpatialFoldAngles,liftDiagramFoldMatrix,validateDiagramSpatialPose} from './diagramSpatialPose';
import {flatExactProof} from './flatExactProof';
import {validDiagramLayerCertificate} from './diagramLayerAnalysis';
import {buildExactModelTopology,walkExactCoverage} from './modelExactTopology';

type Contact=NonNullable<FlatFoldResult['layers']['faceOrders']>[number];
type Frame=RigidFoldTransform3D;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);

/** File snapshots carry the selected solution index and authored constraints.
 * Recompute that selection on the saved vertices before comparing contacts. */
export function restoreInsertionPoseLayers(pose:DiagramPose):DiagramPose {
  const {result,layerSolutionIndex}=pose;
  if(pose.spatial||result.geometry.status!=='ready'||result.layers.status!=='unknown')return pose;
  const restored=recomputeFlatLayers(result,{solutionIndex:layerSolutionIndex,constraints:result.layers.constraints,relativeConstraints:result.layers.relativeConstraints});
  if(restored.layers.status!=='solved'||!validDiagramLayerCertificate(restored,pose))return pose;
  if(layerSolutionIndex===undefined){
    if(restored.layers.solutionCountExact!=='1'&&restored.layers.solutionCount!==1)return pose;
  }else if((restored.layers.solutionIndex??0)!==layerSolutionIndex)return pose;
  return {...pose,result:restored};
}

function boundaryPose(state:DiagramCPState,pose:DiagramPose|null|undefined,label:string):DiagramPose {
  if(pose){
    if(pose.sourceStateId!==state.id||pose.sourceRevision!==state.revision||!same(pose.sourceDoc,state.doc))
      throw Error(label+'的折图与当前 CP 修订不一致，请重新计算折图。');
    // A reopened drawing records imported vertex geometry as modified even
    // when it is the original rigid fold. Check the material and its anchors.
    if((pose.paperDeformation||pose.result.geometry.modified)&&!isDiagramPaperPoseIsometric(pose))
      throw Error(label+'包含手动塑形，请恢复或计算真实折叠姿态后再接回。');
    pose=restoreInsertionPoseLayers(pose);
    if(pose.result.geometry.status!=='ready'||pose.result.layers.status!=='solved')throw Error(label+'缺少已求解的纸面姿态或层序，请先完成计算。');
    if(!pose.spatial&&hasSpatialFoldAngles(state.doc))throw Error(label+'含空间或自适应折角，请计算实际空间姿态再接回。');
    return pose;
  }
  if(hasSpatialFoldAngles(state.doc))throw Error(label+'含空间或自适应折角，请先计算该边界的实际姿态再接回。');
  const result=computeFlatFold(state.doc,undefined,{flatCreases:'marks'});
  if(result.geometry.status!=='ready'||result.layers.status!=='solved')throw Error(label+'的折叠状态无法确认。'+(result.geometry.status==='ready'?result.layers.message:result.geometry.message));
  if(result.layers.solutionCountExact!=='1'&&result.layers.solutionCount!==1)
    throw Error(label+'的纸层顺序无法唯一确定，请先计算并选定该边界的折图。');
  return {sourceStateId:state.id,sourceRevision:state.revision,sourceDoc:state.doc,result};
}

function flatFaceFrame(graph:FoldGraph,pose:DiagramPose,face:number,eps:number):Frame {
  const ring=graph.faces_vertices![face],ids=[...ring,...(graph.faces_holes?.[face]??[]).flat()];
  const cp=graph.vertices_coords,world=pose.result.geometry.vertices,a=ring[0];
  const b=ring.reduce((best,id)=>distance(cp[a],cp[id])>distance(cp[a],cp[best])?id:best,a);
  const area=(id:number)=>Math.abs((cp[b][0]-cp[a][0])*(cp[id][1]-cp[a][1])-(cp[b][1]-cp[a][1])*(cp[id][0]-cp[a][0]));
  const c=ring.reduce((best,id)=>area(id)>area(best)?id:best,a),corners=[a,b,c];
  const matrix=paperPrintMatrix(corners.map(v=>cp[v]),corners.map(v=>world[v]));
  if(!matrix)throw Error('回接处有退化纸面，无法确定实际姿态。');
  const frame=liftDiagramFoldMatrix(matrix as DiagramFoldMatrix);
  for(const id of ids){
    const [x,y]=applyRigidFoldTransform(frame,cp[id]);
    if(distance([x,y],world[id])>eps)throw Error('回接处纸面发生非等距变形，请重新计算折图。');
  }
  return frame;
}

function flatContacts(result:FlatFoldResult):Contact[] {
  // Restored projects may carry a solved flag alone. Prove that every actual
  // overlap has an order and exclude solver rows outside the material contact.
  let proof=flatExactProof(result);
  if(!proof){
    const checked=diagnoseFlatLayerCoverage({...result,layers:{...result.layers}},()=>null);
    proof=flatExactProof(checked);
  }
  if(!proof)throw Error('回接处的纸层关系未覆盖所有重叠区域，请重新计算层序。');
  const excluded=new Set(proof.nonContactRows);
  return (result.layers.faceOrders??[]).filter((_,i)=>!excluded.has(i));
}

function materialPose(pose:DiagramPose) {
  const {graph}=buildDiagramPoseFold(pose),faces=graph.faces_vertices!;
  if(!faces.length||!same(faces,pose.result.geometry.faces)||graph.vertices_coords.length!==pose.result.geometry.vertices.length)
    throw Error('回接折图的材料分面与来源 CP 不一致，请重新计算。');
  validateDiagramSpatialPose(pose,true);
  const eps=epsilonFor(pose.sourceDoc)*20;
  const frames=pose.spatial?.faceTransforms??faces.map((_,i)=>flatFaceFrame(graph,pose,i,eps));
  const contacts=pose.spatial?diagramSpatialContactOrders(pose):flatContacts(pose.result);
  // FOLD signs are relative to the second polygon's winding normal. Express
  // both directions relative to the positive material normal of that bank.
  const winding=faces.map(ring=>Math.sign(polygonArea(ring.map(v=>graph.vertices_coords[v]))));
  const sides=faces.map(()=>new Map<number,number>());
  for(const [a,b,sign] of contacts){
    const x=frames[a].rotation,y=frames[b].rotation,dot=x[2]*y[2]+x[5]*y[5]+x[8]*y[8];
    const side=sign*winding[b];
    sides[a].set(b,side);
    sides[b].set(a,-side*Math.sign(dot));
  }
  return {graph,frames,sides,contacts};
}

type MaterialPose=ReturnType<typeof materialPose>;

function matchMaterialFaces(left:FoldGraph,right:FoldGraph) {
  const a=left.faces_vertices!,b=right.faces_vertices!,forward=a.map(()=>new Set<number>()),reverse=b.map(()=>new Set<number>());
  function match(i:number,j:number){forward[i].add(j);reverse[j].add(i);}
  if(same(left.vertices_coords,right.vertices_coords)&&same(a,b)&&same(left.faces_holes??[],right.faces_holes??[])){
    a.forEach((_,i)=>match(i,i));
  }else{
    const vertices=[...left.vertices_coords,...right.vertices_coords],offset=left.vertices_coords.length;
    const shift=(ring:number[])=>ring.map(v=>v+offset);
    const faces=[...a,...b.map(shift)],holes=[...a.map((_,i)=>left.faces_holes?.[i]??[]),...b.map((_,i)=>(right.faces_holes?.[i]??[]).map(shift))];
    const graph:FoldGraph={vertices_coords:vertices,faces_vertices:faces,faces_holes:holes,edges_vertices:[],edges_assignment:[],edges_foldAngle:[]};
    const overlay:FlatFoldResult={geometry:{status:'ready',message:'',vertices,faces,graph},layers:{status:'unknown',message:''},warnings:[]};
    walkExactCoverage(buildExactModelTopology(overlay),{onCell(_cell,owners){
      if(!owners.size)return; // A shared hole.
      const source=[...owners].filter(f=>f<a.length),end=[...owners].filter(f=>f>=a.length);
      if(source.length!==1||end.length!==1)throw Error('回接两侧在同一展开坐标的材料覆盖不同，请检查纸边、切口和缺失纸面。');
      match(source[0],end[0]-a.length);
    }});
  }
  if([...forward,...reverse].some(matches=>!matches.size))throw Error('回接两侧有无法对应的纸面，请检查纸张范围。');
  return {forward,reverse};
}

function registeredPoint(frame:Frame,reference:Frame,p:Point):number[] {
  const world=applyRigidFoldTransform(frame,p),[x,y,z]=world.map((n,i)=>n-reference.translation[i]),r=reference.rotation;
  return [0,1,2].map(i=>r[i]*x+r[i+3]*y+r[i+6]*z);
}

function compareContacts(source:MaterialPose,other:MaterialPose,correspondence:Set<number>[]) {
  for(const [a,b] of source.contacts){
    let matched=false;
    for(const x of correspondence[a])for(const y of correspondence[b]){
      const side=other.sides[x].get(y);
      if(side===undefined)continue;
      if(side!==source.sides[a].get(b))throw Error('回接处有重叠纸面的上下顺序与原步骤不同，请调整纸层后再结束插入。');
      matched=true;
    }
    if(!matched)throw Error('回接处的纸层接触与原步骤不同，请检查折图和层序。');
  }
}

/** Compare the physical fold at B's original input with the inserted output.
 * A change of world frame, camera, face indices, or unfolded marks is allowed. */
export function assertDiagramInsertionJoin(expected:DiagramCPState,actual:DiagramCPState,expectedPose?:DiagramPose|null,actualPose?:DiagramPose|null):void {
  if(expected.doc.paper.width!==actual.doc.paper.width||expected.doc.paper.height!==actual.doc.paper.height)
    throw Error('回接处的纸张尺寸与原步骤不同。');
  const changes=[...diffDiagramFoldCP(expected.doc,actual.doc),...diffDiagramFoldCP(actual.doc,expected.doc)];
  if(changes.some(s=>s.assignment==='B'))throw Error('回接处的纸张边界与原步骤不同。');
  // A zero-angle hinge may still split the geometry (and its contact rows).
  // Its shape and layer correspondence are proved below just like F marks.
  const active=changes.find(s=>s.assignment==='U'||(s.assignment==='M'||s.assignment==='V')&&s.angle!==0);
  if(active)throw Error(`回接处的折痕方向或折角与原步骤不同，请检查展开图（${active.a.join('，')}）附近的折痕。`);
  const left=materialPose(boundaryPose(expected,expectedPose,'原步骤操作前'));
  const right=materialPose(boundaryPose(actual,actualPose,'最后插入步骤操作后'));
  const {forward,reverse}=matchMaterialFaces(left.graph,right.graph);
  const rightRoot=[...forward[0]][0],eps=epsilonFor(expected.doc)*20;
  const {width,height}=expected.doc.paper;
  const probes:Point[]=[[0,0],[width,0],[0,height]];
  for(const [i,matches] of forward.entries())for(const j of matches)for(const p of probes){
    const a=registeredPoint(left.frames[i],left.frames[0],p),b=registeredPoint(right.frames[j],right.frames[rightRoot],p);
    if(Math.hypot(...a.map((n,k)=>n-b[k]))>eps)throw Error('回接处同一材料位置的实际折叠姿态与原步骤不同，请将纸形恢复到插入前。');
  }
  compareContacts(left,right,forward);
  compareContacts(right,left,reverse);
}
