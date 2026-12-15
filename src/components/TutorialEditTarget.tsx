import {useCallback,useContext,useLayoutEffect,useEffect,useMemo,useRef,useState,type ReactNode,type RefCallback} from 'react';
import './TutorialTargets.css';
import {PracticeContext} from './tutorialAuthor/PracticeContext';
import {notifySurfaceChange,useAuthorSurface} from './tutorialAuthor/surfaces';
import TutorialPlayback from './TutorialPlayback';
import {createPortal} from 'react-dom';
import {UIAnchors,uiReference,type AnchorScope} from '../tutorial/targets/ui';
import type {Resolution,TargetRef} from '../tutorial/contracts';


export function TutorialEditTarget({documentRef,windowId,revision,active,children,lineTool=false,compare=false,diagramLine=false}:{diagramLine?:boolean;compare?:boolean;lineTool?:boolean;documentRef:string;windowId:string;revision:string;active:boolean;children:(ref:RefCallback<HTMLButtonElement>)=>ReactNode}){
  const practice=useContext(PracticeContext);
  const workspaceId=compare||diagramLine?'diagram':'edit';
  const focusKey=diagramLine?'diagram.tool.line':compare?'diagram.view.compare':lineTool?'edit.tool.line':'edit.view.focus-canvas';
  const viewportId=diagramLine?'diagram-line-tool':compare?'diagram-toolbar':lineTool?'edit-line-tool':'edit-toolbar';
  const label=diagramLine?'线段':compare?'左右对照':lineTool?'绘制直线':'聚焦画布';
  const registry=useMemo(()=>new UIAnchors(new Set([focusKey]),document),[focusKey]);
  const scope=useMemo<AnchorScope>(()=>({workspaceId,viewportId,documentRef,windowId,revision}),[documentRef,windowId,revision,viewportId]);
  const adapter=useMemo(()=>registry.adapter(scope),[registry,scope]);
  const node=useRef<HTMLButtonElement|null>(null),release=useRef<()=>void>(undefined);
  const bind=useCallback((button:HTMLButtonElement|null)=>{release.current?.();release.current=undefined;node.current=button;if(button)release.current=registry.register(scope,focusKey,button);},[scope,registry]);
  useLayoutEffect(()=>{if(!(lineTool||diagramLine)||!node.current)return;const observer=new ResizeObserver(notifySurfaceChange);observer.observe(node.current);return ()=>observer.disconnect();},[lineTool,diagramLine,scope]);
  const [playing,setPlaying]=useState(false);
  const [saved,setSaved]=useState<TargetRef[]>([]);
  const [mode,setMode]=useState<'idle'|'pick'|'chosen'|'preview'>('idle');
  const [result,setResult]=useState<Resolution>(),[hover,setHover]=useState(false);
  const entry=useRef<HTMLButtonElement>(null),savedRef=saved.find(r=>r.documentRef===documentRef&&r.locator.windowId===windowId);
  const ref=useMemo(()=>uiReference(scope,focusKey,savedRef?.id),[scope,savedRef]);
  const getSurface=()=>active&&node.current?{adapter,node:node.current,bounds:node.current.closest(diagramLine?'.diagram-drawing-tools':'nav')??node.current}:undefined;
  const author=useAuthorSurface({workspaceId,documentRef,viewportId},windowId,revision+'-'+active,getSurface,()=>{setHover(false);setMode('pick');},()=>reset());
  const reset=()=>{author.cancel();setMode('idle');setHover(false);setResult(undefined);entry.current?.focus({preventScroll:true});};
  useEffect(()=>{setMode('idle');setHover(false);setResult(undefined);},[documentRef,windowId,active]);
  useEffect(()=>{
    if(mode==='idle'||!active)return;
    const owner=registry.owner,win=owner.defaultView;if(!win)return;
    let frame=0,last='',alive=true;
    function refresh(){
      if(!alive)return;
      const next=adapter.resolveTarget(ref,[]),token=JSON.stringify(next);if(last!==token){last=token;setResult(next);}
      frame=win!.requestAnimationFrame(refresh);
    }
    refresh();
    // Intercept only this registered control. Other workspace inputs retain
    // their own handlers, and keyboard activation also produces a click.
    const button=node.current;
    const click=(e:MouseEvent)=>{e.preventDefault();e.stopImmediatePropagation();if(adapter.resolveTarget(ref,[]).status==='resolved')setMode('chosen');};
    const enter=()=>setHover(true),leave=()=>setHover(false);
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();reset();}};
    if(button&&mode!=='preview'){
      button.setAttribute('data-tutorial-author-input','');button.addEventListener('click',click,true);button.addEventListener('pointerenter',enter);button.addEventListener('pointerleave',leave);button.addEventListener('keydown',escape);
    }
    return ()=>{alive=false;win.cancelAnimationFrame(frame);button?.removeAttribute('data-tutorial-author-input');button?.removeEventListener('click',click,true);button?.removeEventListener('pointerenter',enter);button?.removeEventListener('pointerleave',leave);button?.removeEventListener('keydown',escape);};
  },[adapter,mode,active,ref,registry]);
  const rect=result?.status==='resolved'?result.geometry.rect as number[]:undefined;
  const remote=author.external();
  const confirm=()=>{
    if(adapter.resolveTarget(ref,[]).status!=='resolved')return;
    if(remote){
      if(!author.external())return;
      const target=uiReference(scope,focusKey);author.commit([{ref:target,name:label}],target.id);reset();return;
    }
    setSaved(old=>[...old.filter(row=>row.id!==ref.id),ref]);setMode('preview');
  };
  const panel=mode!=='idle'&&<div className="tutorial-anchor-panel" data-tutorial-author-input={remote?'':undefined} role="group" aria-label="教学控件目标">
    <span role="status">{result&&result.status!=='resolved'?result.reason:mode==='pick'?'请点选'+label:mode==='chosen'?'已选'+label:'已解析控件'}</span>
    {mode==='chosen'&&<button disabled={!rect} onClick={confirm}>确认控件</button>}
    {!remote&&savedRef&&mode==='pick'&&<button onClick={()=>setMode('preview')}>预览已绑定控件</button>}
    {!remote&&savedRef&&mode==='preview'&&<pre>{JSON.stringify(savedRef,null,2)}</pre>}
    <button onClick={reset}>{mode==='preview'?'关闭预览':'取消选取'}</button>
  </div>;
  const outline=mode!=='idle'&&rect&&(remote||hover||mode!=='pick')&&createPortal(<div aria-hidden="true" data-tutorial-anchor-outline="" style={{position:'fixed',pointerEvents:'none',zIndex:9999,left:rect[0],top:rect[1],width:rect[2],height:rect[3],outline:'3px solid #00899b',borderRadius:4}}/>,registry.owner.body);
  // 隔离工程也可能由作者打开。只向当前事务显示确认栏，避开工具栏的裁切和布局。
  if(active&&remote)return <>{children(bind)}{createPortal(panel,registry.owner.body)}{outline}</>;
  return <>{children(bind)}{!practice&&active&&(author.diagnostics||mode!=='idle')&&(!(lineTool||compare||diagramLine)||mode!=='idle')&&<div className="tutorial-edit-target" data-tutorial-author-input={mode!=='idle'||undefined} onKeyDown={e=>{if(mode!=='idle'&&e.key==='Escape'){e.preventDefault();e.stopPropagation();reset();}}}>
    <TutorialPlayback disabled={mode!=='idle'||author.active} targets={savedRef?[savedRef]:[]} onOpen={setPlaying} surface={getSurface}/>
    <button type="button" disabled={playing||author.active} ref={entry} aria-expanded={mode!=='idle'} onClick={()=>mode==='idle'?setMode('pick'):reset()}>选取教学控件</button>
    {panel}{outline}
  </div>}</>;
}
