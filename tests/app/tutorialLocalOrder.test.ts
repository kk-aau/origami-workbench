import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {catalog,compile,makeStep} from '../../src/tutorial/author/draft';
import {decodeDraft,encodeDraft} from '../../src/tutorial/author/storage';
import {insertPreset} from '../../src/tutorial/author/presets';
import type {EventEnvelope,Fields,ModuleContext} from '../../src/tutorial/contracts';
import {importDiagramProject} from '../../src/app/diagramProject';
import {DiagramLessonResults,parseTutorialResults} from '../../src/app/tutorialResults';
import {prepareDiagramLocalLayerProbe} from '../../src/app/diagramLocalLayerProbe';
import {buildDiagramPoseFold} from '../../src/app/diagramFoldGeometry';
import {layerTargetKeys} from '../../src/components/diagramLayerTargetKeys';
import {epsilonFor} from '../../src/core/geometry';
import type {Point} from '../../src/core/types';
import {geometryAdapter} from '../../src/tutorial/targets/adapter';
import {cpTargets} from '../../src/tutorial/targets/cp';

const read=(name:string)=>readFileSync('src/tutorial/library/guides/'+name,'utf8');
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const g=JSON.parse(read('layer-order.manifest.json'));
const draft=decodeDraft(read(g.draft)),course=compile(draft);
const raw=read(g.project),results=read(g.baked);
const store=new DiagramLessonResults(sha(raw),parseTutorialResults(results,sha(raw)));
const project=store.restore(importDiagramProject(raw)),step=project.steps[1],pose=step.pose!;
const probe=prepareDiagramLocalLayerProbe(pose);
const def=catalog.registry.get('core.layerOrder');
const record=(type:string,fields:Fields)=>({type,payload:{step:2,stepId:step.id,...fields}} as EventEnvelope);
test('第三课的工程、草稿、已发布定义和两种随课调整结果相互匹配',()=>{
  assert.equal(sha(raw),g.projectHash);
  assert.equal(sha(read(g.draft)),g.draftHash);
  assert.equal(sha(results),g.bakedHash);
  assert.equal(sha(JSON.stringify(course)),g.digest);
  assert.deepEqual(compile(decodeDraft(encodeDraft(draft))),course);
  assert.equal(course.steps.length,14);
  assert.deepEqual(course.steps.flatMap((s,i)=>s.resetPractice?[i+1]:[]),[10]);
  assert.equal(project.steps.length,2);assert.equal(step.id,project.activeStepId);
  assert.equal(project.steps[0].annotations?.filter(a=>a.kind==='line'&&a.style==='valley').length,2);
  assert.deepEqual(pose.sourceDoc.segments.filter(s=>s.assignment==='V').map(s=>[s.a,s.b]),[[[0,125],[125,0]],[[75,200],[200,75]]]);
  const keys=layerTargetKeys(buildDiagramPoseFold(pose).graph,epsilonFor(pose.sourceDoc),pose.sourceStateId);
  assert.ok(keys[2]);
  assert.equal(course.targets.find(t=>t.locator.anchor==='diagram.layers.select')?.locator.itemKey,keys[2]);
  for(const [point,expected] of [[[51,108],[0,1]],[[106,110],[0,2,1]],[[144,106],[2,1]]] as [Point,number[]][]){
    const item=probe.at(point)!;
    assert.equal(item.order.status,'ordered');
    if(item.order.status==='ordered')assert.deepEqual(item.order.topToBottom,expected);
  }
});
test('仅指定位置、当前步骤、正确局部层序的真实观察能解锁手动继续',()=>{
  const s=course.steps[1],m=s.modules.find(m=>m.type===def.type)!;
  const target=course.targets.find(t=>t.id===m.targetIds[0])!;
  const adapter=geometryAdapter({documentRef:s.documentRef,viewportId:s.viewportId,businessStepId:step.id,stateId:step.beforeId,
    phase:'main',revision:'one'},'main',()=>[2,0,0,2,120,200],()=>cpTargets(pose.sourceDoc,'one'));
  const ref=adapter.resolveTarget(target,[]);
  assert.equal(ref.status,'resolved');
  const detector=def.create({targets:()=>[ref],read:()=>step.id} as ModuleContext,m.config);
  const hit={point:[106,110],order:[1,3,2]};
  assert.equal(detector.event!(record('pointer.click',hit)),undefined);
  assert.equal(detector.event!(record('diagram.layersObserved',{...hit,stepId:'old'})),undefined);
  assert.equal(detector.event!(record('diagram.layersObserved',{...hit,point:[51,108]})),undefined);
  assert.equal(detector.event!(record('diagram.layersObserved',{...hit,order:[1,2]})),false);
  assert.equal(detector.event!(record('diagram.layersObserved',hit)),true);
  assert.equal(s.completion.mode,'hybrid');
});
test('应用上下关系和直接置顶必须对应各自的提交及已认证结果',()=>{
  let verified=false;
  const ctx={read:(key:string)=>key==='diagram.stepId'?step.id:verified} as ModuleContext;
  for(const n of [7,12]){
    const m=course.steps[n-1].modules.find(m=>m.type===def.type)!;
    const detector=def.create(ctx,m.config),action=n===7?'applyOrder':'moveTop';
    const input={action,face:3};
    verified=false;assert.equal(detector.event!(record('diagram.layerAction',input)),false);
    verified=true;assert.equal(detector.event!(record('diagram.layerAction',{action:n===7?'moveTop':'applyOrder',face:3})),undefined);
    if(n===12)assert.equal(detector.event!(record('diagram.layerAction',{action,face:1})),false);
    assert.equal(detector.event!(record('diagram.layerAction',input)),true);
  }
  const s=makeStep(course.steps[0]);
  insertPreset(s,'观察局部层序');
  assert.equal(s.practice,'isolated');
  assert.equal(s.modules.find(m=>m.type==='core.mouseGuide')?.config.gesture,'hover');
  assert.throws(()=>def.validateBindings?.({...def.defaults!(),order:'F1、F1'},[]),/不同/);
});
