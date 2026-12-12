import type {SlotValue} from './dynamicSlots';
import type {Condition,Step,TutorialDocument} from './contracts';
import {type Destination,type GraphFlow,type Transition,type Trigger,type Truth} from './graphFlow';

export const linearRoutePolicy={first:0,next:(index:number)=>index+1,back:(index:number)=>index-1};
export type RouteAction=Trigger|'debug-skipped'|'back'|'replay'|'retry';
export interface VisitMove {outputs?:SlotValue[];action:RouteAction;from:string;to:Destination;edge?:string;errorCode?:string;detectorId?:string; guards?:Record<string,boolean>;leases:string[]}
export interface GraphJournal {version:1;start:string;moves:VisitMove[]}
export interface Visit {outputs?:SlotValue[];id:number;step:string;leases:string[]}
const sameDest=(a:Destination,b:Destination)=>'stepId' in a?'stepId' in b&&a.stepId===b.stepId:'end' in b&&a.end===b.end;
export const initialStep=(d:TutorialDocument)=>d.schemaVersion===3?d.steps.find(s=>s.id===d.flow.entryStepId)!:d.steps[0];
export class GraphRoutePolicy{
 readonly path:Visit[]; readonly counts=new Map<string,number>();readonly journal:GraphJournal;
 private readonly limits=new Map<string,number>();private readonly outs=new Map<string,Transition[]>(); terminal?:'exited'|'completed';
 constructor(readonly flow:GraphFlow,private readonly steps:readonly Step[],journal?:GraphJournal,initial=flow.entryStepId){
   this.journal={version:1,start:initial,moves:[]};this.path=[{id:1,step:initial,leases:[]}];
   for(const t of flow.transitions){if(t.maxTraversals!==undefined)this.limits.set(t.id,t.maxTraversals);const rows=this.outs.get(t.fromStepId)??[];rows.push(t);this.outs.set(t.fromStepId,rows);}
   for(const rows of this.outs.values())rows.sort((a,b)=>Number(!a.guard)-Number(!b.guard)||a.priority-b.priority);
   if(journal){if(journal.version!==1||journal.start!==initial||!Array.isArray(journal.moves)||journal.moves.length>flow.maxTotalVisits)throw Error('图进度入口或预算不符');
     for(const m of journal.moves){if(!m||m.action==='debug-skipped'||typeof m!=='object'||Object.keys(m).some(k=>!['action','from','to','edge','errorCode','detectorId','guards','leases','outputs'].includes(k))||m.guards&&Object.values(m.guards).some(v=>typeof v!=='boolean')||!m.to||Object.keys(m.to).length!==1||m.action!=='error'&&(m.detectorId!==undefined||m.errorCode!==undefined))throw Error('图检查点转换的字段无效');const expected=this.plan(m.action,m.leases,(_g,id)=>m.guards&&Object.hasOwn(m.guards,id)?m.guards[id]:'unknown',m.errorCode,m.detectorId);
       if(!expected||!sameDest(expected.to,m.to)||expected.edge!==m.edge||expected.from!==m.from||JSON.stringify(expected.guards)!==JSON.stringify(m.guards))throw Error('图进度的路径或分支证据无效');
       this.apply(expected);
     }
   }
 }
 get current(){return this.path.at(-1)!;}
 get canBack(){return !this.terminal&&this.path.length>1;}
 plan(action:RouteAction,leases:string[],read:(guard:Condition,id:string)=>Truth,errorCode?:string,detectorId?:string):VisitMove|undefined {
   if(this.terminal)throw Error('图流程已经结束');
   const from=this.current.step,step=this.steps.find(s=>s.id===from)!;
   if(!step||!Array.isArray(leases)||leases.length>step.modules.length||new Set(leases).size!==leases.length||leases.some(id=>!step.modules.some(m=>m.id===id&&m.lifetime==='tutorial')))throw Error('图访问视觉租约不合法');
   const base={action,from,leases:[...leases]};let to:Destination;
   if(action==='back'||action==='retry'||action==='replay'){
     if(action==='back'&&!this.canBack)return;
     to={stepId:action==='back'?this.path.at(-2)!.step:from};
   }else{
     if(!['completed','skipped','debug-skipped','error'].includes(action)||action==='skipped'&&!step.allowSkip)throw Error('动作未经授权');
     // Debug bypasses completion only. Route guards and the visit budget still apply.
     const trigger=action==='debug-skipped'?(step.allowSkip?'skipped':'completed'):action;
     const candidates=this.outs.get(from)?.filter(t=>t.trigger===trigger&&(action!=='error'||t.errorCode===errorCode&&t.detectorId===detectorId))??[];
     const guards:Record<string,boolean>=Object.create(null);let route:Transition|undefined;
     for(const t of candidates){
       if(t.guard){const value=read(t.guard,t.id);if(value==='unknown')throw Error('分支条件尚未确定，请检查检测器或恢复对应视口');guards[t.id]=value;if(!value)continue;}
       route=t;break;
     }
     if(!route){if(action==='error')return;throw Error('没有符合条件的出口');}
     const exhausted=route.maxTraversals!==undefined&&(this.counts.get(route.id)??0)>=route.maxTraversals;
     if(exhausted&&!route.onExhausted)throw Error('已到达这条纠错路径的次数上限');
     to=exhausted?route.onExhausted!:route.to;
     this.checkBudget(to);return {...base,to,edge:route.id,...action==='error'?{errorCode,detectorId}:{},...Object.keys(guards).length?{guards}:{}};
   }
   this.checkBudget(to);return {...base,to};
 }
 private checkBudget(to:Destination){if(this.journal.moves.length+1>=this.flow.maxTotalVisits&&'stepId' in to)throw Error('已到达本次学习的总访问上限');}
 apply(m:VisitMove){
   this.journal.moves.push(m);this.current.leases=[...m.leases];this.current.outputs=m.outputs;
   if(m.edge){const used=this.counts.get(m.edge)??0,limit=this.limits.get(m.edge);if(limit===undefined||used<limit)this.counts.set(m.edge,used+1);}
   if('end' in m.to){this.terminal=m.to.end;return;}
   if(m.action==='back')this.path.splice(-2);
   else if(m.action==='retry'||m.action==='replay')this.path.pop();
   this.path.push({id:this.journal.moves.length+1,step:m.to.stepId,leases:[]});
 }
 pending(m:VisitMove):GraphJournal{return {...this.journal,moves:[...this.journal.moves,m]};}
}
