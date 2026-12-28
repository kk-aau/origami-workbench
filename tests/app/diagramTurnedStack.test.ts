import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {buildDiagramFold,polygonArea} from '../../src/core/geometry';
import {computeFlatFold,recomputeFlatLayers} from '../../src/core/flatFold';
import {flatLayerEdges} from '../../src/core/flatLayerOrder';
import {flatExactProof} from '../../src/core/flatExactProof';
import {adoptDiagramPose,createDiagramProject,updateDiagramFoldLink,advanceDiagramStep,type DiagramLineAnnotation} from '../../src/app/diagramProject';
import {pickDiagramFoldAnchor,diagramFoldStartingFace,alignDiagramFoldResult} from '../../src/app/diagramFoldLink';
import {reconcileDiagramFoldAnnotations} from '../../src/app/diagramFoldTransactions';
import {diagramStepLayerPlan} from '../../src/app/diagramStepInheritance';

type Action='valley'|'mountain'|'single'|'different axes'|'opposite directions';

function foldedCorner(action:Action){
  let id=0;
  const uid=()=>String(++id);
  let doc=blankDoc('两层纸尖',200,200),project=createDiagramProject(doc,uid);
  let result=computeFlatFold(doc,undefined,{flatCreases:'marks'});
  function line(n:number,style:'valley'|'mountain',foldFaces?:number[]):DiagramLineAnnotation{
    return {id:uid(),kind:'line',a:[n,200],b:[200,n],style,foldAction:'fold',color:'#293d35',width:.7,foldFaces};
  }
  function draw(lines:DiagramLineAnnotation[]){
    const step=project.steps.at(-1)!;
    project=adoptDiagramPose(project,step.id,step.beforeId,result);
    const pose=project.steps.at(-1)!.pose!,fixed=pickDiagramFoldAnchor(pose,[150,120]);
    project=updateDiagramFoldLink(project,step.id,{enabled:true,layers:'all',selectedFaces:[],fixed});
    project=reconcileDiagramFoldAnnotations(project,step.id,lines);
    doc=project.states.find(t=>t.id===step.afterId)!.doc;
    project=advanceDiagramStep(project,uid);
    const startingFace=diagramFoldStartingFace(doc,fixed);
    const raw=computeFlatFold(doc,undefined,{flatCreases:'marks',startingFace,solutionIndex:0,timeoutMs:Infinity});
    assert.equal(raw.geometry.status,'ready',raw.geometry.message);
    result=alignDiagramFoldResult(doc,raw,fixed);
    return pose;
  }
  draw([line(0,'valley')]);
  assert.equal(result.layers.status,'solved');
  const graph=buildDiagramFold(doc).graph;
  const [upper,lower]=[0,200].map(x=>graph.faces_vertices!.findIndex(face=>face.some(v=>graph.vertices_coords[v][0]===x&&graph.vertices_coords[v][1]===x)));
  const lines=action==='single'?[line(150,'valley',[upper])]:
    action==='different axes'?[line(150,'valley',[upper]),line(160,'valley',[lower])]:
    action==='opposite directions'?[line(150,'valley',[upper]),line(150,'mountain',[lower])]:
    [line(150,action)];
  const pose=draw(lines);
  return {pose,doc,result};
}

for(const action of ['valley','mountain'] as const)test('turning both corners together reverses their order for '+action,()=>{
  const {pose,doc,result}=foldedCorner(action);
  const saved=structuredClone({pose,doc,result}),graph=buildDiagramFold(doc).graph;
  // Material x+y separates the two original halves and both new tips.
  const sums=graph.faces_vertices!.map(face=>face.reduce((sum,v)=>{
    const [x,y]=graph.vertices_coords[v];return sum+x+y;
  },0)/face.length);
  const [upperTip,upperBase,lowerBase,lowerTip]=[...sums.keys()].sort((a,b)=>sums[a]-sums[b]);
  assert.equal(sums.length,4);
  assert.ok(sums[upperTip]<50&&sums[upperBase]<200&&sums[lowerBase]>200&&sums[lowerTip]>350);
  const plan=diagramStepLayerPlan(pose,doc,result);
  assert.ok(plan.stationary.some(e=>e.below===lowerBase&&e.above===upperBase));
  assert.ok(plan.turned.some(e=>e.below===upperTip&&e.above===lowerTip));
  const solved=recomputeFlatLayers(result,{solutionIndex:0,layerPreferences:[...plan.stationary,...plan.turned]},doc);
  const {geometry,layers}=solved;
  assert.equal(layers.status,'solved',layers.message);
  assert.equal(layers.selfDiagnosis?.status,'verified');
  assert.ok(flatExactProof(solved));
  assert.equal(layers.solutionCountExact,'2');
  assert.equal(layers.solutionIndex,1);
  const replay=recomputeFlatLayers(result,{solutionIndex:layers.solutionIndex},doc);
  assert.deepEqual(replay.layers.faceOrders,layers.faceOrders);
  const normals=geometry.faces.map(face=>Math.sign(polygonArea(face.map(v=>geometry.vertices[v]))));
  const edges=flatLayerEdges(layers.faceOrders!,normals);
  const stack=action==='valley'?[lowerBase,upperBase,upperTip,lowerTip]:[upperTip,lowerTip,lowerBase,upperBase];
  assert.equal(edges.length,6);
  for(const [i,below] of stack.entries())for(const above of stack.slice(i+1)){
    assert.ok(edges.some(([a,b])=>a===below&&b===above),below+' must be below '+above);
  }
  assert.deepEqual(geometry.faces,result.geometry.faces);
  assert.deepEqual(geometry.vertices,result.geometry.vertices);
  assert.deepEqual({pose,doc,result},saved);
});

for(const action of ['single','different axes','opposite directions'] as const)test('no shared turn preference for '+action,()=>{
  const {pose,doc,result}=foldedCorner(action);
  assert.equal(result.geometry.faces.length,action==='single'?3:4);
  assert.deepEqual(diagramStepLayerPlan(pose,doc,result).turned,[]);
});
