import {importLearningDesign,learningDesignIssues,type LearningDesign} from '../../app/diagramLearningDesign';
import {diagramBranchNumbering} from '../../app/diagramBranches';
import {buildDiagramFold,epsilonFor} from '../../core/geometry';
import {materialAreaRings} from '../../core/materialWeak';
import {preferenceStorage} from '../../app/preferenceStorage';
import {uiReference} from '../targets/ui';
import {cpTargets,reference,ringKey} from '../targets/cp';
import {blank,compile,makeModule,makeStep} from '../author/draft';
import {encodeDraft} from '../author/storage';
import {Repository,sha,type Entry} from './repository';
import {limitedJSON,packageLimit,validateSnapshot} from './portable';
export const designKey='zhezhi.learning-designs.v1',legacyProgressKey='zhezhi.diagram-learning.v1';
export async function legacySource(key:string){return await preferenceStorage.getItemFresh!(key)??null;}
export async function planLegacy(raw:string){
 const digest=await sha(raw),d=blank(),rows:{id:string;title:string;rule:string;status:string;step?:string}[]=[];
 let design:LearningDesign|undefined,problem='',initial='';
 try{
   limitedJSON(raw,packageLimit);design=importLearningDesign(raw.replace(/^\uFEFF/,''));d.title=design.title;d.description=design.description;
   const issues=learningDesignIssues(design);if(issues.length)problem=issues.join('；');
   initial=design.tasks[0].scene??design.initial;const project=validateSnapshot(initial);
   const business=project.steps.find(s=>s.id===project.activeStepId);if(!business)throw Error('找不到当前业务步骤');
   const guides=design.tasks.flatMap(t=>t.guide.kind==='cp-face'?[t.guide]:[]),phase=guides[0]?.phase??'before';
   const knownCompare=(g:LearningDesign['tasks'][number]['guide'])=>g.kind==='control'&&g.control.kind==='teach'&&g.control.value==='compare'&&g.control.tag==='button'&&g.control.index===0;
   const toolbar=!guides.length&&design.tasks.some(t=>knownCompare(t.guide));const view={workspaceId:'diagram',viewportId:toolbar?'diagram-toolbar':'compare-'+phase,documentRef:'legacy-'+digest};
   for(const [i,t] of design.tasks.entries()){
     const row={id:t.id,title:t.title,rule:t.rule.kind,status:'',step:undefined as string|undefined};rows.push(row);
     try{if(t.route?.length)throw Error('保留 V1 操作顺序、工具及最终判定');if(t.scene&&i>0)throw Error('需由 V1 切换环节工程');if(t.demo)throw Error('保留 V1 示范结果');
       if(!['manual','click'].includes(t.rule.kind))throw Error('由 V1 执行 '+t.rule.kind+' 原业务规则');
       const step=makeStep(view);step.name=t.title;step.practice='isolated';step.allowSkip=true;
       const caption=makeModule('core.text');caption.config.body=[t.message,t.hint].filter(Boolean).join('\n');caption.config.layout='subtitle';step.modules.push(caption);
       const detector=makeModule(t.rule.kind==='manual'?'core.confirm':'core.clickCheck');
       if(t.guide.kind==='cp-face'){
         if(t.guide.phase!==phase)throw Error('需要切换 CP 视口，请在 V1 运行');
         const state=project.states.find(s=>s.id===(phase==='before'?business.beforeId:business.afterId));if(!state)throw Error('缺少对应 CP 状态');
         const graph=buildDiagramFold(state.doc).graph;if(!graph.faces_vertices?.[t.guide.face])throw Error('原材料面号缺失，需人工重绑');
         const eps=epsilonFor(state.doc),rings=materialAreaRings(graph,t.guide.face).map(r=>ringKey(r.map(v=>graph.vertices_coords[v]),eps));
         const index=cpTargets(state.doc,String(state.revision)),matches=index.rows.filter(c=>c.kind==='material-face'&&c.locator.outerSignature===rings[0]&&JSON.stringify(c.locator.holeSignatures)===JSON.stringify(rings.slice(1).sort()));
         if(matches.length!==1)throw Error('原材料面来源不唯一，需人工重绑');
         const target=reference(matches[0],{...view,workspaceId:'diagram',branchId:diagramBranchNumbering(project).ownerForks.get(business.id),businessStepId:business.id,stateId:state.id,phase,revision:String(state.revision)});
         target.geometryHint={legacyFace:t.guide.face};d.targets.push(target);d.names[target.id]='材料面 F'+(t.guide.face+1);
         const mark=makeModule('core.highlight');mark.targetIds=[target.id];step.modules.push(mark);if(t.rule.kind==='click')detector.targetIds=[target.id];
       }else if(toolbar&&knownCompare(t.guide)){const target=uiReference({...view,windowId:view.documentRef,revision:'legacy'},'diagram.view.compare');d.targets.push(target);d.names[target.id]='左右对照';const mark=makeModule('core.highlight');mark.targetIds=[target.id];step.modules.push(mark);if(t.rule.kind==='click')detector.targetIds=[target.id];
       }else if(t.guide.kind!=='none'||t.rule.kind==='click')throw Error('原指引需要人工绑定或 V1 业务输入');
       step.modules.push(detector);step.completion={mode:'hybrid',condition:{op:'leaf',moduleId:detector.id}};d.steps.push(step);row.step=step.id;row.status='可等价迁移 · 条件满足后人工继续';
     }catch(err){row.status=String(err);}
   }
   if(rows.some(row=>!row.step))problem=[problem,'部分环节须在 V1 继续'].filter(Boolean).join('；');
   if(!problem)compile(d);
 }catch(err){problem=String(err);if(!design)d.title='无法解析的旧方案';}
 const sourceId=design?.id??'damaged',revision=design?.revision??0,origin=JSON.stringify([sourceId,revision,digest,'v1-to-v2.1']);
 return {raw,digest,d,rows,sourceId,revision,origin,problem,initial};
}
export async function commitLegacy(repo:Repository,plan:Awaited<ReturnType<typeof planLegacy>>,sources?:{definitions:string|null;progress:string|null}){
 const hash=await sha(plan.origin),id=[hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20,32)].join('-');
 const existing=(await repo.list()).find(x=>x.id===id);if(existing&&existing.origin===plan.origin)return existing;if(existing)throw Error('迁移身份冲突，已保留本机条目');
 const raw=await repo.put(plan.raw),draft=await repo.put(encodeDraft(plan.d));
 const evidence=await repo.put(JSON.stringify({source:raw,origin:plan.origin,mapping:plan.rows,definitions:sources?.definitions?await repo.put(sources.definitions):undefined,progress:sources?.progress?await repo.put(sources.progress):undefined}));
 const equivalent=!plan.problem,digest=equivalent?await repo.put(JSON.stringify(compile(plan.d))):'',snapshot=equivalent?await repo.put(plan.initial):'',created=new Date().toISOString();
 try{return await repo.change(id,0,()=>({id,rev:1,title:plan.d.title,tags:['V1 迁移'],archived:false,updated:created,draft,origin:plan.origin,legacyEvidence:evidence,raw,compatibility:plan.problem||undefined,workspaces:['diagram'],steps:plan.rows.length,releases:equivalent?[{id:crypto.randomUUID(),number:1,digest,draft,snapshot,steps:plan.rows.length,created}]:[]}));}
 catch(err){const other=(await repo.list()).find(x=>x.id===id&&x.origin===plan.origin);if(other)return other;throw err;}
}
