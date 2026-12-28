import {computeFlatFold,recomputeFlatLayers} from '../core/flatFold';
import {flatLayerOrder} from '../core/flatLayerOrder';
import {buildFold,distance,epsilonFor} from '../core/geometry';
import {validateLayerOrders} from '../core/layerSolutions';
import {checkedSnapshotModel} from '../core/modelSnapshot';
import {relativeLayerConstraintsMatch} from '../core/relativeLayerConstraints';
import type {Doc,FlatFoldResult} from '../core/types';
import {alignDiagramFoldResult,diagramFoldStartingFace} from './diagramFoldLink';
import type {DiagramFoldAnchor} from './diagramFoldLinkTypes';
import type {DiagramPose} from './diagramProject';
import {diagramStepLayerPlan} from './diagramStepInheritance';

/** Offline guide authoring only. Match the flat workspace's fixed-side and layer choices. */
export function prepareTutorialFold(doc:Doc,fixed?:DiagramFoldAnchor,previous?:DiagramPose,startingFace?:number):FlatFoldResult {
  const initial=computeFlatFold(doc,undefined,{flatCreases:'marks',startingFace:fixed?diagramFoldStartingFace(doc,fixed):startingFace});
  const result=fixed?alignDiagramFoldResult(doc,initial,fixed):initial;
  const moved=result.layers.status==='unknown'||result.geometry.vertices.some(([x,y],i)=>
    x!==initial.geometry.vertices[i][0]||y!==initial.geometry.vertices[i][1]);
  let answer=result;
  if(previous&&result.geometry.status==='ready'){
    const {stationary,turned}=diagramStepLayerPlan(previous,doc,result,!result.layers.constraints?.length);
    const preferences=[...stationary,...turned];
    const matches=(r:FlatFoldResult,wanted:typeof preferences)=>r.layers.status==='solved'&&
      r.layers.selfDiagnosis?.status==='verified'&&relativeLayerConstraintsMatch(r.geometry.vertices,r.geometry.faces,r.layers.faceOrders??[],wanted);
    const choose=(wanted:typeof preferences)=>!moved&&!result.layers.constraints?.length&&result.layers.solutionIndex===0&&matches(result,wanted)
      ?result:recomputeFlatLayers(result,{solutionIndex:0,layerPreferences:wanted,constraints:result.layers.constraints},doc);
    if(preferences.length){
      answer=choose(preferences);
      if(turned.length&&stationary.length&&!matches(answer,preferences)&&!matches(answer,stationary))answer=choose(stationary);
    }else if(moved)answer=recomputeFlatLayers(result,{solutionIndex:result.layers.solutionIndex??0},doc);
  }else if(moved)answer=recomputeFlatLayers(result,{solutionIndex:result.layers.solutionIndex??0},doc);
  return hydrateTutorialFold(doc,answer);
}

/** Only for bundled guides after the caller authenticates the payload and matches
 * the source CP fingerprint. Structural checks alone cannot prove a layer solve. */
export function hydrateTutorialFold(doc:Doc,stored:FlatFoldResult):FlatFoldResult {
  const {geometry:g,layers:l}=stored;
  if(g.modified||g.graph?.zhezhi_flatCreases!=='marks'||g.sourceEpsilon!==epsilonFor(doc)||
     l.status!=='solved'||l.selfDiagnosis?.status!=='verified'||l.selfDiagnosis.missingPairs!==0||
     l.solutionIndex===undefined||!Number.isSafeInteger(l.solutionIndex)||l.solutionIndex<0||!l.faceOrders||!l.faceOrder||
     !Array.isArray(stored.warnings)||stored.warnings.some(w=>typeof w!=='string')||
     typeof g.message!=='string'||typeof l.message!=='string')throw Error('教材平折结果缺少完整认证。');
  checkedSnapshotModel(doc,stored);
  validateLayerOrders(l.faceOrders,g.faces.length);
  const order=flatLayerOrder(g.vertices,g.faces,l.faceOrders);
  if(order.length!==g.faces.length||JSON.stringify(order)!==JSON.stringify(l.faceOrder))throw Error('教材纸层显示顺序与认证关系不一致。');
  const {graph}=buildFold(doc,{flatCreases:'marks'});
  for(const [a,b] of graph.edges_vertices){
    if(Math.abs(distance(graph.vertices_coords[a],graph.vertices_coords[b])-distance(g.vertices[a],g.vertices[b]))>g.sourceEpsilon*20)
      throw Error('教材折后边长与当前纸张不一致。');
  }
  const result=structuredClone(stored);
  result.geometry.graph={...graph,vertices_coords:result.geometry.vertices,
    edges_foldAngle:graph.edges_assignment.map(a=>a==='M'?-180:a==='V'||a==='U'?180:0),
    frame_classes:['foldedForm'],frame_attributes:['2D']};
  return result;
}
