import test from 'node:test';
import assert from 'node:assert/strict';
import {candidate,reference} from '../../src/tutorial/targets/cp';
import {coordinatesFrom} from '../../src/tutorial/author/resultCoordinates';
import {insertPreset,presetAvailable,presetFor} from '../../src/tutorial/author/presets';
import {makeStep,AuthorHistory,compile,catalog} from '../../src/tutorial/author/draft';
import {setDiagramStep} from '../../src/tutorial/author/commands';
import {decodeDraft,encodeDraft} from '../../src/tutorial/author/storage';
import {builtinSources,checkedSources} from '../../src/tutorial/author/sources';
import {builtinCopy} from '../../src/components/tutorialAuthor/composerLibraryData';
import {guardDiagramEntry,diagramGuard,blockedDiagramCommand,expectsFixedPrompt} from '../../src/tutorial/stepCommand';
import {cpAdapter} from '../../src/tutorial/targets/adapter';
import {importDiagramProject} from '../../src/app/diagramProject';
import type {ModuleContext,EventEnvelope,Fields,Json} from '../../src/tutorial/contracts';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Properties} from '../../src/components/tutorialAuthor/Properties';
const view={workspaceId:'diagram' as const,documentRef:'doc',viewportId:'diagram-main',revision:'r'};

test('折序坐标从拾取时的实际投影提取，不解析量化签名',()=>{
 const edge=reference(candidate('edge',{endpoints:'0,0;1,1'},[[[5,6],[9,10]]],''),view);
 assert.deepEqual(coordinatesFrom(edge,'line'),{checkLine:true,x1:5,y1:6,x2:9,y2:10});
 assert.equal(coordinatesFrom(edge,'start'),undefined);
 const point=reference(candidate('point',{position:'0,1'},[[[-2,0]]],''),view);
 assert.deepEqual(coordinatesFrom(point,'start'),{checkLine:true,x1:-2,y1:0});
 assert.deepEqual(coordinatesFrom(point,'end'),{checkLine:true,x2:-2,y2:0});
 assert.equal(coordinatesFrom({...point,geometryHint:undefined},'side'),undefined);
 assert.deepEqual(coordinatesFrom({...point,kind:'region',locator:{shape:'rectangle',points:[[2,4],[6,10]]}},'side'),{checkSide:true,x:4,y:7});
});
test('折序检测组合无需绑定目标，完成条件引用对应模块',()=>{
 for(const [name,type] of [['观看步骤动画','core.stepAnimation'],['折序结果检测','core.diagramResult'],['表层观察与选面','core.paperScope']] as const){
   const step=makeStep(view);
   assert.equal(presetAvailable(name,step,new Set()),false);
   assert.equal(presetFor(type,undefined),name);
   insertPreset(step,name);
   assert.equal(step.practice,'isolated');
   assert.equal(step.modules[1].type,type);
   assert.deepEqual(step.modules[1].targetIds,[]);
   assert.deepEqual(step.completion,{mode:'condition',condition:{op:'leaf',moduleId:step.modules[1].id}});
 }
});

