import test from 'node:test';
import assert from 'node:assert/strict';
import {AuthorHistory,compile,makeModule,makeStep} from '../../src/tutorial/author/draft';
import {project} from '../../src/tutorial/author/graph';
import {canvasLayout,copyNodes,deleteNodes,pasteNodes} from '../../src/tutorial/author/canvasCommands';
import {decodeDraft,encodeDraft} from '../../src/tutorial/author/storage';
const view={workspaceId:'edit',documentRef:'cp',viewportId:'edit-canvas'};
function fixture(){
 const h=new AuthorHistory(),s=makeStep(view),det=makeModule('core.toolState'),text=makeModule('core.text'),feedback=makeModule('core.feedback');
 text.after=det.id;feedback.config.sourceModule=det.id;s.modules=[det,text,feedback];s.completion={mode:'condition',condition:{op:'leaf',moduleId:det.id}};h.change(d=>d.steps.push(s));return {h,s,det,text,feedback};
}
test('多选粘贴重映射内部 after 与反馈，原条件不变，单次撤销恢复',()=>{
 const {h,s,det}=fixture(),rows=project(h.current,s.id).nodes.filter(n=>n.moduleId);
 const clip=copyNodes(h.current,s.id,rows);
 h.change(d=>pasteNodes(d,clip,s.id));const step=h.current.steps[0],copies=step.modules.slice(3);
 assert.equal(copies[1].after,copies[0].id);assert.equal(copies[2].config.sourceModule,copies[0].id);
 assert.notEqual(copies[0].id,det.id);assert.deepEqual(step.completion,s.completion);h.undo();assert.equal(h.current.steps[0].modules.length,3);
});
test('不同作用域或共享引用拒绝，失败不写作者历史',()=>{
 const {h,s,det}=fixture(),prior=h.current,rev=h.revision,rows=project(prior,s.id).nodes.filter(n=>n.moduleId===det.id),clip=copyNodes(prior,s.id,rows);
 assert.throws(()=>h.change(d=>pasteNodes(d,clip)));assert.throws(()=>h.change(d=>deleteNodes(d,s.id,rows)));
 assert.equal(h.current,prior);assert.equal(h.revision,rev);
});
test('布局与视口保存重开不改变执行定义，撤销恢复默认位置',()=>{
 const {h,s}=fixture(),doc=compile(h.current),n=project(h.current).nodes[1],before=h.current;
 h.layout(h.revision,p=>{canvasLayout(p).nodes[n.id]={x:-650,y:480,collapsed:true};canvasLayout(p,s.id).viewport={x:0,y:-200,zoom:1.5};});
 const opened=decodeDraft(encodeDraft(h.current));assert.deepEqual(compile(opened),doc);assert.deepEqual(project(opened).nodes[1].placement,{x:-650,y:480,collapsed:true});h.undo();assert.equal(h.current,before);
});
test('隔离步骤可以在来源工作台做只读预览，正式执行仍要求原练习方式',async()=>{
 const {previewPlan}=await import('../../src/tutorial/author/draft');
 const {h,s}=fixture();h.change(d=>{d.steps[0].practice='isolated';});const step=h.current.steps[0];
 const preview=previewPlan(h.current,step);assert.ok(preview);assert.equal(preview.steps[0].practice,'read-only');assert.equal(compile(h.current).steps[0].practice,'isolated');assert.equal(s.modules.length,3);
});
test('断开 after 或反馈引用保留检测实例与完成条件，禁止直接删除顺序或条件边',async()=>{
 const {disconnect}=await import('../../src/tutorial/author/connections');const {h,s}=fixture();
 const initial=structuredClone(h.current.steps[0].completion);
 for(const kind of ['after','feedback'] as const){const wire=project(h.current,s.id).edges.find(w=>w.kind===kind)!;disconnect(h,h.revision,{stepId:s.id,edgeId:wire.id});}
 assert.equal(h.current.steps[0].modules.length,3);assert.deepEqual(h.current.steps[0].completion,initial);
 const c=project(h.current,s.id).edges.find(w=>w.kind==='condition')!;const before=h.current;assert.throws(()=>disconnect(h,h.revision,{stepId:s.id,edgeId:c.id}));assert.equal(h.current,before);
});
