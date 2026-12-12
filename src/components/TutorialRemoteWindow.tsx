import {useEffect,useReducer,useState} from 'react';
import DiagramCPPreviewWindow from './DiagramCPPreviewWindow';
import {PracticeContext} from './tutorialAuthor/PracticeContext';
import {awaitSurface,beginPick,cancelPick} from './tutorialAuthor/surfaces';
import {TutorialPlaybackOverlay} from './TutorialPlaybackOverlay';
import {useTutorialSpace} from './useTutorialSpace';
import {LocalPlayback} from '../tutorial/localPlayback';
import {resolveTargetTree} from '../tutorial/targets/adapter';
import type {Resolution,Ticket} from '../tutorial/contracts';
import {RemoteChannel,type Wire} from '../tutorial/remoteChannel';
import type {Setup,ChildStatus,Layer} from '../tutorial/remotePlayback';
import './TutorialTargets.css';

export default function TutorialRemoteWindow({token}:{token:string}){
 const [authorPick,setAuthorPick]=useState(false);
 const [channel]=useState(()=>new RemoteChannel(token)),[setup,setSetup]=useState<Setup>(),[port,showPort]=useState<LocalPlayback>(),[status,show]=useState<ChildStatus>(),[error,say]=useState('');
 const [,draw]=useReducer(n=>n+1,0);
 useEffect(()=>{
   const abort=new AbortController();let generation=0,entry='',local:LocalPlayback|undefined,detach:(()=>void)|undefined,unsubscribe:(()=>void)|undefined,unwatch:(()=>void)|undefined;
   const leases=new Map<string,()=>void>();
   const send=(kind:string,data:unknown)=>channel.send(kind,entry,data).catch(err=>say(String(err)));
   const fail=(err:unknown)=>{say(String(err));if(entry)void send('error',String(err));};
   async function prepare(request:Setup){
     const refs=new Map(request.refs.map(r=>[r.id,r]));
     const surface=await awaitSurface(request.address,abort.signal);abort.signal.throwIfAborted();
     const lookup=()=>{const s=surface.get();if(!s||!s.node.isConnected||!s.adapter.context().canvasReady)throw Error('独立视口已失效');return s;};
     const active=new LocalPlayback(lookup,refs);local=active;
     const resolved=(id:string)=>resolveTargetTree(lookup().adapter,refs.get(id)!,refs);
     detach=active.mount(()=>{
       try{
         if(!active.element.isConnected||!active.element.checkVisibility()||active.context().revision!==request.preview.tutorialScope!.revision)throw Error('练习视口已关闭或修订已改变');
         for(const layer of active.layers){const next=layer.binding.targetIds.map(resolved);if(next.some(r=>r.status!=='resolved'))throw Error('独立视口目标失效');layer.targets=next;}
       }catch(err){fail(err);}
     },()=>void send('control',{action:'exit',generation,request:crypto.randomUUID()}));
     unwatch=active.observe(draw);showPort(active);
     const targets=Object.fromEntries([...refs.keys()].map(id=>[id,resolved(id)]));
     await send('ready',{context:active.context(),capabilities:[...active.capabilities],targets});
   }
   function receive(row:Wire){
     if((row.kind==='setup'||row.kind==='pick')&&!entry){
       const request=row.data as Setup;if(request?.address?.stepEntryId!==row.entry||!request.preview?.tutorialScope||!Array.isArray(request.refs))throw Error('无效的练习来源');
       entry=row.entry;setSetup(request);
       if(row.kind==='pick'){setAuthorPick(true);void awaitSurface(request.address,abort.signal).then(surface=>{abort.signal.throwIfAborted();beginPick(surface,(rows,id)=>void send('pickResult',{rows,id,revision:surface.get()?.adapter.context().revision}),(request as Setup&{kinds?:string[]}).kinds,[],()=>{if(!abort.signal.aborted)void send('error','独立窗口已取消拾取');});}).catch(fail);return;}
       void prepare(request).catch(err=>{if(!abort.signal.aborted)fail(err);});return;
     }
     if(row.entry!==entry||!local)return;
     if(row.kind==='subscribe'){
       const ticket=row.data as Ticket;if(ticket.stepEntryId!==entry||ticket.windowId!==token||ticket.revision!==local.context().revision)throw Error('独立视口票据已失效');
       unsubscribe?.();unsubscribe=local.subscribe(ticket,ev=>{if(!document.hidden)void send('input',ev);});
     }else if(row.kind==='layer'){
       const {id,kind,spec,ids,ticket,binding}=row.data as Layer;
       if(leases.has(id)||ticket.windowId!==token||ticket.stepEntryId!==entry)return;
       const refs=local.refs;const targets:Resolution[]=ids.map(id=>{const ref=refs.get(id);if(!ref)throw Error('独立窗口缺少目标');return resolveTargetTree(local!,ref,refs);});
       if(targets.some(r=>r.status!=='resolved'))throw Error('独立窗口目标已失效');
       leases.set(id,kind==='overlay'?local.overlay(spec,targets,ticket,binding):local.presentation(kind,spec,targets,ticket));
     }else if(row.kind==='remove'){const id=String(row.data);leases.get(id)?.();leases.delete(id);}
     else if(row.kind==='status'){const s=row.data as ChildStatus&{feedback?:{message:string}};if(s.feedback)say(s.feedback.message);else {generation=s.generation;show(s);}}
   }
   channel.listen(row=>{try{receive(row);}catch(err){fail(err);}},err=>say(String(err)));
   return ()=>{abort.abort();cancelPick();unsubscribe?.();unwatch?.();leases.forEach(f=>f());detach?.();channel.stop();};
 },[channel,token]);
 const control=(action:string)=>{if(setup&&status)void channel.send('control',setup.address.stepEntryId,{action,generation:status.generation,request:crypto.randomUUID()}).catch(e=>say(String(e)));};
 const confirmations=[...port?.layers??[]].filter(l=>l.spec.kind==='confirm');
 const standardNext=status?.status==='active'&&status.canConfirm&&(!status.manual||!confirmations.length);
 const claim=status?.status==='active'&&status.manual&&status.canConfirm&&confirmations.length===1?confirmations[0]:undefined;
 useTutorialSpace(document,standardNext?()=>control('next'):claim?ev=>port?.confirm(ev,claim.binding.moduleId,true,()=>control('self-confirm')):undefined);
 return <PracticeContext.Provider value><div data-tutorial-practice="">{setup?<DiagramCPPreviewWindow token={token} verified={setup.preview}/>:<p>正在连接来源工作区…</p>}</div>
 {port&&port.layers.size>0&&<TutorialPlaybackOverlay port={port}/>}
 {authorPick&&setup&&<button className="tutorial-play-controls" onClick={()=>void channel.send('error',setup.address.stepEntryId,'作者取消选取')}>取消独立窗口选取</button>}
 {status&&<section className="tutorial-play-controls" aria-label="独立窗口教学播放" data-play-status={status.status} data-play-entry={setup?.address.stepEntryId} data-play-session={setup?.address.sessionId} data-tutorial-author-input="" onKeyDown={e=>{if(e.key==='Escape')control('exit');}}>
 <strong>{status.title}</strong>{status.status==='active'&&<><button onClick={()=>control('pause')}>暂停</button>{confirmations.map(l=><button key={l.binding.moduleId} aria-keyshortcuts={l===claim?'Space':undefined} onClick={ev=>port?.confirm(ev.nativeEvent,l.binding.moduleId,status.manual,()=>control('self-confirm'))}>{String(l.spec.label)}</button>)}{standardNext&&<button aria-keyshortcuts="Space" title="空格键继续" onClick={()=>control('next')}>确认并继续</button>}</>}
 {status.status==='paused'&&<button onClick={()=>control('resume')}>继续播放</button>}<button onClick={()=>control('exit')}>退出教学</button>{error&&<p role="status">{error}</p>}</section>}
 {error&&!status&&<p role="alert">{error}</p>}</PracticeContext.Provider>;
}
