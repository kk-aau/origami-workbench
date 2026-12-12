import {FlowRuntime,type LearningGrant} from './runtime';
import {WorkspaceAdapterRegistry,type Address,type Mode,type ModuleRegistry,type TutorialDocument} from './contracts';
import {LocalPlayback,type PlaybackSurface} from './localPlayback';

type RemotePort=Awaited<ReturnType<typeof import('./remotePlayback').openRemote>>;
export type ActivateSurface=(address:Readonly<Address>,signal:AbortSignal)=>Promise<(()=>PlaybackSurface|undefined)|RemotePort>;
export function visibleSurface(surface:PlaybackSurface|undefined){
  if(!surface)return false;
  const node=surface.node,rect=node.getBoundingClientRect(),ctx=surface.adapter.context();
  return node.isConnected&&rect.width>0&&rect.height>0&&node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&ctx.active&&ctx.canvasReady;
}

async function waitForLocal(lookup:()=>PlaybackSurface|undefined,address:Readonly<Address>,signal:AbortSignal){
  const match=()=>{const s=lookup(),c=s?.adapter.context();return visibleSurface(s)&&c?.workspaceId===address.workspaceId&&c.documentRef===address.documentRef&&c.viewportIds.includes(address.viewportId)?s:undefined;};
  const first=match();if(first)return first;
  return new Promise<PlaybackSurface>((resolve,reject)=>{
    let frame=0;const finish=()=>{cancelAnimationFrame(frame);signal.removeEventListener('abort',cancel);};
    const cancel=()=>{finish();reject(Error('工作视口准备已取消'));};
    const check=()=>{if(signal.aborted){cancel();return;}const s=match();if(s){finish();resolve(s);}else frame=requestAnimationFrame(check);};
    signal.addEventListener('abort',cancel,{once:true});check();
  });
}

/** One owner drives the production runtime. Surfaces are leased to individual step entries. */
export class TutorialSession {
  static current?:TutorialSession;
  readonly runtime:FlowRuntime;
  readonly adapters=new WorkspaceAdapterRegistry();
  readonly names:Map<string,string>;
  readonly ownerKey:string;
  port:LocalPlayback;
  private releasePort=()=>{};
  private unlisten=()=>{};
  private refs;
  private log:LocalPlayback['log']=[];
  private archiveEvents(rows:LocalPlayback['log']){
    this.log=[...this.log,...rows].slice(-200);
  }
  get events(){return [...this.log,...this.port.log].slice(-200);}
  constructor(readonly doc:TutorialDocument,registry:ModuleRegistry,initial:()=>PlaybackSurface|undefined,readonly mode:Mode,
    learning:LearningGrant|undefined,activation:ActivateSurface|undefined,draw:()=>void,exit:()=>void){
    const previous=TutorialSession.current;
    if(previous&&previous.mode!=='preview')throw Error('已有教学会话，请先退出当前教学，或取消本次启动。');
    previous?.close();
    const first=initial();if(!visibleSurface(first))throw Error('当前工作视口尚未就绪');
    const ctx=first!.adapter.context();
    this.refs=new Map(doc.targets.map(t=>[t.id,t]));
    this.port=new LocalPlayback(()=>first!,this.refs);
    this.names=new Map(doc.steps.map(s=>[s.id,s.name]));
    this.ownerKey=JSON.stringify([ctx.windowId,ctx.revision]);
    const adapters=this.adapters;
    this.runtime=new FlowRuntime(doc,registry,adapters,{activate:async(address,_practice,signal)=>{
      this.releasePort();
      const lookup=activation?await activation(address,signal):initial;
      signal.throwIfAborted();
      if(typeof lookup!=='function'){
        const key=address.sessionId+'/'+address.stepEntryId,unregister=adapters.register(key,lookup.adapter);
        let retired=false;const release=()=>{if(retired)return;retired=true;this.archiveEvents(lookup.log);lookup.release();unregister();signal.removeEventListener('abort',release);};
        this.releasePort=release;signal.addEventListener('abort',release,{once:true});draw();return key;
      }
      const actual=await waitForLocal(lookup,address,signal);signal.throwIfAborted();
      const port=new LocalPlayback(()=>lookup()??actual,this.refs);
      this.archiveEvents(this.port.log);this.port=port;
      const key=address.sessionId+'/'+address.stepEntryId;
      const unregister=adapters.register(key,port),unwatch=port.observe(draw);
      const refresh=()=>{
        if(!this.runtime.navigating&&(!actual.node.isConnected||!actual.node.checkVisibility({checkVisibilityCSS:true,checkOpacity:true}))&&this.runtime.snapshot.status==='active'){
          const now=this.runtime.snapshot.address;if(now)this.runtime.notify({...now,type:'navigation-cancelled',windowId:now.owner,messageId:crypto.randomUUID()});return;
        }
        this.runtime.refreshTargets();
      };
      const visibility=()=>{const s=this.runtime.snapshot;if(actual.node.ownerDocument.hidden&&s.status==='active'&&s.address)this.runtime.control('pause',s.address);};
      actual.node.ownerDocument.addEventListener('visibilitychange',visibility);
      const unmount=port.mount(refresh,exit,mode==='preview');
      let disposed=false;
      const release=()=>{if(disposed)return;disposed=true;actual.node.ownerDocument.removeEventListener('visibilitychange',visibility);unwatch();unmount();unregister();signal.removeEventListener('abort',release);};
      this.releasePort=release;signal.addEventListener('abort',release,{once:true});draw();
      return key;
    }},{owner:ctx.windowId,mode,learning});
    this.unlisten=this.runtime.subscribe(()=>{if(this.runtime.snapshot.status==='finished')this.releasePort();draw();});
    TutorialSession.current=this;
  }
  close=()=>{this.unlisten();this.runtime.stop();this.releasePort();if(TutorialSession.current===this)TutorialSession.current=undefined;};
}
