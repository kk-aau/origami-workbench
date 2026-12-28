import {parseTarget} from '../schema';
import {parseStepWork,type StepWork} from '../workFrames';
import type {WorkState} from '../workState';
import type {RecordingFrames} from './recordingFrames';
import type {TargetRef,Json} from '../contracts';
import type {Assignment,Doc} from '../../core/types';
import type {DiagramProject} from '../../app/diagramProject';
import type {PracticeSource} from '../library/practice';
import {isTutorialAuthorInput} from '../targets/authorInput';

export type RecordArea='edit'|'diagram';
export type RecordPhase='preparing'|'recording'|'paused'|'review'|'interrupted'|'cancelled';
export type RecordedAction=
 | {kind:'diagram-start'|'diagram-line';a:number[];b?:number[];style:string}
 | {kind:'observation'}
 | {kind:'activation'}
 | {kind:'tool';before:string;tool:string}
 | {kind:'assignment';before:Assignment;assignment:Assignment}
 | {kind:'draw';a:number[];b:number[];assignment:Assignment;members:string[];before:string;after:string;tolerance:number}
 | {kind:'selection';members:string[]}
 | {kind:'undo'|'redo';before:string;after:string}
 | {kind:'open'|'apply';phase:'before'|'after';sourceHash:string;destinationHash:string;state:string;revision:number}
 | {kind:'solve';phase:'before'|'after';solved:boolean;outcome?:'cancelled'|'failed';state:string;revision:number}
 | {kind:'boundary';reason:'paused'|'resumed'|'model-changed'|'unregistered'|'invalidated'};
