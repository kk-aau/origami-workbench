import {captureAuthorInput} from '../../tutorial/targets/pickBarrier';
import {hasGesture,cancelGesture} from '../../ui/gestures';
import {useLayoutEffect,useRef,useSyncExternalStore} from 'react';
import type {PlaybackSurface} from '../../tutorial/localPlayback';
import type {Picked,View} from '../../tutorial/author/draft';

export interface AuthorSurface{key:string;view:View;get:()=>PlaybackSurface|undefined;begin:(kinds?:readonly string[])=>void;cancel:()=>void}
export interface PickRoute {key:string;revision:string}
type Request={onCancel?:()=>void;routes:readonly PickRoute[];release:()=>void;surface:AuthorSurface;revision:string;commit:(rows:Picked[],id:string,surface:AuthorSurface)=>void};
const surfaces=new Set<AuthorSurface>(),listeners=new Set<()=>void>();
let version=0,active='',request:Request|undefined;
function changed(){version++;listeners.forEach(f=>f());}
export const notifySurfaceChange=changed;
const watch=(f:()=>void)=>{listeners.add(f);return ()=>{listeners.delete(f);};};
let diagnosticTools=false;
export const useDiagnosticTools=()=>useSyncExternalStore(watch,()=>diagnosticTools);
export function showDiagnosticTools(enabled:boolean){diagnosticTools=enabled;changed();}
export const surfaceVersion=()=>useSyncExternalStore(watch,()=>version);
export function chooseSurface(key:string){if(active===key)return;cancelPick();active=key;changed();}
export function readySurfaces(workspace:string){return [...surfaces].filter(s=>{
  const p=s.get();return s.view.workspaceId===workspace&&!!p&&p.node.isConnected&&p.node.checkVisibility({checkVisibilityCSS:true})&&p.node.getClientRects().length&&p.adapter.context().canvasReady;
});}
export async function awaitSurface(address:View,signal:AbortSignal){
 return new Promise<AuthorSurface>((resolve,reject)=>{
   let frame=0;const end=()=>{cancelAnimationFrame(frame);signal.removeEventListener('abort',abort);};
   const abort=()=>{end();reject(signal.reason??Error('已取消工作区导航'));};
   function check(){if(signal.aborted){abort();return;}
     const found=readySurfaces(address.workspaceId).filter(s=>s.view.documentRef===address.documentRef&&s.view.viewportId===address.viewportId);
     if(found.length>1){end();reject(Error('同一工作区地址有多个活动视口'));return;}
     if(found.length===1){end();resolve(found[0]);return;}frame=requestAnimationFrame(check);
   }
   signal.addEventListener('abort',abort,{once:true});check();
 });
}
export const picking=()=>!!request;
function releaseRequest(){const old=request;request=undefined;old?.release();return old;}
export function cancelPick(){const old=releaseRequest();if(old){old.onCancel?.();old.surface.cancel();changed();}}
export function beginPick(s:AuthorSurface,commit:Request['commit'],kinds?:readonly string[],routes:readonly PickRoute[]=[],onCancel?:()=>void){
  cancelPick();const p=s.get();if(!p||!p.adapter.context().canvasReady)throw Error('视口尚未就绪');
  const win=p.node.ownerDocument.defaultView;if(!win)throw Error('工作台窗口已关闭');
  cancelGesture(win.document);
  const release=s.view.viewportId.endsWith('-window')?()=>{}:captureAuthorInput(win,{
    strict:()=>true,
    allow:event=>{
      const el=event.target instanceof Element?event.target:null;if(!el)return false;
      if(event.type==='keydown'&&(event as KeyboardEvent).key==='Escape')return false;
      if(el.closest('.tutorial-target-tools[data-tutorial-author-input] > [role="group"],.tutorial-anchor-panel'))return true;
      if(event.type==='keydown'&&el.matches('g[data-tutorial-cp][data-tutorial-author-input]')){
        const key=event as KeyboardEvent;
        return key.key==='ArrowRight'||(key.ctrlKey||key.metaKey)&&key.key.toLowerCase()==='z';
      }
      if(el.closest('[data-target-input="true"]'))return /^(pointer|mouse|touch|wheel|click|dblclick|contextmenu)/.test(event.type);
      if(el.closest('.author-service-controls button')?.textContent==='取消作者拾取')return true;
      // Legacy button pickers consume click on the registered control themselves.
      return event.type==='click'&&p.node.localName==='button'&&p.node.contains(el)&&p.node.hasAttribute('data-tutorial-author-input');
    },
    handle:event=>{
      if(event.type==='keydown'&&(event as KeyboardEvent).key==='Escape'){
        if(hasGesture(win.document))cancelGesture(win.document);
        else cancelPick();
      }
    }
  });
  request={routes,onCancel,surface:s,revision:p.adapter.context().revision,commit,release:()=>{
    release();
    if(win.document.querySelector('[data-tutorial-author-input] [data-active-gesture]'))cancelGesture(win.document);
  }};
  try{s.begin(kinds);changed();}catch(error){cancelPick();throw error;}
}
export function geometrySurfaceAt(hit:Element){
  const current=request;if(!current)return;
  return readySurfaces(current.surface.view.workspaceId).find(s=>s.view.documentRef===current.surface.view.documentRef&&
    current.routes.some(route=>route.key===s.key&&route.revision===s.get()?.adapter.context().revision)&&s.get()?.node.contains(hit));
}
export function pickGeometry(surface:AuthorSurface,filter:string,kinds?:readonly string[]){
  const current=request;if(!current||!current.routes.some(r=>r.key===surface.key&&r.revision===surface.get()?.adapter.context().revision))throw Error('几何来源已改变，请刷新并重新拾取');
  const allowed=filter==='geometry'?kinds?.filter(k=>k!=='ui'):[filter];
  if(allowed&&(!allowed.length||kinds&&allowed.some(k=>!kinds.includes(k))))throw Error('模块不支持该几何类型');
  const commit=current.commit;chooseSurface(surface.key);beginPick(surface,commit,allowed);
}
export function useAuthorSurface(view:View,identity:string,revision:string,get:AuthorSurface['get'],begin:AuthorSurface['begin'],cancel:()=>void){
  const key=JSON.stringify([view.workspaceId,view.documentRef,view.viewportId,identity]);
  const live=useRef({get,begin,cancel});live.current={get,begin,cancel};
  useLayoutEffect(()=>{
    const entry:AuthorSurface={key,view,get:()=>live.current.get(),begin:kinds=>live.current.begin(kinds),cancel:()=>live.current.cancel()};
    surfaces.add(entry);changed();return ()=>{if(request?.surface===entry)releaseRequest()?.onCancel?.();surfaces.delete(entry);changed();};
  },[key,revision]);
  useSyncExternalStore(watch,()=>active===key);
  const diagnostics=useDiagnosticTools();
  return {active:active===key,diagnostics,external:()=>request?.surface.key===key,commit(rows:Picked[],id:string){
    const r=request;if(r?.surface.key!==key)return false;
    releaseRequest();changed();if(r.surface.get()?.adapter.context().revision===r.revision)r.commit(rows,id,r.surface);
    return true;
  },cancel(){if(request?.surface.key===key){releaseRequest()?.onCancel?.();changed();}}};
}
