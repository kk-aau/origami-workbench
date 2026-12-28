import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bakeLayers} from '../../scripts/bake-layer-guide';
import {DiagramLessonResults,parseTutorialResults,type TutorialLayerCommand} from '../../src/app/tutorialResults';
import {importDiagramProject} from '../../src/app/diagramProject';
import {applyDiagramLayerSolution,diagramLayerAnalysisKey} from '../../src/app/diagramLayerAnalysis';
import {prepareDiagramLocalLayerProbe} from '../../src/app/diagramLocalLayerProbe';

const raw=readFileSync('src/tutorial/library/guides/layer-order.project.json','utf8');
const source=createHash('sha256').update(raw).digest('hex');
const relative:TutorialLayerCommand={relativeConstraints:[{above:2,below:0}]};
const top:TutorialLayerCommand={layerAdjustment:{direction:'top',face:2,side:'front'}};

test('第三课重复生成一致，两个真实操作独立改变中央遮挡并保留各自的约束',()=>{
  const text=bakeLayers(raw);
  assert.equal(bakeLayers(raw),text);
  const pack=parseTutorialResults(text,source);
  assert.equal(pack.initial.length,2);
  assert.equal(pack.layers?.length,2);
  const player=new DiagramLessonResults(source,pack);
  const p=player.restore(importDiagramProject(raw));
  const order=(q:typeof p)=>prepareDiagramLocalLayerProbe(q.steps[1].pose!).at([106,110])?.order.topToBottom;
  assert.deepEqual(order(p),[0,2,1]);
  for(const command of [relative,top]){
    const result=player.lookupLayers(p,command)!;
    const required='relativeConstraints' in command?command.relativeConstraints:undefined;
    const next=applyDiagramLayerSolution(p,p.activeStepId,diagramLayerAnalysisKey(p,p.activeStepId)!,result,result.layers.solutionIndex!,required);
    assert.deepEqual(order(next),[2,0,1]);
    assert.deepEqual(next.steps[1].pose!.result.layers.relativeConstraints,required);
    assert.throws(()=>player.lookupLayers(next,command),/随课层序/);
    result.layers.faceOrders!.length=0;
    assert.ok(player.lookupLayers(p,command)!.layers.faceOrders!.length);
    assert.deepEqual(order(p),[0,2,1]);
  }
});

test('拒绝错误动作、过期纸面、损坏认证和重复标识，旧教材与作者试播保留求解入口',()=>{
  const pack=parseTutorialResults(bakeLayers(raw),source);
  const player=new DiagramLessonResults(source,pack);
  const p=player.restore(importDiagramProject(raw));
  for(const change of [{face:0},{direction:'up' as const},{side:'back' as const}]){
    assert.throws(()=>player.lookupLayers(p,{layerAdjustment:{...top.layerAdjustment,...change}}),/试播/);
  }
  assert.throws(()=>player.lookupLayers(p,{relativeConstraints:[{above:0,below:2}]}),/试播/);
  for(const mutate of [
    (q:typeof p)=>q.activeStepId=q.steps[0].id,
    (q:typeof p)=>q.steps[1].pose!.result.geometry.vertices[0][0]++,
    (q:typeof p)=>q.steps[1].pose!.result.layers.faceOrders!.reverse(),
    (q:typeof p)=>q.steps[1].pose!.result.layers.relativeConstraints=[{above:0,below:2}],
  ]){
    const q=structuredClone(p);
    mutate(q);
    assert.throws(()=>player.lookupLayers(q,top));
  }
  const old={...pack,layers:undefined};
  assert.equal(new DiagramLessonResults(source,old).lookupLayers(p,top),undefined);
  const empty={...pack,layers:[]};
  assert.throws(()=>new DiagramLessonResults(source,empty).lookupLayers(p,top),/试播/);
  assert.equal(new DiagramLessonResults(source,empty,true).lookupLayers(p,top),undefined);
  const first=pack.layers![0];
  assert.throws(()=>parseTutorialResults(JSON.stringify({...pack,layers:[first,first]}),source),/唯一/);
  first.result.layers.selfDiagnosis!.missingPairs=1;
  assert.throws(()=>new DiagramLessonResults(source,pack).lookupLayers(p,relative),/认证/);
});
