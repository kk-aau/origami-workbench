import type {DiagramAnnotation} from './diagramAnnotations';
import {diagramIllustrationMesh} from './diagramIllustrationMesh';
import {diagramBindingMaterial} from './diagramPaperBinding';
import {mapDiagramAggregationLayers,rebaseDiagramAggregation} from './diagramReturnStep';
import {diffDiagramFoldCP} from './diagramFoldLink';
import {distance,epsilonFor} from '../core/geometry';
import type {Doc} from '../core/types';
import {sampleDiagramPaperPoint} from './diagramPaperDeformation';
import {isDiagramPaperPoseIsometric} from './diagramPaperPose';
import type {DiagramCPState,DiagramPose,DiagramStep} from './diagramProject';

type Change={from:DiagramCPState;to:DiagramCPState};
type Binding={pose:DiagramPose;faceMap:number[]};
const same=(a:unknown,b:unknown)=>a===b||JSON.stringify(a)===JSON.stringify(b);

/** Pulled corners are drawing geometry. Interpolate new mark vertices on the
 * saved illustration triangles, independently of the physical starting pose. */
function rebasePulledDrawing(pulled:DiagramPose,physical:Binding):Binding {
  const {faceMap}=physical,mesh=diagramIllustrationMesh(physical.pose),eps=epsilonFor(pulled.sourceDoc)*20;
  const owners=mesh.baseGraph.vertices_coords.map(()=>new Set<number>());
  faceMap.forEach((newFace,oldFace)=>{
    for(const cell of mesh.triangles[newFace])for(const v of cell)owners[v]?.add(oldFace);
  });
  const oldPoints=[...pulled.result.geometry.vertices,...(pulled.paperDeformation?.nodes.map(n=>n.point)??[])];
  const vertices=mesh.baseGraph.vertices_coords.map((cp,i)=>{
    const points=[...owners[i]].map(face=>sampleDiagramPaperPoint(pulled,face,cp,oldPoints));
    const first=points[0];
    if(!first||points.some(p=>!p||distance(p,first)>eps))throw Error('新增折痕的顶点无法对应到拖角图示。');
    return first;
  });
  const geometry={...physical.pose.result.geometry,vertices,graph:{...physical.pose.result.geometry.graph!,vertices_coords:vertices},
    modified:true,message:pulled.result.geometry.message};
  const pose:DiagramPose={...pulled,sourceStateId:physical.pose.sourceStateId,sourceRevision:physical.pose.sourceRevision,sourceDoc:physical.pose.sourceDoc,
    result:{...pulled.result,geometry,layers:mapDiagramAggregationLayers(pulled,faceMap)}};
  delete pose.spatial;
  if(pulled.hiddenFaces)pose.hiddenFaces=pulled.hiddenFaces.map(f=>faceMap[f]);
  if(pulled.displayOrder)pose.displayOrder=pulled.displayOrder.map(f=>faceMap[f]);
  return {pose,faceMap};
}

function remapArtwork(rows:DiagramAnnotation[],old:DiagramPose,binding:Binding):DiagramAnnotation[] {
  const map=(face:number)=>binding.faceMap[face]??face;
  return rows.map(row=>{
    if(row.kind==='line'){
      let line=row;
      if(row.foldFaces)line={...line,foldFaces:row.foldFaces.map(map)};
      const camera=row.cameraSource;
      if(camera?.stateId===old.sourceStateId&&camera.revision===old.sourceRevision)
        line={...line,cameraSource:{...camera,stateId:binding.pose.sourceStateId,revision:binding.pose.sourceRevision,spans:camera.spans.map(span=>({...span,face:map(span.face)}))}};
      return line;
    }
    let symbol=row;
    if(row.cutawayFaces)symbol={...row,cutawayFaces:row.cutawayFaces.map(map)};
    const paper=row.paperBinding;
    if(paper&&same(paper.material,diagramBindingMaterial(diagramIllustrationMesh(old),paper.face))){
      const face=map(paper.face),material=diagramBindingMaterial(diagramIllustrationMesh(binding.pose),face);
      symbol={...symbol,paperBinding:{...paper,face,material}};
    }
    return symbol;
  });
}