const read=(path:string)=>readFileSync('src/tutorial/library/guides/'+path,'utf8');
const g=JSON.parse(read('fold-effects.manifest.json'));
const draft=()=>decodeDraft(read(g.draft));
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
test('旧课的绘线属性显示默认纸层数，读取面板不会改写历史摘要',()=>{
  const original=draft(),m=original.steps.flatMap(s=>s.modules).find(m=>m.type==='core.diagramResult'&&m.config.checkLine)!;
  assert.ok(!Object.hasOwn(m.config,'layerCount'));
  const markup=renderToStaticMarkup(createElement(Properties,{m,detectors:[m],set:()=>assert.fail()}));
  assert.match(markup,/整条折线作用纸层数[^>]+value="0"/);
  assert.doesNotMatch(markup,/value="undefined"/);
  assert.equal(hash(JSON.stringify(compile(original))),g.digest);
});
test('第二课的第 1 步已对折，初始工程只含两层三角形，两轮绘制在同一位置',()=>{
  const meta=JSON.parse(read('stacked-corner.manifest.json'));
  const project=importDiagramProject(read(meta.project));
  const course=compile(decodeDraft(read(meta.draft)));
  assert.equal(hash(read(meta.project)),meta.projectHash);
  assert.equal(hash(read(meta.draft)),meta.draftHash);
  assert.equal(hash(JSON.stringify(course)),meta.digest);
  assert.equal(project.steps.length,1);
  const step=project.steps[0];
  assert.equal(project.activeStepId,step.id);
  assert.equal(step.pose?.result.geometry.faces.length,2);
  assert.equal(step.annotations?.length??0,0);
  assert.equal(step.foldLink?.layers,'all');
  assert.equal(step.foldLink?.fixed,undefined);
  const results=course.steps.flatMap(s=>s.modules.filter(m=>m.type==='core.diagramResult').map(m=>m.config));
  const round=['drawn','fixed-required','fixed','solved'];
  assert.deepEqual(results.map(c=>c.result),[...round,...round]);
  assert.ok(results.every(c=>c.step===1&&c.checkLine&&c.x1===150&&c.y1===200&&c.x2===200&&c.y2===150));
  assert.ok(results.slice(0,4).every(c=>c.layerCount===2));
  assert.equal(results[3].requireStackTurn,true);
  assert.ok(results.slice(4).every(c=>c.layerCount===1&&c.requireTopLayer));
  assert.equal(course.steps.length,19);
  assert.deepEqual(course.steps.flatMap((s,i)=>s.resetPractice?[i]:[]),[9]);
  assert.deepEqual(course.steps.flatMap(s=>s.modules.filter(m=>m.type==='core.paperScope').map(m=>m.config.action)),['openScope','observeTop','selectTop']);
  assert.equal(course.steps[10].modules.find(m=>m.type==='core.mouseGuide')?.config.gesture,'hover');
  const face=course.targets.find(t=>t.kind==='material-face');
  assert.equal(face?.stateId,step.afterId);
  assert.equal(face?.phase,'after');
  assert.equal(face?.businessStepId,step.id);
  assert.equal(course.targets.find(t=>t.locator.anchor==='diagram.cp.faces')?.locator.itemKey,step.afterId);
  assert.ok(course.steps.every(s=>s.practice==='isolated'&&!s.allowSkip));
  assert.equal(project.states[0].doc.segments.filter(l=>l.assignment==='V').length,1);
  assert.deepEqual(project.states[1].doc.segments,project.states[0].doc.segments);
});
test('选面课区分开启、悬停和单独选中表层，拒绝错误纸面、过期步骤及多选',()=>{
  const def=catalog.registry.get('core.paperScope');
  const ctx={read:(key:string)=>key==='diagram.stepId'?'active-step':undefined} as ModuleContext;
  const detect=(action:string)=>def.create(ctx,{...def.defaults!(),action});
  const open=detect('openScope'),hover=detect('observeTop'),select=detect('selectTop');
  const event=(type:string,payload:Fields={})=>({type,payload:{step:1,stepId:'active-step',phase:'after',...payload}} as EventEnvelope);
  assert.equal(open.event!(event('ui.activated')),undefined);
  assert.equal(open.event!(event('diagram.scopeOpened',{open:true,phase:'before'})),false);
  assert.equal(open.event!(event('diagram.scopeOpened',{open:true})),true);
  const sample={top:2,depth:3,face:2,highlighted:true};
  for(const bad of [{depth:1},{face:0},{highlighted:false},{stepId:'old'}])
    assert.equal(hover.event!(event('diagram.surfaceObserved',{...sample,...bad})),false);
  assert.equal(hover.event!(event('diagram.surfaceObserved',sample)),true);
  assert.equal(select.event!(event('diagram.surfaceObserved',sample)),undefined);
  const scope={...sample,observed:2,selected:[2]};
  for(const bad of [{observed:1},{selected:[2,0]},{selected:[]},{face:0,selected:[0]},{phase:'before'},{step:2}])
    assert.equal(select.event!(event('diagram.scopeSelected',{...scope,...bad})),false);
  assert.equal(select.event!(event('diagram.scopeSelected',scope)),true);
});
test('作者开启只折表层须核对作用层数，教学预览中的鼠标不生成悬停事件',()=>{
  const def=catalog.registry.get('core.diagramResult');
  assert.throws(()=>def.validateBindings?.({...def.defaults!(),checkLine:false,requireTopLayer:true},[]),/表层/);
  assert.throws(()=>def.validateBindings?.({...def.defaults!(),checkLine:true,x2:5,layerCount:2,requireTopLayer:true},[]),/表层/);
  const hover=catalog.registry.get('core.paperScope').create({read:()=>undefined} as ModuleContext,{action:'observeTop',step:1});
  assert.equal(hover.event!({type:'pointer.click',payload:{}} as EventEnvelope),undefined);
});
test('内置课只带一张空白纸，两次观看和两次固定来自独立学习动作',()=>{
  const doc=compile(draft()),p=importDiagramProject(read(g.project));
  assert.equal(hash(read(g.project)),g.projectHash);
  assert.equal(hash(read(g.draft)),g.draftHash);
  assert.equal(hash(JSON.stringify(doc)),g.digest);
  assert.equal(p.steps.length,1);
  assert.ok(!p.steps[0].foldLink?.fixed);
  assert.ok(p.states.every(s=>!s.doc.segments.some(l=>l.assignment!=='B')));
  assert.ok(doc.steps.every(s=>!s.allowSkip&&s.practice==='isolated'));
  const modules=doc.steps.flatMap(s=>s.modules);
  assert.deepEqual(modules.filter(m=>m.type==='core.stepAnimation').map(m=>m.config.step),[1,2]);
  assert.deepEqual(modules.filter(m=>m.type==='core.diagramResult').map(m=>m.config.result),
    ['drawn','solved','drawn','fixed-required','fixed','solved','deleted','fixed','solved']);
  assert.equal(doc.steps.filter(s=>expectsFixedPrompt(doc,s.id)).length,1);
  for(const s of doc.steps.filter(s=>s.completion.mode!=='manual')){
    for(const type of ['core.highlight','core.mouseGuide','core.text'])assert.ok(s.modules.some(m=>m.type===type),s.name);
  }
});
test('作者副本保留独立练习来源，改文案仍可试播，改位置需重新验证',async()=>{
  const copy=builtinCopy(draft());
  const proof=await builtinSources(copy,{number:1,created:g.revision,id:g.releaseId,digest:g.digest,draft:g.draftHash,steps:g.steps,snapshot:g.projectHash,
    sources:[{workspace:'diagram',document:copy.steps[0].documentRef,hash:g.projectHash,viewports:['diagram-main','diagram-window']}]});
  copy.steps[0].modules.find(m=>m.type==='core.text')!.config.body='请点击谷线。';
  assert.equal((await checkedSources(decodeDraft(encodeDraft(copy)),proof))[0].hash,g.projectHash);
  copy.targets.find(t=>t.kind==='point')!.locator.x=10;
  await assert.rejects(checkedSources(copy,proof),/验证/);
});
test('绑定学员生成的步骤能撤销、重做和重开，不能跨工程、分支、折序步号复用',()=>{
  const h=new AuthorHistory();h.replace(draft());
  const point=h.current.targets.find(t=>t.kind==='point')!;
  const step=h.current.steps.find(s=>s.modules.some(m=>m.targetIds.includes(point.id)))!;
  h.change(d=>setDiagramStep(d,step.id,point.id,2));
  const bound=()=>h.current.targets.find(t=>t.id===point.id)!;
  assert.equal(bound().diagramStep,2);h.undo();assert.equal(bound().diagramStep,1);h.redo();
  const t=compile(decodeDraft(encodeDraft(h.current))).targets.find(t=>t.id===point.id)!;
  const p=importDiagramProject(read(g.project));
  const scope={documentRef:t.documentRef,viewportId:t.viewportId,practiceStep:2,revision:'1',phase:'main' as const,stateId:'real-CP',businessStepId:'real-step'};
  const resolve=(delta:Partial<typeof scope>&{branchId?:string})=>cpAdapter(p.states[0].doc,{...scope,...delta},'workbench',()=>[1,0,0,1,0,0]).resolveTarget(t,[]).status;
  assert.equal(resolve({}),'resolved');
  for(const delta of [{practiceStep:1},{practiceStep:undefined},{documentRef:'other'},{branchId:'fork'}])assert.equal(resolve(delta),'missing');
  assert.throws(()=>h.change(d=>setDiagramStep(d,step.id,t.id,0)),/步号/);
  bound().stateId='other';assert.throws(()=>compile(h.current),/不能与固定步骤身份混用/);
});
test('播放完成、关闭、步号和步骤身份均需吻合。已撤销的线不会通过结果检查',()=>{
  const data:Record<string,Json>={'diagram.stepId':'live','diagram.result':true};
  const ctx={read:(k:string)=>data[k]} as ModuleContext;
  const event=(type:string,payload:Fields)=>({type,payload} as EventEnvelope);
  const watch=catalog.registry.get('core.stepAnimation'),instance=watch.create(ctx,watch.defaults!());
  const answer=(step:number,stepId:string,complete:boolean)=>instance.event!(event('business.animationClosed',{step,stepId,complete}));
  assert.equal(answer(1,'live',false),false);assert.equal(answer(1,'other',true),false);assert.equal(answer(2,'live',true),false);
  assert.equal(answer(1,'live',true),true);
  const result=catalog.registry.get('core.diagramResult');
  const line=result.create(ctx,{...result.defaults!(),result:'drawn',style:'valley',effect:'precrease'});
  data['drawing.line/abc']={style:'valley',foldAction:'fold'};
  assert.equal(line.event!(event('diagram.lineCommitted',{id:'abc'})),false);
  data['drawing.line/def']={style:'valley',foldAction:'precrease'};
  assert.equal(line.event!(event('diagram.lineCommitted',{id:'def'})),true);
  delete data['drawing.line/def'];assert.equal(line.current!(),false);
});
test('学员选错固定侧不能切步，旧访问释放不干扰新访问',()=>{
  const steps=compile(draft()).steps;
  const start=(type:string)=>guardDiagramEntry('p',steps.find(s=>s.modules.some(m=>m.config.result===type)));
  const release=start('fixed');assert.ok(blockedDiagramCommand('p','next'));
  assert.equal(blockedDiagramCommand('other','next'),undefined);
  const stop=start('deleted');release();
  assert.ok(blockedDiagramCommand('p','next'));assert.equal(blockedDiagramCommand('p','delete'),undefined);
  stop();assert.equal(diagramGuard('p'),undefined);
});
