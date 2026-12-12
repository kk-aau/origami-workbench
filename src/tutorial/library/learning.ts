import {GraphRoutePolicy,initialStep,type GraphJournal} from '../routePolicy';
import {checkWireJson,tutorialByteLimit} from '../schema';
import type {TutorialDocument} from '../contracts';
import type {CheckpointMark,LearningGrant} from '../runtime';
import {Repository,sha,hashPattern,uuidPattern,Conflict,type Entry,type Release} from './repository';
export interface Progress{version:1|2;graph?:GraphJournal;entry:string;release:string;digest:string;practice:string;attempt:string;revision:number;step:string|null;results:Record<string,{status:'completed'|'skipped';method:string;at:string}>;leases:string[];project?:string;previous?:string;updated:string}
export const practiceId=(e:Entry,r:Release)=>'practice:'+e.id+':'+r.id+(r.contentRevision?':'+r.contentRevision+':'+r.snapshot:'');
export const progressKey=async(e:Entry,r:Release,practice:string)=>'attempt-'+await sha(JSON.stringify([e.id,r.id,r.digest,practice]));
export function parseProgress(raw:string,e:Entry,r:Release,practice:string,doc:TutorialDocument){
 if(raw.length>tutorialByteLimit||new TextEncoder().encode(raw).length>tutorialByteLimit)throw Error('学习记录过大');
 const p=JSON.parse(raw) as Progress,ids=new Set(doc.steps.map(s=>s.id));
 if(p.version!==(doc.schemaVersion===3?2:1)||p.entry!==e.id||p.release!==r.id||p.digest!==r.digest||p.practice!==practice||!uuidPattern.test(p.attempt)||!Number.isSafeInteger(p.revision)||p.revision<1||p.step!==null&&!ids.has(p.step)||!Array.isArray(p.leases)||p.leases.some(id=>typeof id!=='string')||new Set(p.leases).size!==p.leases.length||typeof p.updated!=='string'||!p.results||typeof p.results!=='object'||Object.entries(p.results).some(([id,v])=>!ids.has(id)||!v||typeof v.method!=='string'||typeof v.at!=='string'||!['completed','skipped'].includes(v.status))||p.project&&!hashPattern.test(p.project))throw Error('学习检查点身份或步骤不一致');
 if(doc.schemaVersion===3){
   checkWireJson(p);if(!p.graph||p.leases.length)throw Error('缺少图路径记录或图租约格式错误');const route=new GraphRoutePolicy(doc.flow,doc.steps,p.graph);
   if((route.terminal?null:route.current.step)!==p.step)throw Error('图路径与恢复位置不一致');
   const usedActions=new Map<string,number>(),results=new Map<string,string>();for(const [index,m] of p.graph.moves.entries()){ if(m.action==='completed'||m.action==='skipped')if(results.get(m.from)!=='completed')results.set(m.from,m.action);
     const expected=(doc.dynamicSlots??[]).filter(slot=>slot.stepId===m.from&&m.action==='completed');
     if((m.outputs?.length??0)!==expected.length||m.outputs&&!Array.isArray(m.outputs))throw Error('图进度中的输出与已确认的生产步骤不一致');
     for(const slot of expected){
       const o=m.outputs?.find(v=>v.slotId===slot.id);
       if(!o||o.visit!==index+1||o.producerStep!==m.from||o.producerModule!==slot.moduleId||!uuidPattern.test(o.action)||usedActions.has(o.action)&&usedActions.get(o.action)!==index||typeof o.before!=='string'||typeof o.after!=='string'||o.before===o.after||!Array.isArray(o.rows)||o.rows.length<2||o.rows.length>513||!Array.isArray(o.sources))throw Error('图进度中的结果来源不合法');
       usedActions.set(o.action,index);
       const edges=o.rows.slice(0,-1),group=o.rows.at(-1)!,ids=edges.map(r=>r.locator.segmentId),pieces=o.sources.flatMap(s=>s.pieces);
       if(new Set(ids).size!==ids.length||pieces.length!==ids.length||new Set(pieces).size!==ids.length||ids.some(id=>typeof id!=='string'||!pieces.includes(id))||o.sources.some(s=>typeof s.source!=='string'||!s.source||!Array.isArray(s.pieces)||!s.pieces.length)||group.kind!=='collection'||group.id!==slot.id||group.locator.mode!=='individual'||JSON.stringify(group.members)!==JSON.stringify(edges.map(r=>r.id))||!group.documentRef||o.rows.some(r=>r.workspaceId!==slot.workspaceId||r.viewportId!==slot.viewportId||r.phase!=='main'||r.documentRef!==group.documentRef)||edges.some(r=>r.kind!=='edge'||r.id!=='result/'+slot.id+'/'+o.visit+'/'+r.locator.segmentId||r.locator.grain!=='source'||!r.locator.endpoints))throw Error('图进度中折痕成员的稳定身份或范围不一致');
     }
   }
   if(results.size!==Object.keys(p.results).length||[...results].some(([id,status])=>p.results[id]?.status!==status))throw Error('图访问结果与已走路径不一致');return p;
 }
 const upto=p.step===null?doc.steps.length:doc.steps.findIndex(s=>s.id===p.step);
 if(doc.steps.slice(0,upto).some(s=>!Object.hasOwn(p.results,s.id)))throw Error('学习检查点缺少已提交的前序结果');
 return p;
}
export async function beginLearning(repo:Repository,e:Entry,r:Release,practice:string,doc:TutorialDocument,resume:boolean,capture:()=>Promise<string|undefined>,changed:(p:Progress)=>void,expectedHead?:string|null){
 if(resume&&doc.schemaVersion===3&&(r.restartOnly||doc.dynamicSlots?.length))throw Error('修改型图教程必须从练习起点重练');
 const key=await progressKey(e,r,practice);let head=await repo.head(key);
 const old=head!==null?parseProgress(head,e,r,practice,doc):undefined;
 if(expectedHead!==undefined&&head!==expectedHead)throw new Conflict();
 if(resume&&(!old||!old.step))throw Error('没有可继续的学习记录');
 const now=()=>new Date().toISOString();
 let current:Progress=resume?old!:{version:doc.schemaVersion===3?2:1,...doc.schemaVersion===3?{graph:{version:1 as const,start:doc.flow.entryStepId,moves:[]}}:{},entry:e.id,release:r.id,digest:r.digest,practice,attempt:crypto.randomUUID(),revision:1,step:initialStep(doc).id,results:{},leases:[],updated:now(),...(head?{previous:await repo.put(head)}:{})};
 if(!resume){current.project=await capture();const text=JSON.stringify(current);if(!await repo.cas(key,head,text))throw new Conflict();head=text;}
 changed(current);
 let pending:{text:string;value:Progress;mark:string}|undefined,lastConfirmed:string|undefined;
 async function commit(mark:CheckpointMark){
   const event=JSON.stringify(mark);
   if(doc.schemaVersion===3&&!pending&&lastConfirmed===event)return;
   if(doc.schemaVersion===3&&!pending){
     const prev=current.graph!,next=mark.graph;
     if(!next||next.start!==prev.start||next.moves.length<prev.moves.length||next.moves.length>prev.moves.length+1||JSON.stringify(next.moves.slice(0,prev.moves.length))!==JSON.stringify(prev.moves)||next.moves.length===prev.moves.length&&(mark.stepId!==current.step||mark.outcome))throw Error('图检查点不延续已确认的访问路径');
   }
   if(!pending){const next=structuredClone(current);next.revision++;next.step=mark.stepId;if(doc.schemaVersion===3){if(!mark.graph)throw Error('图保存缺少本次路径');next.graph=mark.graph;}const latestProject=await capture();if(latestProject)next.project=latestProject;else delete next.project;next.leases=mark.leases;next.updated=now();
     if(mark.outcome){const {stepId,status,method}=mark.outcome;if(next.results[stepId]?.status!=='completed')next.results[stepId]={status,method,at:next.updated};}
     if(doc.schemaVersion===3){checkWireJson(next);parseProgress(JSON.stringify(next),e,r,practice,doc);}
     pending={value:next,text:JSON.stringify(next),mark:event};
   }
   if(pending.mark!==event)throw Error('请先重试尚未确认的学习提交');
   if(!await repo.cas(key,head,pending.text)&&await repo.head(key)!==pending.text)throw new Conflict();
   head=pending.text;current=pending.value;lastConfirmed=pending.mark;pending=undefined;changed(current);
 }
 let queue=Promise.resolve();
 const schedule=(mark:CheckpointMark)=>{const saved=queue.then(()=>commit(mark));queue=saved.catch(()=>{});return saved;};
 const grant:LearningGrant={...(current.graph?{graph:current.graph}:{}),position:current.step!,leases:current.leases,commit:schedule};
 return {grant,savePosition:async()=>{await queue;if(current.step)await schedule({stepId:current.step,leases:current.leases,...current.graph?{graph:current.graph}:{}});}};
}
