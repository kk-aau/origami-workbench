import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {catalog,compile} from '../../src/tutorial/author/draft';
import {decodeDraft,encodeDraft} from '../../src/tutorial/author/storage';
import {DiagramLessonResults,parseTutorialResults} from '../../src/app/tutorialResults';
import {importDiagramProject} from '../../src/app/diagramProject';
import {mapDiagramCPFaceScope} from '../../src/app/diagramCPSelection';
import {prepareDiagramLocalLayerProbe} from '../../src/app/diagramLocalLayerProbe';
import {cpAdapter} from '../../src/tutorial/targets/adapter';
import type {EventEnvelope,Fields,ModuleContext} from '../../src/tutorial/contracts';
import {validateTutorialAnimation} from '../../src/app/tutorialAnimation';
import {checkDiagramResult,type DiagramResultConfig} from '../../src/app/diagramFoldEffectChecks';
import {lesson4Transitions} from '../../scripts/bake-multilayer-guide';

const read=(name:string)=>readFileSync('src/tutorial/library/guides/'+name,'utf8');
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const guide=JSON.parse(read('multilayer-valley.manifest.json'));
const draft=decodeDraft(read(guide.draft)),course=compile(draft);
const project=read(guide.project),raw=read(guide.baked);
const results=new DiagramLessonResults(sha(project),parseTutorialResults(raw,sha(project)));
const initial=results.restore(importDiagramProject(project));
const [first,second]=initial.steps,[,before,after]=initial.states;

test('第四课打开时先显示方纸与原折痕，再进入右侧有四层的三角形',()=>{
  assert.equal(sha(project),guide.projectHash);
  assert.equal(sha(read(guide.draft)),guide.draftHash);
  assert.equal(sha(raw),guide.bakedHash);
  assert.equal(sha(JSON.stringify(course)),guide.digest);
  assert.deepEqual(compile(decodeDraft(encodeDraft(draft))),course);
  assert.equal(initial.activeStepId,first.id);
  assert.equal(initial.steps.length,2);
  assert.equal(first.pose!.result.geometry.faces.length,1);
  assert.equal(first.orientationLocked,true);
  assert.equal(first.afterId,second.beforeId);
  assert.equal(second.pose!.result.geometry.faces.length,6);
  assert.equal(second.annotations?.length??0,0);
  const local=prepareDiagramLocalLayerProbe(second.pose!).at([140,180])!;
  assert.equal(local.order.status,'ordered');
  if(local.order.status==='ordered')assert.deepEqual(local.order.topToBottom,[0,2,3,4]);
  assert.equal(course.steps.length,16);
  assert.deepEqual(course.steps.flatMap((s,i)=>s.modules.filter(m=>m.type==='core.stepAnimation').map(m=>[i+1,m.config.step])),[[2,1],[12,2]]);
  assert.ok(validateTutorialAnimation(initial,first.id,results.animation(initial,first.id)));
  const {drawn,anchored,doc}=lesson4Transitions(initial);
  assert.ok(validateTutorialAnimation(drawn,second.id,results.animation(drawn,second.id)));
  assert.ok(results.lookup(anchored,doc)?.result);
  const line=course.steps[10].modules.find(m=>m.type==='core.diagramResult')!;
  assert.ok(checkDiagramResult(drawn,line.config as DiagramResultConfig));
  const fix=course.steps[13].modules.find(m=>m.type==='core.diagramResult')!;
  assert.ok(checkDiagramResult(anchored,fix.config as DiagramResultConfig));
});

test('CP 索引按材料身份映射到工作区，拖选和分次选取仅接受准确的两面',()=>{
  const stage=course.steps[6],detector=stage.modules.find(m=>m.type==='core.paperScope')!;
  const refs=detector.targetIds.map(id=>course.targets.find(t=>t.id===id)!);
  const adapter=cpAdapter(after.doc,{documentRef:stage.documentRef,viewportId:'card-after',
    businessStepId:second.id,stateId:after.id,phase:'after',revision:String(after.revision)},'workspace',()=>[1,0,0,1,0,0]);
  const resolved=refs.map(ref=>adapter.resolveTarget(ref,[]));
  assert.deepEqual(resolved.map(r=>r.status==='resolved'&&r.geometry.cpFace),[0,2]);
  let selected:number[]=[];
  const ctx={targets:()=>resolved,read:(key:string,fields?:Fields)=>{
    if(key==='diagram.stepId')return second.id;
    if(key==='diagram.scopeTargets'&&fields?.afterId===after.id)
      return {expected:mapDiagramCPFaceScope(second.pose!,after,fields.indices as number[],before),selected};
  }} as ModuleContext;
  const def=catalog.registry.get(detector.type),check=def.create(ctx,detector.config);
  const event=(payload:Fields={},type='diagram.scopeChanged')=>({type,payload:{phase:'after',stepId:second.id,step:2,afterId:after.id,...payload}} as EventEnvelope);
  for(selected of [[],[0],[2],[0,3],[0,1,2],[3,4]])assert.equal(check.event!(event()),false);
  for(selected of [[0,2],[2,0]])assert.equal(check.event!(event()),true);
  assert.equal(check.event!(event({},'pointer.click')),undefined);
  assert.equal(check.event!(event({phase:'before'})),undefined);
  assert.equal(check.event!(event({stepId:first.id})),undefined);
  assert.equal(check.event!(event({afterId:before.id})),false);
  assert.throws(()=>def.validateBindings?.(detector.config,[]),/材料面/);
  assert.throws(()=>def.validateBindings?.(detector.config,[{...refs[0],kind:'cp-region'}]),/材料面/);
  assert.throws(()=>catalog.registry.get('core.diagramResult').validateBindings?.({
    checkLine:true,layerCount:2,foldedFaces:'F1、F1'},[]),/面号/);
});