/** A pose at an older revision remains an authored snapshot. A current pose
 * moves to the new CP only with an exact material-face correspondence. */
export function updateInsertionDrawingSources(step:DiagramStep,changes:ReadonlyMap<string,Change>):DiagramStep {
  const after=changes.get(step.afterId);
  const source=step.pose&&changes.get(step.pose.sourceStateId);
  let next=step;
  if(after&&step.foldLink?.generatedRevision===after.from.revision)
    next={...next,foldLink:{...step.foldLink,generatedRevision:after.to.revision}};
  if(!source||!step.pose||step.pose.sourceRevision!==source.from.revision)return next;
  const unchanged=same(step.pose.sourceDoc,source.to.doc);
  // All paper modes of one illustration must share the same source revision.
  // Keep the whole saved drawing if any mode would need a new spatial solve.
  if(!unchanged&&[step.pose,step.paperStates?.flat,step.paperStates?.spatial,step.paperStates?.pulled].some(pose=>pose?.spatial))return step;
  const change=(pose:DiagramPose):Binding=>{
    if(unchanged){
      return {pose:{...pose,sourceStateId:source.to.id,sourceRevision:source.to.revision},faceMap:pose.result.geometry.faces.map((_,i)=>i)};
    }
    const physical=step.paperStates?.flat;
    const rebased=physical&&physical!==pose&&!isDiagramPaperPoseIsometric(pose)?
      rebasePulledDrawing(pose,rebaseDiagramAggregation(physical,source.to)):rebaseDiagramAggregation(pose,source.to);
    if(pose.paperDeformation){
      const mesh=diagramIllustrationMesh({...rebased.pose,paperDeformation:undefined}),eps=epsilonFor(source.to.doc);
      const nodes=pose.paperDeformation.nodes.flatMap(n=>{
        const face=rebased.faceMap[n.face];
        return mesh.triangles[face].some(cell=>cell.some(v=>distance(mesh.graph.vertices_coords[v],n.cp)<=eps))?[]:[{...n,face}];
      });
      if(nodes.length)rebased.pose.paperDeformation={nodes};else delete rebased.pose.paperDeformation;
    }
    return rebased;
  };
  try{
    if(!unchanged){
      // CP rejoin permits different target angles. A flat drawing calculated
      // for the old angles must not acquire a fresh revision for the new ones.
      const folds=(doc:Doc)=>({...doc,segments:doc.segments.filter(s=>s.assignment!=='F'&&s.assignment!=='A')});
      const before=folds(source.from.doc),after=folds(source.to.doc);
      if(diffDiagramFoldCP(before,after).length||diffDiagramFoldCP(after,before).length)return step;
    }
    const active=change(step.pose);
    next={...next,pose:active.pose};
    if(step.annotations)next.annotations=remapArtwork(step.annotations,step.pose,active);
    if(next.foldLink?.selectedFaces.length)next.foldLink={...next.foldLink,selectedFaces:next.foldLink.selectedFaces.map(face=>active.faceMap[face])};
    const states=step.paperStates;
    if(states){
      const updated={...states};
      for(const mode of ['flat','spatial','pulled'] as const){
        const original=states[mode];if(!original)continue;
        const binding=mode===states.active?active:change(original);
        updated[mode]=binding.pose;
        if(mode==='flat'&&states.flatAnnotations)updated.flatAnnotations=remapArtwork(states.flatAnnotations,original,binding);
        if(mode==='spatial'&&states.spatialAnnotations)updated.spatialAnnotations=remapArtwork(states.spatialAnnotations,original,binding);
      }
      next.paperStates=updated;
    }
    return next;
  }catch{
    // Projection and remapping are optional. Keep the original pose,
    // annotations and their revision together for normal later recalculation.
    return step;
  }
}
