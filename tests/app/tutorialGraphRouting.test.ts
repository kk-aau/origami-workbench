import test from 'node:test';
import assert from 'node:assert/strict';
import {AuthorHistory,blank,makeStep,makeModule,compile,catalog} from '../../src/tutorial/author/draft';
import {decodeDraft,encodeDraft} from '../../src/tutorial/author/storage';
import {ConditionProgress} from '../../src/tutorial/conditions';
import {checkComparison,checkConditionShape,linearFlow,type GraphFlow} from '../../src/tutorial/graphFlow';
import {loadTutorial} from '../../src/tutorial/schema';
const view={documentRef:'exercise',workspaceId:'edit',viewportId:'edit-canvas'};
export function authored(){
 const d=blank();for(const name of ['入口','正确','纠正']){const s=makeStep(view);s.name=name;s.modules=[makeModule('core.text')];d.steps.push(s);}
 return d;
}
test('同一作者历史显式升级、撤销、重开；原线性文档与布局无关',()=>{
 const d=authored(),history=new AuthorHistory();history.replace(d);
 const original=JSON.stringify(compile(d));assert.equal(JSON.parse(encodeDraft(d)).version,2);
 history.change(v=>{v.flow=linearFlow(v.steps);});const wire=encodeDraft(history.current);assert.equal(JSON.parse(wire).version,3);
 const doc=compile(decodeDraft(wire));assert.equal(doc.schemaVersion,3);assert.equal(doc.flow?.entryStepId,d.steps[0].id);
 history.undo();assert.equal(JSON.stringify(compile(history.current)),original);assert.throws(()=>loadTutorial({...doc,schemaVersion:2},catalog.registry));
});
test('图静态检查拒绝重复优先级、无界环、悬空入口和不可达步骤',()=>{
 const d=authored();d.flow=linearFlow(d.steps);const baseline=structuredClone(d.flow);
 for(const mutate of [(g:GraphFlow)=>g.transitions.push({...g.transitions[0],id:'dup'}),(g:GraphFlow)=>g.transitions[1].to={stepId:d.steps[0].id},(g:GraphFlow)=>g.entryStepId='missing',(g:GraphFlow)=>g.transitions[0].to={end:'completed'}]){
  d.flow=structuredClone(baseline);mutate(d.flow);assert.throws(()=>compile(d));
 }
});
test('三值 NOT 和枚举、区间比较；无读数保持 unknown，拒绝把未点击取反',()=>{
 const node={op:'not',children:[{op:'leaf',moduleId:'m',comparison:{operator:'eq',value:'V'}}]} as const;
 let val:string|undefined;const c=new ConditionProgress(structuredClone(node) as unknown as import('../../src/tutorial/contracts').Condition,new Set(['m']),true,()=>val);
 assert.equal(c.evaluate(new Map(),new Map(),false),'unknown');val='M';assert.equal(c.evaluate(new Map(),new Map(),false),true);
 val='V';assert.equal(c.evaluate(new Map(),new Map(),false),false);const f=authored(),s=f.steps[0],click=makeModule('core.confirm');s.modules.push(click);s.completion={mode:'hybrid',condition:{op:'not',children:[{op:'leaf',moduleId:click.id}]}};f.flow=linearFlow(f.steps);assert.throws(()=>compile(f),/纯状态/);
 assert.throws(()=>checkComparison({operator:'between',value:2,upper:1,unit:'条'},{type:'number',unit:'条'},'数值'),/颠倒/);
 assert.throws(()=>checkConditionShape({op:'leaf',moduleId:'x',comparison:{operator:'eq',value:Infinity}},'值'),/无效/);
});

