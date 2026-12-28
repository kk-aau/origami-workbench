import {CanvasGlyph} from '../CanvasSectionTitle';
import {lazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useWorkbenchService,type OwnerProps} from './WorkbenchAuthorService';
import {native,serveNative,validateResult,type AuthorClient,type Service} from '../../tutorial/author/channel';

const Composer=lazy(()=>import('./Composer'));
interface LauncherProps extends OwnerProps {
  learning:boolean;
  onLaunch:()=>void;
  onActivity:(busy:boolean)=>void;
}
export function ComposerLauncher({learning,onLaunch,onActivity,...props}:LauncherProps){
  const [open,setOpen]=useState(false),[serving,setServing]=useState(''),[error,setError]=useState('');
  const [pending,setPending]=useState(0);
  const host=useWorkbenchService(props,open||!!serving),service=useRef<Service>(host.service);
  async function enterAuthor<T,>(action:()=>Promise<T>){
    if(learning)throw Error('请先退出当前的正式学习');
    onLaunch();
    setPending(n=>n+1);
    try{return await action();}
    finally{setPending(n=>n-1);}
  }
  // An already open native editor may start a request while the workbench
  // is reading a lesson. Do not claim the workspace for passive polling.
  service.current=(kind,input,signal,scope)=>{
    const call=()=>host.service(kind,input,signal,scope);
    if(kind==='runtime'||kind==='stop'||kind==='surfaces'||(kind==='record'&&input.command!=='start'))return call();
    return enterAuthor(call);
  };
  const active=host.busy||open||pending>0;
  useLayoutEffect(()=>onActivity(active),[active,onActivity]);
  const closeHost=useRef(host.stop);closeHost.current=host.stop;
  const offline=useRef(host.disconnect);offline.current=host.disconnect;
  const compact=useRef('');
  const release=useRef<(()=>void)|undefined>(undefined);
  useEffect(()=>{if(serving)return serveNative(serving,(...args)=>service.current(...args),closed=>{offline.current();if(closed)setServing(current=>current===serving?'':current);});},[serving]);
  useEffect(()=>()=>{release.current?.();if(compact.current)void native('end-compact',{session:compact.current}).catch(()=>{});},[]);
  const client=useMemo<AuthorClient>(()=>{let online=true,generation=1;return {
    status:async()=>({online,generation,seq:0,session:'page',owner:'当前工作台',offer:online?undefined:'当前工作台'}),
    request:async(kind,payload,_draft,_rev,signal)=>{if(!online)throw Error('工作台已断开');const value=await service.current(kind,payload,signal,{draftId:_draft,revision:_rev,session:'page',owner:'当前工作台',generation});return validateResult(kind,value,payload);},
    disconnect:async()=>{offline.current();online=false;generation++;},accept:async()=>{online=true;generation++;},focus:async()=>{},
    close:async()=>{if(compact.current){await native('end-compact',{session:compact.current});compact.current='';}closeHost.current();setOpen(false);release.current?.();online=true;}
  };},[]);
  async function launch(){
    setError('');
    if(window.desktop?.documents){const opened=await native<{compact?:boolean;session:string}>('open');if(!opened.compact)setServing(opened.session);return;}
    if(open)return;
    await navigator.locks.request('origami-tutorial-author-writer',{ifAvailable:true},async lock=>{
      if(!lock){setError('另一个工作台正在编辑，请先关闭其编排器');return;}
      setOpen(true);await new Promise<void>(r=>{release.current=r;});
    });
  }
  return <>{host.ui}<button className="workspace-tab workspace-guide" aria-label="教学编辑 V2" disabled={learning||pending>0} onClick={()=>void enterAuthor(launch).catch(e=>setError(String(e)))}><CanvasGlyph name="nodes"/><span>教学编辑</span></button>{error&&<><output>{error}</output>{window.desktop?.documents&&<button disabled={learning||pending>0} onClick={()=>void enterAuthor(async()=>{const l=await native<{session:string}>('compact');compact.current=l.session;setError('');setOpen(true);}).catch(e=>setError(String(e)))}>打开紧凑作者窗口</button>}</>}
    {open?createPortal(<Suspense fallback="载入教学编排器…">
      <div className={host.busy?"composer-in-practice":"composer-page"}><Composer client={client}/>{host.controls}</div>
    </Suspense>,document.body):host.controls&&createPortal(host.controls,document.body)}</>;
}
