import {initialStep} from '../routePolicy';
import type {Release} from './repository';
import {hashPattern} from './identity';
import type {Condition,Step,TutorialDocument} from '../contracts';
export interface PracticeSource{workspace:'edit'|'diagram';document:string;hash:string;viewports:string[];from?:string}
function provesTransfer(step:Step){
 const producers=new Set(step.modules.filter(m=>m.type==='core.cpTransfer'&&m.config.direction==='open').map(m=>m.id));
 const required=(c:Condition):boolean=>c.op==='leaf'?producers.has(c.moduleId):c.op==='not'?false:c.op==='any'?c.children.every(required):c.children.some(required);
 return 'condition' in step.completion&&required(step.completion.condition);
}
function safeDerived(doc:TutorialDocument,source:PracticeSource){
 if(!doc.flow){const i=doc.steps.findIndex(s=>s.documentRef===source.document);return doc.steps.slice(0,i).some(s=>s.documentRef===source.from&&s.modules.some(m=>m.type==='core.cpTransfer'&&m.config.direction==='open'));}
 const seen=new Set<string>(),todo=[doc.flow.entryStepId],steps=new Map(doc.steps.map(s=>[s.id,s]));
 // Traverse the subgraph on which a completed real transfer has not been proved.
 while(todo.length){const id=todo.pop()!;if(seen.has(id))continue;seen.add(id);const st=steps.get(id)!;if(st.documentRef===source.document)return false;
   for(const t of doc.flow.transitions.filter(t=>t.fromStepId===id)){if(t.trigger==='completed'&&st.documentRef===source.from&&provesTransfer(st))continue;
     for(const dst of [t.to,t.onExhausted])if(dst&&'stepId' in dst)todo.push(dst.stepId);}
 }return true;
}
export function sourcePlan(doc:TutorialDocument,release:Pick<Release,'sources'|'snapshot'>):PracticeSource[]{
  const first=initialStep(doc);
  if(first.workspaceId!=='diagram'&&first.workspaceId!=='edit')throw Error('此工作区没有隔离练习适配器');
  const sources:PracticeSource[]=release.sources??(release.snapshot?[{workspace:first.workspaceId,document:first.documentRef,hash:release.snapshot,viewports:[first.viewportId]}]:[]);
  const seen=new Set<string>();
  for(const s of sources){
    if(!s||!['edit','diagram'].includes(s.workspace)||!s.document||seen.has(s.document)||!hashPattern.test(s.hash)||!Array.isArray(s.viewports)||!s.viewports.length)throw Error('练习工程依赖缺失、重复或无效');
    seen.add(s.document);
  }
  if(new Set(sources.map(s=>s.workspace)).size!==sources.length)throw Error('每个工作区当前支持一个独立练习工程，请在同一工程的不同视口编排');
  if(doc.steps.some(st=>st.resetPractice)&&sources.some(s=>s.from))throw Error('跨工程派生练习不能重置随课快照');
  for(const st of doc.steps){
    if(!sources.some(s=>s.workspace===st.workspaceId&&s.document===st.documentRef&&s.viewports.includes(st.viewportId)))throw Error(st.name+' · 缺少已验证的文档或视口');
  }
  for(const s of sources){
    if(!s.from)continue;
    const origin=sources.find(v=>v.document===s.from);
    if(!origin||origin.workspace!=='diagram'||origin.from||s.workspace!=='edit'||!safeDerived(doc,s))throw Error('派生 CP 缺少前置的真实转移');
    if(doc.targets.some(t=>t.documentRef===s.document&&t.kind!=='ui'))throw Error('派生 CP 的几何目标缺少来源身份证明，请使用业务结果检测或绑定稳定控件');
  }
  return sources as PracticeSource[];
}
