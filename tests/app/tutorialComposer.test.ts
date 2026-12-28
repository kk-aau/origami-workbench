import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {AuthorHistory,blank,compile,makeModule,makeStep,catalog} from '../../src/tutorial/author/draft';
import {nodeKey,endpoint,project} from '../../src/tutorial/author/graph';
import {connect,ConnectionError} from '../../src/tutorial/author/connections';
import {bindRows,copyStep,duplicateModule,mergeNext,removeModule,removeTarget,replaceDetector,splitStep} from '../../src/tutorial/author/commands';
import {decodeDraft,encodeDraft} from '../../src/tutorial/author/storage';
import {FlowRuntime} from '../../src/tutorial/runtime';
import {WorkspaceAdapterRegistry,type Condition,type TargetRef} from '../../src/tutorial/contracts';

import {executeStructure} from '../../src/tutorial/author/structure';

const view={workspaceId:'diagram',documentRef:'sample',viewportId:'main'};
const allCaps=new Set([...catalog.software,...catalog.definitions].flatMap(d=>d.capabilities));
function setup(){
  const d=blank(),s=makeStep(view),detect=makeModule('core.clickCheck'),other=makeModule('core.clickCheck'),visual=makeModule('core.highlight');
  const ref:TargetRef={...view,id:'corner',kind:'point',locator:{vertexId:'v1'}};
  d.targets=[ref];d.names[ref.id]='角点';
  for(const m of [detect,other,visual])m.targetIds=[ref.id];
  s.modules=[detect,other,visual];d.steps=[s];
  const leaf=():Condition=>({op:'leaf',moduleId:detect.id});
  s.completion={mode:'condition',condition:{op:'sequence',children:[leaf(),leaf()]}};
  const h=new AuthorHistory();h.replace(d);
  const mod=(id:string,port:string)=>endpoint(nodeKey('module',s.id,id),port);
  return {h,s,detect,other,visual,ref,mod};
}
const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
for(const base of ['diagram-line','diagram','edit'])test(base+' 历史发行稿保持预存正式摘要与来源快照',()=>{
  const read=(file:string)=>readFileSync('tests/fixtures/legacy-tutorial-guides/'+file,'utf8');
  const g=JSON.parse(read(base+'.manifest.json')),raw=read(g.draft),h=new AuthorHistory();h.replace(decodeDraft(raw));
  assert.equal(hash(raw),g.draftHash);assert.equal(hash(read(g.project)),g.projectHash);
  const doc=compile(h.current),steps=h.current.steps,n=project(h.current).nodes[1];
  h.layout(h.revision,p=>{p.main.nodes[n.id]={x:299,y:-70,collapsed:true};p.main.viewport={x:-2,y:3,zoom:0.75};});
  assert.equal(h.current.steps,steps);assert.equal(project(h.current).nodes[1].placement.collapsed,true);
  const encoded=JSON.parse(encodeDraft(h.current));assert.equal(encoded.version,2);assert.equal(encoded.draft.presentation,undefined);
  assert.deepEqual(compile(decodeDraft(JSON.stringify(encoded))),doc);assert.equal(hash(JSON.stringify(doc)),g.digest);
  assert.deepEqual(compile(decodeDraft(JSON.stringify(doc))),doc);
  h.undo();assert.equal(h.current.presentation,undefined);h.redo();assert.equal(h.current.steps,steps);
});
test('图投影同一检测实例、独立 sequence 槽、端口、默认并行与控制顺序',()=>{
  const {h,s,detect,visual}=setup(),main=project(h.current),sub=project(h.current,s.id);
  assert.deepEqual(main.nodes.map(n=>n.family),['structure','step','structure']);assert.equal(main.edges.length,2);
  assert.equal(main.nodes[1].ports.find(p=>p.id==='named-out')?.reserved,true);
  assert.equal(sub.nodes.filter(n=>n.moduleId===detect.id).length,1);
  assert.equal(sub.nodes.find(n=>n.moduleId===visual.id)?.family,'module');assert(!sub.edges.some(e=>e.kind==='after'));
  assert.deepEqual(sub.nodes.filter(n=>n.occurrence?.length).map(n=>n.occurrence),[[0],[1]]);
  assert.equal(new Set(sub.edges.map(e=>e.id)).size,sub.edges.length);assert.deepEqual(sub.issues,[]);
});
test('同一步重新绑定检测槽只改该 occurrence；启动依赖与反馈引用写回原字段',()=>{
  const {h,s,detect,other,visual,mod}=setup();
  const feedback=makeModule('core.feedback');h.change(d=>d.steps[0].modules.push(feedback));
  for(const [from,to] of [[mod(other.id,'result'),endpoint(nodeKey('condition',s.id,1),'leaf')],[mod(detect.id,'satisfied'),mod(visual.id,'activation.in')],[mod(other.id,'result'),mod(feedback.id,'config.sourceModule')]]){
    connect(h,h.revision,{stepId:s.id,from,to},allCaps);
  }
  const step=compile(h.current).steps[0];
  assert.deepEqual(step.completion,{mode:'condition',condition:{op:'sequence',children:[{op:'leaf',moduleId:detect.id},{op:'leaf',moduleId:other.id}]}});
  assert.equal(step.modules[2].after,detect.id);assert.equal(step.modules[3].config.sourceModule,other.id);
});
test('拒绝错口、跨步、跨文档、缺能力、依赖循环及过期提交；保留原引用与历史',()=>{
  const {h,s,detect,other,visual,mod,ref}=setup();
  const foreign={...ref,id:'elsewhere',documentRef:'another'};
  h.change(d=>{d.targets.push(foreign);d.names[foreign.id]='远端';});
  connect(h,h.revision,{stepId:s.id,from:mod(detect.id,'satisfied'),to:mod(other.id,'activation.in')},allCaps);
  const old=h.current,rev=h.revision;
  for(const [from,to,caps] of [
    [mod(other.id,'satisfied'),mod(detect.id,'activation.in'),allCaps],
    [mod(visual.id,'result'),mod(other.id,'activation.in'),allCaps],
    [endpoint(nodeKey('module','other',detect.id),'satisfied'),mod(other.id,'activation.in'),allCaps],
    [endpoint(nodeKey('target',s.id,foreign.id),'target.out'),mod(visual.id,'target.in'),allCaps],
    [endpoint(nodeKey('target',s.id,ref.id),'target.out'),mod(visual.id,'target.in'),new Set<string>()],
  ] as const)assert.throws(()=>connect(h,rev,{stepId:s.id,from,to,targets:[foreign.id]},caps),e=>e instanceof ConnectionError&&!!e.detail.edgeId&&e.detail.stepId===s.id);
  assert.throws(()=>h.change(d=>{d.title='过期';},rev-1));assert.equal(h.current,old);assert.equal(h.revision,rev);
  assert.throws(()=>h.layout(rev,p=>{p.main.viewport={x:0,y:0,zoom:NaN};}));assert.equal(h.current,old);
});
test('共用目标保持类型和引用；集合循环拒绝；删除前列出引用',()=>{
  const {h,s,visual,ref,mod}=setup();
  const second={...ref,id:'second'},collection:TargetRef={...ref,id:'set',kind:'collection',locator:{},members:[ref.id]};
  h.change(d=>{d.targets.push(second,collection);Object.assign(d.names,{second:'另一点',set:'点集'});});
  connect(h,h.revision,{stepId:s.id,targets:['second'],from:endpoint(nodeKey('target',s.id,'second'),'target.out'),to:mod(visual.id,'target.in')},allCaps);
  assert.deepEqual(h.current.steps[0].modules[2].targetIds,[ref.id,second.id]);
  const old=h.current;assert.throws(()=>h.change(d=>removeTarget(d,ref.id)));assert.equal(h.current,old);
  assert.throws(()=>connect(h,h.revision,{stepId:s.id,targets:['set'],from:endpoint(nodeKey('target',s.id,'set'),'target.out'),to:endpoint(nodeKey('target',s.id,'set'),'members')},allCaps),/成环/);
  h.change(d=>bindRows(d,s.id,visual.id,[{ref:{...second,locator:{vertexId:'v2'}},name:'新'}],second.id,false,ref.id));
  assert.equal(h.current.targets[0].id,ref.id);assert.equal(h.current.targets[0].locator.vertexId,'v2');
});
test('列表与图共享复制/删除、拆合和撤销；暂存条件与所有内部引用重映射',()=>{
  const {h,detect,visual}=setup();h.change(d=>{const s=d.steps[0];s.modules[2].after=detect.id;s.rememberedCondition={op:'leaf',moduleId:detect.id};d.steps.push(copyStep(s));});
  const copy=h.current.steps[1];assert.equal(copy.modules[2].after,copy.modules[0].id);assert.deepEqual(copy.rememberedCondition,{op:'leaf',moduleId:copy.modules[0].id});
  assert.equal(project(h.current,copy.id).edges.filter(e=>e.kind==='after').length,1);
  const old=h.current;assert.throws(()=>h.change(d=>{h.select({stepId:'bad'});removeModule(d.steps[1],copy.modules[0].id);}));assert.equal(h.current,old);assert.equal(h.selection.stepId,'');
  h.change(d=>{const s=d.steps[1],id=duplicateModule(s,s.modules[2].id);delete s.modules.at(-1)!.after;splitStep(d,s.id,id);});
  assert.equal(h.current.steps.length,3);h.change(d=>mergeNext(d,copy.id,'manual'));assert.equal(h.current.steps.length,2);
  h.undo();h.undo();assert.equal(h.current,old);assert(visual.id!==copy.modules[2].id);
  h.change(d=>{const s=d.steps[0];replaceDetector(s,detect.id,s.modules[1].id);removeModule(s,detect.id);});assert.doesNotThrow(()=>compile(h.current));
});
test('越版/隐藏流程、危险键、超字节与无限值拒绝；导入失败不替换原稿',()=>{
  const {h}=setup(),doc=compile(h.current),old=h.current,env=JSON.parse(encodeDraft(old));
  for(const input of [{...env,version:3},{...env,dynamicTargets:[]},{...env,draft:{...env.draft,flow:{}}},{...env,presentation:{version:2}},{...doc,flow:{}},{...env,draft:{...env.draft,schemaVersion:3}}]){
    assert.throws(()=>h.replace(decodeDraft(JSON.stringify(input))));assert.equal(h.current,old);
  }
  assert.throws(()=>decodeDraft('{"__proto__":{}}'));assert.throws(()=>decodeDraft(JSON.stringify({...env,note:'纸'.repeat(2900000)})),/大小/);
  assert.throws(()=>decodeDraft(JSON.stringify(env).replace('"delayMs":0','"delayMs":1e999')),/有限/);
  assert.throws(()=>new FlowRuntime({...doc,dynamicTargets:[]},catalog.registry,new WorkspaceAdapterRegistry(),{activate:async()=>''},{mode:'learn',owner:'test'}));
});
test('稳定标识命令修改语义顺序，节点位置与展开状态不参与排序',()=>{
  const {h,s}=setup(),rev=h.revision;
  executeStructure(h,rev,{type:'copy-step',stepId:s.id});const second=h.selection.stepId;
  assert.equal(h.current.steps[1].id,second);
  executeStructure(h,h.revision,{type:'move-step',stepId:second,delta:-1});
  assert.deepEqual(compile(h.current).steps.map(s=>s.id),[second,s.id]);
  assert.deepEqual(project(h.current).nodes.filter(n=>n.family==='step').map(n=>n.stepId),[second,s.id]);
  assert.throws(()=>executeStructure(h,rev,{type:'delete-step',stepId:s.id}));
  executeStructure(h,h.revision,{type:'delete-step',stepId:second});h.undo();assert.equal(h.current.steps[0].id,second);
});
test('可逐个连接动态数量的目标；正式播放继续拒绝缺少终点的鼠标拖动引导',()=>{
  const {h,s,ref,mod}=setup(),guide=makeModule('core.mouseGuide');guide.config.gesture='drag';guide.config.path=[];
  const second={...ref,id:'end'};h.change(d=>{d.steps[0].modules.push(guide);d.targets.push(second);d.names.end='终点';});
  function bind(id:string){connect(h,h.revision,{stepId:s.id,targets:[id],from:endpoint(nodeKey('target',s.id,id),'target.out'),to:mod(guide.id,'target.in')},allCaps);}
  bind(ref.id);assert.throws(()=>compile(h.current),/终点/);bind(second.id);assert.doesNotThrow(()=>compile(h.current));
});
test('旧稿保留停用模块与步骤、作者组、延迟、跨步租约、工程资源和暂存条件',()=>{
  const {h,s,detect,visual}=setup(),d=structuredClone(h.current);
  const extra=copyStep(s);extra.enabled=false;d.steps.push(extra);
  const m=d.steps[0].modules.find(m=>m.id===visual.id)!;m.lifetime='tutorial';m.delayMs=120;m.group='shared';
  d.steps[0].modules[1].enabled=false;
  d.steps[0].rememberedCondition={op:'leaf',moduleId:detect.id};
  d.metadata={source:'original',revision:2};d.assets=[{id:'snapshot',hash:'acquired'}];
  const legacy=JSON.stringify({format:'zhezhi-tutorial-draft',version:1,draft:d});
  const imported=decodeDraft(legacy),again=decodeDraft(encodeDraft(imported));
  assert.deepEqual(again,d);const doc=compile(again);assert.equal(doc.steps.length,1);assert.equal(doc.steps[0].modules.length,2);
  assert.equal(doc.steps[0].modules[1].lifetime,'tutorial');assert.equal(doc.steps[0].modules[1].delayMs,120);
  assert.deepEqual(doc.metadata,d.metadata);assert.deepEqual(doc.assets,d.assets);
});
test('合法旧定义中的不同类别同名 ID 可以往返；同类重复仍拒绝',()=>{
  const {h}=setup(),doc=compile(h.current);doc.steps[0].id=doc.targets[0].id;
  const d=decodeDraft(JSON.stringify(doc)),raw=encodeDraft(d);
  assert.equal(JSON.parse(raw).identityScope,'typed');assert.deepEqual(compile(decodeDraft(raw)),doc);
  const v=JSON.parse(raw);v.draft.steps.push(v.draft.steps[0]);assert.throws(()=>decodeDraft(JSON.stringify(v)),/重复/);
});

