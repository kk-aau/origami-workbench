import type {Address,EventEnvelope,Fields,OverlayBinding,Resolution,TargetRef,Ticket,WorkspaceAdapter,WorkspaceContext} from './contracts';
import type {Control,FlowRuntime} from './runtime';
import type {CPPreviewData} from '../components/DiagramCPPreviewWindow';
import {RemoteChannel} from './remoteChannel';

export type Setup={address:Address;preview:CPPreviewData;refs:TargetRef[]};
export type Ready={context:WorkspaceContext;capabilities:string[];targets:Record<string,Resolution>};
export type Layer={id:string;kind:'overlay'|'policy'|'view';spec:Fields;ids:string[];ticket:Ticket;binding?:OverlayBinding};
export type ChildStatus={title:string;status:string;canConfirm:boolean;step:string;manual:boolean;generation:number};
const controls=new Set<Control>(['next','back','pause','resume','replay','self-confirm']);
export async function openRemote(setup:Setup,signal:AbortSignal,runtime:FlowRuntime,title:string,exit:()=>void,sourceCurrent:()=>boolean){
 const token=crypto.randomUUID(),channel=new RemoteChannel(token),entry=setup.address.stepEntryId;
 const native=window.desktop?.documents;
 if(!native)throw Error('需要桌面 CP 窗口');
 await native.openCPPreview(setup.preview.tutorialScope!.phase==='before'?'before':'after',token,true);
 let listener:((ev:EventEnvelope)=>void)|undefined,ticket:Readonly<Ticket>|undefined,handshake=false,closed=false;
 const seen=new Set<string>(),log:{type:string;message:string;entry:string}[]=[];
 function record(row:(typeof log)[number]){if(log.length>=100)log.shift();log.push(row);}
 const dispose=()=>{if(closed)return;closed=true;signal.removeEventListener('abort',dispose);void channel.dispose();};
 const lost=()=>{const current=runtime.snapshot.address;if(!closed&&current?.stepEntryId===entry)runtime.notify({...current,type:'window-closed',windowId:token,messageId:crypto.randomUUID()});};
 const send=(kind:string,data:unknown)=>{void channel.send(kind,entry,data).catch(lost);};
 try{
  signal.throwIfAborted();signal.addEventListener('abort',dispose,{once:true});
  const ready=await new Promise<Ready>((ok,no)=>{
   const abort=()=>no(Error('独立窗口准备已取消'));signal.addEventListener('abort',abort,{once:true});
   const fail=(err:unknown)=>{signal.removeEventListener('abort',abort);if(handshake)lost();else no(err);};
   channel.listen(row=>{
    if(row.entry!==entry)return;
    if(row.kind==='error'){fail(Error(String(row.data)));return;}
    if(row.kind==='ready'&&!handshake){
      const ready=row.data as Ready,c=ready?.context,a=setup.address;
      if(!c||!c.active||!c.canvasReady||c.windowId!==token||c.documentRef!==a.documentRef||c.workspaceId!==a.workspaceId||!c.viewportIds.includes(a.viewportId)||c.revision!==setup.preview.tutorialScope!.revision||!Array.isArray(ready.capabilities)||!ready.targets){fail(Error('独立视口与来源工程不一致：'+JSON.stringify({actual:c,expected:{windowId:token,documentRef:a.documentRef,workspaceId:a.workspaceId,viewportId:a.viewportId,revision:setup.preview.tutorialScope!.revision}})));return;}
      handshake=true;signal.removeEventListener('abort',abort);ok(ready);return;
    }
    if(!handshake||!ticket||closed)return;
    if(row.kind==='input'){
      const ev=row.data as EventEnvelope;
      if(!ev||ev.source!=='learner'||!['pointer.click','selection.changed','tutorial.confirmed'].includes(ev.type)||!ev.payload||typeof ev.actionId!=='string'||typeof ev.eventId!=='string'||!Number.isFinite(ev.timestamp)||Object.entries(ticket).some(([k,v])=>ev[k as keyof Ticket]!==v))return;
      const key=ev.type+'/'+ev.actionId;if(seen.has(key)||seen.has(ev.eventId))return;
      seen.add(key);seen.add(ev.eventId);record({type:ev.type,message:JSON.stringify(ev.payload),entry});listener?.(ev);
    }else if(row.kind==='control'){
      const cmd=row.data as {action:Control|'exit';generation:number;request:string},current=runtime.snapshot.address;
      if(!cmd||!current||current.stepEntryId!==entry||current.generation!==cmd.generation||typeof cmd.request!=='string'||seen.has(cmd.request))return;
      seen.add(cmd.request);if(cmd.action==='exit')exit();else if(controls.has(cmd.action))runtime.control(cmd.action,current);
    }
   },fail);
   channel.send('setup',entry,setup).catch(fail);
  });
  signal.throwIfAborted();
  const lease=(kind:Layer['kind'],spec:Fields,targets:readonly Resolution[],t:Readonly<Ticket>,binding?:OverlayBinding)=>{
   const id=crypto.randomUUID(),ids=binding?.targetIds??targets.map(r=>Object.keys(ready.targets).find(k=>{const s=ready.targets[k];return s.status==='resolved'&&r.status==='resolved'&&s.identity===r.identity;})!);
   send('layer',{id,kind,spec,ids,ticket:t,binding});return ()=>send('remove',id);
  };
  const adapter:WorkspaceAdapter={
   capabilities:new Set(ready.capabilities),context:()=>({...ready.context,active:ready.context.active&&sourceCurrent()}),
   resolveTarget:ref=>ready.targets[ref.id]??{status:'missing',reason:'该目标没有在独立 CP 视口验证'},
   subscribe(t,f){ticket=t;listener=f;send('subscribe',t);return ()=>{listener=undefined;};},
   overlay:(s,r,t,b)=>lease('overlay',s,r,t,b),presentation:(k,s,r,t)=>lease(k,s,r,t),
   feedback:(t,id,state,message)=>{record({entry:t.stepEntryId,type:state,message});send('status',{feedback:{id,state,message}});}
  };
  const update=()=>{const s=runtime.snapshot;if(s.address?.stepEntryId===entry)send('status',{title,generation:s.address.generation,status:s.status,canConfirm:s.canConfirm,step:s.stepId,manual:s.completionMode==='manual'});};
  const unwatch=runtime.subscribe(update);update();
  return {adapter,log,release:()=>{unwatch();dispose();}};
 }catch(err){dispose();throw err;}
}