export interface RecordingFact {seq:number;epoch:number;actionId:string;area:RecordArea;viewport:string;ms:number;action:RecordedAction;work?:StepWork;controlLabel?:string;targets?:TargetRef[]}
const limitMessages={
 time:'已达到录制时长上限。',
 facts:'已达到录制条数上限。',
 bytes:'已达到容量上限，超出剩余容量的操作不会录入。',
 item:'最后一次操作的记录太大，未录入。',
};
type RecordingLimit=keyof typeof limitMessages;
export interface RecordingStatus {recordId:string;epoch:number;phase:RecordPhase;count:number;activeMs?:number;usedBytes?:number;limit?:RecordingLimit;reason:string;area:RecordArea;sources:PracticeSource[];initialControls?:{sourceTool:string;sourceAssignment:string;practiceTool:string;practiceAssignment:string}}
export interface RecordingOwner {draftId:string;revision:number;session?:string;owner?:string;generation?:number}
const encoder=new TextEncoder(), bytes=(value:unknown)=>encoder.encode(JSON.stringify(value)).byteLength;
export const recordingLimits={facts:2000,bytes:8*1024*1024,page:192*1024,activeMs:30*60*1000};
export function recordingWarnings({count,activeMs=0,usedBytes=0}:Pick<RecordingStatus,'count'|'activeMs'|'usedBytes'>){
 const warnings:string[]=[];
 if(activeMs>=recordingLimits.activeMs*.8)warnings.push('时长');
 if(count>=recordingLimits.facts*.8)warnings.push('条数');
 if(usedBytes>=recordingLimits.bytes*.8)warnings.push('容量');
 return warnings;
}
const safeId=(s:string)=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,256}$/.test(s);
const fields:Record<RecordedAction['kind'],readonly string[]>={
 observation:[],activation:[],tool:['tool','before'],assignment:['assignment','before'],draw:['a','b','assignment','members','before','after','tolerance'],selection:['members'],undo:['before','after'],redo:['before','after'],open:['phase','state','sourceHash','destinationHash','revision'],apply:['phase','state','sourceHash','destinationHash','revision'],solve:['phase','state','revision','solved','outcome'],boundary:['reason'],'diagram-line':['a','b','style'],'diagram-start':['a','style']
};
function valid(a:RecordedAction){
 if(!a||typeof a!=='object'||!Object.hasOwn(fields,a.kind)||Object.keys(a).some(k=>k!=='kind'&&!fields[a.kind].includes(k)))return false;
 switch(a.kind){
  case 'diagram-start':case 'diagram-line':return Array.isArray(a.a)&&a.a.length===2&&a.a.every(Number.isFinite)&&(a.kind==='diagram-start'||Array.isArray(a.b)&&a.b.length===2&&a.b.every(Number.isFinite))&&['valley','mountain','crease','auxiliary','boundary'].includes(a.style);
  case 'observation':case 'activation':return true;
  case 'tool':return [a.tool,a.before].every(safeId)&&a.before!==a.tool;
  case 'assignment':return ['M','V','B','F','A'].includes(a.assignment)&&['M','V','B','F','A','U'].includes(a.before)&&a.before!==a.assignment;
  case 'selection':return Array.isArray(a.members)&&a.members.length<=512&&a.members.every(safeId);
  case 'draw':return ['M','V','A','B','F'].includes(a.assignment)&&safeId(a.before)&&safeId(a.after)&&Array.isArray(a.members)&&[a.a,a.b].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))&&a.members.length>0&&new Set(a.members).size===a.members.length&&a.members.length<=512&&a.members.every(safeId)&&a.before!==a.after&&a.tolerance>0&&Number.isFinite(a.tolerance);
  case 'open':case 'apply':return ['before','after'].includes(a.phase)&&[a.sourceHash,a.destinationHash].every(h=>/^[a-f0-9]{64}$/.test(h))&&safeId(a.state)&&Number.isSafeInteger(a.revision);
  case 'solve':return ['before','after'].includes(a.phase)&&typeof a.solved==='boolean'&&(!a.outcome||['failed','cancelled'].includes(a.outcome)&&!a.solved)&&safeId(a.state)&&Number.isSafeInteger(a.revision);
  case 'undo':case 'redo':return safeId(a.before)&&safeId(a.after)&&a.before!==a.after;
  case 'boundary':return ['paused','resumed','model-changed','unregistered','invalidated'].includes(a.reason);
 }
}
export class AuthorRecording{
 readonly epochStart=performance.now();
 readonly documents={edit:'rec-edit-'+crypto.randomUUID(),diagram:'rec-diagram-'+crypto.randomUUID()};
 readonly sources:PracticeSource[]=[];
 initialControls?:RecordingStatus['initialControls'];
 workState?:WorkState;
 frames?:RecordingFrames;
 stepPending=false;
 readonly facts:RecordingFact[]=[];
 epoch=0;phase:RecordPhase='preparing';reason='';used=0;
 private activeSince=0;private elapsed=0;private timer?:ReturnType<typeof setTimeout>;
 private limit?:RecordingLimit;
 private committed=new Set<string>();
 edit?:Doc;diagram?:DiagramProject;
 activeArea:RecordArea;
 private lifetime=new AbortController();get signal(){return this.lifetime.signal;}
 constructor(readonly id:string,readonly owner:RecordingOwner,readonly area:RecordArea,readonly changed:()=>void){this.activeArea=area;}
 owns(o:RecordingOwner){return ['session','owner','generation','draftId','revision'].every(k=>o[k as keyof RecordingOwner]===this.owner[k as keyof RecordingOwner]);}
 usage(){return {count:this.facts.length,activeMs:Math.min(recordingLimits.activeMs,Math.floor(this.clock())),usedBytes:this.used};}
 status():RecordingStatus{return {recordId:this.id,epoch:this.epoch,phase:this.phase,...this.usage(),limit:this.limit,reason:this.reason,area:this.area,sources:structuredClone(this.sources),initialControls:this.initialControls};}
 private clock(){return this.elapsed+(this.phase==='recording'?performance.now()-this.activeSince:0);}
 private leave(){this.frames?.flush();this.elapsed=this.clock();clearTimeout(this.timer);this.timer=undefined;this.epoch++;this.committed.clear();}
 private reachLimit(limit:RecordingLimit){
  if(this.phase!=='recording')return;
  this.leave();this.phase='interrupted';this.limit=limit;this.reason=limitMessages[limit];this.changed();
 }
 resume(){
  if(this.phase==='recording')return;if(!['preparing','paused'].includes(this.phase))throw Error('录制未处于可开始状态');
  const paused=this.phase==='paused';this.leave();this.phase='recording';this.activeSince=performance.now();
  const epoch=this.epoch;
  this.timer=setTimeout(()=>{if(this.epoch===epoch)this.reachLimit('time');},Math.max(0,recordingLimits.activeMs-this.elapsed));
  if(paused)this.boundary('resumed');this.changed();
 }
 pause(){
  if(this.stepPending)throw Error('请等待折序切换完成再暂停。');
  if(this.phase==='paused')return;if(this.phase!=='recording')throw Error('当前没有正在采集的练习');
  this.boundary('paused');if(this.phase!=='recording')return;
  this.leave();this.phase='paused';this.changed();
 }
 stop(){
  if(this.stepPending)throw Error('请等待折序切换完成再停止录制。');
  if(this.phase==='review')return;
  // A limit freezes a valid prefix. A disconnect or invalidation never grants review.
  const prefix=this.phase==='interrupted'&&this.limit&&this.facts.length>0;
  if(!prefix&&!['recording','paused'].includes(this.phase))throw Error('录制无法送审');
  this.leave();this.phase='review';this.changed();
 }
 interrupt(reason:string){if(this.phase==='cancelled')return;this.leave();this.phase='interrupted';this.limit=undefined;this.reason=reason;this.changed();}
 cancel(){
  this.frames?.cancel();this.frames=undefined;this.workState=undefined;
  this.lifetime.abort();this.leave();this.phase='cancelled';this.limit=undefined;
  this.facts.length=0;this.sources.length=0;this.used=0;this.edit=undefined;this.diagram=undefined;this.changed();
 }
 boundary(reason:Extract<RecordedAction,{kind:'boundary'}>['reason']){this.add(this.area,'',crypto.randomUUID(),{kind:'boundary',reason});}
 add(area:RecordArea,viewport:string,id:string,action:RecordedAction,targets:TargetRef[]=[],label?:string){
  if(this.phase!=='recording'||!safeId(id)||!valid(action)||this.committed.has(id))return;
  const controlLabel=targets.length===1&&targets[0].kind==='ui'&&label?.trim().slice(0,80);
  const fact={seq:this.facts.length+1,epoch:this.epoch,actionId:id,area,viewport,ms:Math.round(this.clock()),action:structuredClone(action),...controlLabel?{controlLabel}:{},...(targets.length?{targets:structuredClone(targets)}:{})},size=bytes(fact)+(this.frames&&action.kind!=='boundary'?1024:0);
  if(this.clock()>=recordingLimits.activeMs)return this.reachLimit('time');
  if(size>recordingLimits.page/2)return this.reachLimit('item');
  if(this.used+size>recordingLimits.bytes)return this.reachLimit('bytes');
  this.used+=size;this.facts.push(fact);this.committed.add(id);this.frames?.committed(fact);
  if(this.facts.length>=recordingLimits.facts)return this.reachLimit('facts');
  if(this.used===recordingLimits.bytes)return this.reachLimit('bytes');
  this.changed();
 }
 page(cursor:number){if(this.phase!=='review'||!Number.isSafeInteger(cursor)||cursor<0||cursor>this.facts.length)throw Error('事实页游标或状态无效');
  const status=this.status(),rows:RecordingFact[]=[];
  let size=bytes({...status,cursor,next:this.facts.length,rows});
  for(let i=cursor;i<this.facts.length;i++){const fact=this.facts[i],n=bytes(fact)+1;if(size+n>recordingLimits.page)break;rows.push(fact);size+=n;}
  return {...status,cursor,next:cursor+rows.length,rows:structuredClone(rows)};}
}
type Reference=(event:Event)=>TargetRef|undefined;
type Label=(ref:TargetRef)=>string|undefined;
const hosts=new Map<string,{session:AuthorRecording;area:RecordArea;root:HTMLElement;reference?:Reference;label?:Label}>();
export function attachRecording(session:AuthorRecording,area:RecordArea,root:HTMLElement,reference?:Reference,label?:Label){
 const id=session.documents[area],host={session,root,area,reference,label};hosts.set(id,host);return ()=>{if(hosts.get(id)===host)hosts.delete(id);};
}
const gestureIds=new WeakMap<Event,string>();
export function recordingGesture(documentRef:string,event:Event|undefined,viewport:string){
 const h=hosts.get(documentRef);
 if(!h||h.session.activeArea!==h.area||h.session.phase!=='recording'||!event?.isTrusted||!event.composedPath().includes(h.root)||isTutorialAuthorInput(event)||!['click','pointerdown','pointerup','mousedown','mouseup','keydown','keyup','change'].includes(event.type))return;
 const {session,area}=h,epoch=session.epoch,id=gestureIds.get(event)??crypto.randomUUID(),ref=h.reference?.(event);
 gestureIds.set(event,id);
 const label=ref&&h.label?.(ref);
 return (a:RecordedAction,points?:TargetRef[])=>{if(hosts.get(documentRef)!==h)return;if(session.epoch!==epoch){if(['recording','paused'].includes(session.phase)&&['solve','open','apply','draw'].includes(a.kind))session.interrupt('异步操作在录制断点后改变了练习，请从开始状态重新录制');return;}session.add(area,ref&&['tool','assignment','activation'].includes(a.kind)?ref.viewportId:viewport,id,a,points??(ref?[ref]:[]),label);};
}