import {GraphRoutePolicy} from '../../src/tutorial/routePolicy';
import {extractTemplate,repeatCall} from '../../src/tutorial/author/subflows';
import {strokeContributors} from '../../src/tutorial/dynamicSlots';
import {copyFragment,protectGraphRemoval} from '../../src/tutorial/author/graphChanges';
import {parseProgress} from '../../src/tutorial/library/learning';
import {sourcePlan} from '../../src/tutorial/library/practice';
import type {Segment} from '../../src/core/types';
test('双真 guard 按优先级，unknown 不降级；实际路径返回、重播、预算超限与重建',()=>{
 const d=authored(),[a,b,c]=d.steps;a.modules.push(makeModule('core.activeTool'));const cond={op:'leaf' as const,moduleId:a.modules.at(-1)!.id};
 const f=linearFlow(d.steps);f.maxTotalVisits=30;f.transitions.push({id:'gate-high',fromStepId:a.id,to:{stepId:c.id},trigger:'completed',priority:0,guard:cond},{id:'gate-low',fromStepId:a.id,to:{stepId:b.id},trigger:'completed',priority:1,guard:cond});
 f.transitions.find(t=>t.fromStepId===b.id)!.to={end:'completed'};
 const back=f.transitions.find(t=>t.fromStepId===c.id)!;back.to={stepId:a.id};back.maxTraversals=2;back.onExhausted={end:'exited'};
 d.flow=f;compile(d);const policy=new GraphRoutePolicy(f,[c,b,a]);const go=(action:'completed'|'back'|'replay'|'retry')=>{const m=policy.plan(action,[],()=>true)!;policy.apply(m);return m;};
 assert.throws(()=>policy.plan('completed',[],()=> 'unknown'),/尚未确定/);assert.equal(go('completed').edge,'gate-high');go('back');assert.equal(policy.current.step,a.id);go('replay');go('completed');go('completed');go('completed');go('completed');go('completed');
 const copy=new GraphRoutePolicy(f,d.steps,structuredClone(policy.journal));assert.deepEqual(copy.path,policy.path);assert.deepEqual(copy.counts,policy.counts);go('completed');assert.equal(policy.terminal,'exited');
 const tamper=structuredClone(policy.journal);tamper.moves[0].to={stepId:b.id};assert.throws(()=>new GraphRoutePolicy(f,d.steps,tamper));assert.throws(()=>new GraphRoutePolicy({...f,maxTotalVisits:1},d.steps,policy.journal));
});
test('可信重复序列只消费一个槽，unknown 参与 ALL ANY NOT 运算',()=>{
 const a={op:'leaf' as const,moduleId:'a'},b={op:'leaf' as const,moduleId:'b'},l=new Set(['a','b']);
 for(const [op,known,expected] of [['any',true,true],['all',false,false],['any',false,'unknown'],['all',true,'unknown']] as const){
  const c=new ConditionProgress({op,children:[a,b]},l,true);assert.equal(c.evaluate(new Map(),new Map([['a',known]]),false),expected);
 }
 const seq=new ConditionProgress({op:'sequence',children:[a,a]},new Set(),true),event=new Map([['a',true]]);assert.equal(seq.update(event,new Map(),true),false);assert.equal(seq.update(event,new Map(),false),false);assert.equal(seq.update(event,new Map(),true),true);
});
test('几何贡献集合排除交点产生的旧线、无关新增、重画和歧义',()=>{
 const config={x1:0,y1:0,x2:100,y2:100,tolerance:.1,assignment:'V'};
 const edge=(id:string,a:[number,number],b:[number,number],assignment:Segment['assignment']='V')=>({id,a,b,assignment});
 const x=edge('first',[50,50],[0,0]),y=edge('second',[100,100],[50,50]),old=edge('existing',[0,100],[100,0]),other=edge('cross-child',[0,100],[50,50]);
 assert.deepEqual(strokeContributors([y,other,x],[old],config).map(s=>s.id),['first','second']);
 assert.deepEqual(strokeContributors([y,x],[edge('old',[20,20],[60,60],'M')],config),[]);
 assert.deepEqual(strokeContributors([x,y,{...x,id:'ambiguous'}],[],config),[]);assert.deepEqual(strokeContributors([{...x,assignment:'M'},y],[],config),[]);
});
test('模板调用确定展开且返回路径独立；递归、缺返回、失效目标和越界被拒绝',()=>{
 const d=authored();d.flow=linearFlow(d.steps);const [a,b,c]=d.steps,call=extractTemplate(d,[a.id,b.id],'观察并确认');repeatCall(d,call);
 const first=compile(d);assert.equal(first.steps.length,5);assert.deepEqual(first,compile(decodeDraft(encodeDraft(d))));assert.equal(new Set(first.steps.map(s=>s.id)).size,5);
 assert.throws(()=>protectGraphRemoval(d,a.id));const bad=structuredClone(d);bad.subflows!.calls[0].next={stepId:call};assert.throws(()=>compile(bad));
 const noReturn=structuredClone(d);noReturn.flow!.transitions.find(t=>t.fromStepId===b.id)!.to={end:'exited'};assert.throws(()=>compile(noReturn),/返回/);
 const dangling=structuredClone(d);dangling.subflows!.templates[0].steps.push('gone');assert.throws(()=>compile(dangling));
 const broken=structuredClone(d);broken.flow!.transitions[0].to={stepId:c.id};assert.throws(()=>compile(broken));
 const copies=copyFragment(d,[a,b],d.flow.transitions,[]);assert.equal(copies.length,2);assert.ok(d.flow.transitions.some(t=>t.fromStepId===copies[0].id&&'stepId'in t.to&&t.to.stepId===copies[1].id));
});
test('图学习检查点只接受真实可达轨迹和对应结果，不能猜测数组前缀',()=>{
 const d=authored(),[a,b,c]=d.steps;d.flow=linearFlow(d.steps);d.flow.transitions[0].to={stepId:c.id};d.flow.transitions[2].to={stepId:b.id};d.flow.transitions[1].to={end:'completed'};const doc=compile(d),rt=new GraphRoutePolicy(d.flow,d.steps);rt.apply(rt.plan('completed',[],()=>true)!);
 const entry={id:'e'} as Parameters<typeof parseProgress>[1],release={id:'r',digest:'hash'} as Parameters<typeof parseProgress>[2];
 const p={version:2,entry:'e',release:'r',digest:'hash',practice:'p',attempt:crypto.randomUUID(),revision:2,step:c.id,results:{[a.id]:{status:'completed',method:'manual',at:'date'}},updated:'date',leases:[],graph:rt.journal};
 assert.equal(parseProgress(JSON.stringify(p),entry,release,'p',doc).step,c.id);for(const next of [{...p,digest:'other'},{...p,step:b.id},{...p,results:{}},{...p,graph:{...rt.journal,moves:[{...rt.journal.moves[0],from:b.id}]}}])assert.throws(()=>parseProgress(JSON.stringify(next),entry,release,'p',doc));
});
test('派生 CP 的绕过路径被拒绝，生产检测必须是完成的必要条件',()=>{
 const d=authored(),[a,b,c]=d.steps;for(const s of [a,b])Object.assign(s,{workspaceId:'diagram',documentRef:'fold',viewportId:'compare-after'});const transfer=makeModule('core.cpTransfer');transfer.config.direction='open';a.modules.push(transfer);a.completion={mode:'condition',condition:{op:'leaf',moduleId:transfer.id}};d.flow=linearFlow(d.steps);const src={sources:[{workspace:'diagram' as const,document:'fold',viewports:['compare-after'],hash:'a'.repeat(64)},{workspace:'edit' as const,document:'exercise',viewports:['edit-canvas'],hash:'b'.repeat(64),from:'fold'}]};sourcePlan(compile(d),src);
 a.allowSkip=true;d.flow.transitions.push({id:'skip-transfer',trigger:'skipped',fromStepId:a.id,to:{stepId:c.id},priority:0});assert.throws(()=>sourcePlan(compile(d),src),/真实转移/);
});

test('正式图需要正常完成终点，调试跳过可走合法出口且不能恢复成学习访问',()=>{
 const d=authored();d.flow=linearFlow(d.steps);
 const doc=compile(d);if(doc.schemaVersion!==3)throw Error();const route=new GraphRoutePolicy(doc.flow,doc.steps);
 const move=route.plan('debug-skipped',[],()=>true)!;route.apply(move);assert.equal(move.action,'debug-skipped');assert.throws(()=>new GraphRoutePolicy(doc.flow,doc.steps,route.journal),/检查点/);
 for(const t of d.flow.transitions)if('end' in t.to)t.to={end:'exited'};assert.throws(()=>compile(d),/正常完成/);
});