export function requireSameReview(expected:RecordingStatus,reply:RecordingStatus){
 if(expected.phase!=='review'||reply.phase!=='review'||reply.recordId!==expected.recordId||reply.epoch!==expected.epoch)throw Error('录制已结束或已断开');
 if(reply.area!==expected.area||reply.count!==expected.count||reply.sources.length!==expected.sources.length||
  expected.sources.some((source,i)=>{
   const next=reply.sources[i];
   return source.workspace!==next.workspace||source.document!==next.document||source.hash!==next.hash||
    source.from!==next.from||source.viewports.length!==next.viewports.length||source.viewports.some((view,j)=>view!==next.viewports[j]);
  }))throw Error('录制来源或操作数已经改变，请重新录制');
}
export function checkRecordingReply(value:unknown,input:Record<string,unknown>){
 const r=value as RecordingStatus&{rows?:RecordingFact[];next?:number;cursor?:number};
 if(!r||r.recordId!==input.recordId||!Number.isSafeInteger(r.epoch)||r.epoch<0||!['edit','diagram'].includes(r.area)||!['preparing','recording','paused','review','interrupted','cancelled'].includes(r.phase)||!Number.isSafeInteger(r.count)||r.count<0||r.count>recordingLimits.facts||typeof r.reason!=='string'||r.reason.length>512||!Array.isArray(r.sources)||r.sources.length>2||r.sources.some(s=>!s||!s.document||!['diagram','edit'].includes(s.workspace)||!/^[a-f0-9]{64}$/.test(s.hash)||!Array.isArray(s.viewports)))throw Error('录制回执不符合协议');
 if(r.activeMs!==undefined&&(!Number.isSafeInteger(r.activeMs)||r.activeMs<0||r.activeMs>recordingLimits.activeMs)
  ||r.usedBytes!==undefined&&(!Number.isSafeInteger(r.usedBytes)||r.usedBytes<0||r.usedBytes>recordingLimits.bytes)
  ||r.limit!==undefined&&(typeof r.limit!=='string'||!Object.hasOwn(limitMessages,r.limit)||!['interrupted','review'].includes(r.phase)))throw Error('录制用量回执无效');
 if(input.command!=='page'){if(r.rows!==undefined)throw Error('控制回执不得夹带证据页');return;}
 if(r.phase!=='review'||r.epoch!==input.epoch||r.cursor!==input.cursor||!Number.isSafeInteger(r.cursor)||!Array.isArray(r.rows)||r.next!==r.cursor!+r.rows.length||r.next>r.count||bytes(value)>recordingLimits.page)throw Error('录制页已过期或超出限制');
 for(const [i,f] of r.rows.entries()){
   if(!f||f.seq!==r.cursor!+i+1||!Number.isSafeInteger(f.epoch)||f.epoch<1||f.epoch>r.epoch||!Number.isFinite(f.ms)||f.ms<0||!(f.area==='edit'||f.area==='diagram')||!safeId(f.actionId)||!valid(f.action)||f.targets&&(!Array.isArray(f.targets)||f.targets.length>512||f.targets.some((t,j)=>!parseTarget(t as unknown as Json,j))))throw Error('录制证据格式无效');
   if(f.controlLabel!==undefined&&(typeof f.controlLabel!=='string'||f.controlLabel.length>80||f.targets?.length!==1||f.targets[0]?.kind!=='ui'))throw Error('录制控件名称无效。');
   if(f.work!==undefined){
     const work=parseStepWork(f.work,f.area);
     if(work.after?.workspace!==(f.action.kind==='open'?'edit':f.action.kind==='apply'?'diagram':f.area))throw Error('录制工作状态不连续。');
   }
 }
}
