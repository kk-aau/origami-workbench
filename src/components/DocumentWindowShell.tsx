import {useCallback,useEffect,useLayoutEffect,useRef,useState,type MouseEvent,type PointerEvent} from 'react';
import type {DesktopDocumentBounds,DesktopDocumentCommand,DesktopDocumentMenuItem,DesktopDocumentSnapshot} from '../desktop';
import {activateLayoutDocument,createDocumentWindowLayout,documentGroups,documentViewBounds,moveLayoutDocument,reconcileDocumentWindowLayout,tabInsertionIndex,type DocumentGroup,type DocumentWindowLayout} from '../app/documentWindowLayout';
import {readTheme,THEME_KEY} from '../app/theme';
import {describeSaveContext} from '../app/saveContext';
import {runtimeRelease} from '../app/api';
import {onThemeChange} from '../ui/appearance';
import {workspaceStyleKey} from '../app/workspaceStyle';
import {workspaceThemeSync} from '../app/workspaceThemeSync';
import WindowControls,{handleDesktopTitlebarMouseDown} from './WindowControls';
import {ChromeIcon} from './HeaderMenu';
import './DocumentWindowShell.css';
import ProjectFileDrop from './ProjectFileDrop';
import {identifyProjectFile} from '../app/projectFileRoutingTask';
import {projectFileWorkspace} from '../app/projectFileRouting';
import {launchWorkspaceFile} from '../app/workspaceFileWindow';

const workspaceNames={edit:'折痕编辑',design:'基础形设计',generate:'创作工具',precrease:'自动预折',tess:'镶嵌设计',sim:'三维模拟',diagram:'折序绘图'};
type MenuKind='file'|'edit'|'workspace';
interface TabDrag {id:string;pointerId:number;x:number;y:number;button:HTMLButtonElement;moving:boolean}
const message=(cause:unknown)=>cause instanceof Error?cause.message:String(cause);
const workspaceFiles={generate:'创作工具',precrease:'预折',edit:'折痕',design:'设计',tess:'折痕',sim:'折痕',diagram:'折序'};
// The destination for Save As is always chosen independently of Ctrl+S.
function saveAsTitle(value?:string){
 const keys='（Ctrl+Shift+S）';
 switch(value){
  case 'generate-file':return '选择位置，另存当前设计'+keys;
  case 'crease-library':case 'crease-file':return '选择位置，另存当前折痕工程'+keys;
  case 'diagram-library':case 'diagram-file':return '选择位置，另存当前折序工程'+keys;
  case 'design-library':case 'design-file':return '选择位置，另存当前基础形设计工程'+keys;
  case 'precrease-library':case 'precrease-file':return '选择位置，另存独立预折方案 .precrease.json'+keys;
  case 'artwork-library':case 'artwork-file':return '选择位置，另存当前完整作品 .oriw'+keys;
  case 'artwork-json':return '选择位置，另存当前完整作品 JSON'+keys;
  case 'practice':return '练习期间不另存原工程'+keys;
  default:return '另存当前工程'+keys;
 }
}
function saveMenuLabel(label:string){return label?'保存工程 · '+label:'保存工程';}
const saveClock=new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});

function TabGlyph({kind}:{kind:'close'|'plus'|'more'}){
 const paths={close:'m5 5 10 10M15 5 5 15',plus:'M10 4v12M4 10h12',more:'m5 8 5 5 5-5'};
 return <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]}/></svg>;
}

/** Native child Webviews own the documents. This component only owns chrome and layout. */
export default function DocumentWindowShell(){
 const service=window.desktop?.documents;
 const [snapshot,setSnapshot]=useState<DesktopDocumentSnapshot|null>(null),[layout,setLayout]=useState<DocumentWindowLayout>(()=>createDocumentWindowLayout());
 const [failure,setFailure]=useState(''),[working,setWorking]=useState(false),[draggedId,setDraggedId]=useState<string|null>(null),[fallbackMenu,setFallbackMenu]=useState<{kind:MenuKind;items:DesktopDocumentMenuItem[];x:number;y:number}|null>(null);
 const [dropSlot,setDropSlot]=useState<{id:string;after:boolean}|null>(null);
 const [layoutFailure,setLayoutFailure]=useState('');
 const [updateVersion,setUpdateVersion]=useState(''),[updateMessage,setUpdateMessage]=useState('');
 const checking=useRef<ReturnType<NonNullable<typeof service>['checkUpdate']>|null>(null);
 const snapshotRef=useRef(snapshot),layoutRef=useRef(layout),stage=useRef<HTMLDivElement>(null),paneElements=useRef(new Map<string,HTMLDivElement>()),disposed=useRef(false);
 const pendingBounds=useRef<{rects:DesktopDocumentBounds[];viewport:{width:number;height:number}}|null>(null),sendingBounds=useRef(false),lastBounds=useRef('');
 const dragged=useRef<TabDrag|null>(null),suppressClick=useRef<string|null>(null);
 const tabButtons=useRef(new Map<string,HTMLButtonElement>());
 const endDrag=useCallback(()=>{
  const drag=dragged.current;if(!drag)return;
  dragged.current=null;
  if(drag.moving)suppressClick.current=drag.id;
  if(drag.button.hasPointerCapture(drag.pointerId))drag.button.releasePointerCapture(drag.pointerId);
  setDraggedId(null);setDropSlot(null);
 },[]);
 useEffect(()=>{
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&dragged.current){event.preventDefault();suppressClick.current=dragged.current.id;endDrag();}};
  window.addEventListener('keydown',escape);window.addEventListener('blur',endDrag);
  return()=>{window.removeEventListener('keydown',escape);window.removeEventListener('blur',endDrag);};
 },[endDrag]);
 snapshotRef.current=snapshot;layoutRef.current=layout;
 const ingest=useCallback((value:DesktopDocumentSnapshot)=>{
  if(disposed.current)return;
  const prior=snapshotRef.current;if(prior&&value.windowId===prior.windowId&&value.revision<prior.revision)return;
  snapshotRef.current=value;setSnapshot(value);
  const owner=value.windows.find(item=>item.id===value.windowId),owned=value.documents.filter(item=>!item.home&&item.windowId===value.windowId).map(item=>item.id);
  setLayout(before=>reconcileDocumentWindowLayout(before,owner?.documentIds.filter(id=>owned.includes(id))??owned,owner?.activeId));
 },[]);
 const refresh=useCallback(async()=>{if(!service)return null;const value=await service.list();ingest(value);return value;},[service,ingest]);
 const run=useCallback(async(action:()=>Promise<unknown>)=>{setFailure('');setWorking(true);try{return await action();}catch(cause){setFailure(message(cause));return undefined;}finally{if(!disposed.current)setWorking(false);}},[]);
 useEffect(()=>{
  disposed.current=false;if(!service)return;
  const off=service.subscribe(ingest);
  void service.list().then(ingest).catch(cause=>{if(!disposed.current)setFailure(message(cause));});
  return()=>{disposed.current=true;off();};
 },[service,ingest,refresh]);

 const ownViews=snapshot?.documents.filter(item=>item.windowId===snapshot.windowId)??[];
 const home=ownViews.find(item=>item.home),ownDocuments=ownViews.filter(item=>!item.home),documents=new Map((snapshot?.documents??[]).map(item=>[item.id,item]));
 const active=documents.get(layout.activeId??'');
 const generating=active?.workspace==='generate';
 const generatorUnavailable=generating&&active.saveContext!=='generate-file';
 const saveHint=describeSaveContext(active?.saveContext);
 const savedAt=active?.savedAt&&saveHint.label&&active.saveContext!=='practice'?new Date(active.savedAt):undefined;
 const savedTitle=savedAt?`上次保存于 ${savedAt.toLocaleString('zh-CN',{hour12:false})}。${active?.dirty?'仍有未保存的修改。':''}点击打开工作区选项查看保存位置。`:undefined;
 const workspace=active?.workspace??home?.workspace??'edit';
 useLayoutEffect(()=>{
  const key=workspaceStyleKey(THEME_KEY,workspace);
  const subscription=workspaceThemeSync.subscribe((_,theme)=>{document.documentElement.dataset.theme=theme;});
  const refreshTheme=()=>subscription.refresh(workspace);
  const storage=(event:StorageEvent)=>{if(event.key===key)refreshTheme();};
  const unsubscribe=onThemeChange(scope=>{if(scope===workspace)refreshTheme();});
  document.documentElement.dataset.theme=readTheme(undefined,workspace);refreshTheme();
  window.addEventListener('focus',refreshTheme);window.addEventListener('storage',storage);
  return ()=>{subscription.dispose();unsubscribe();window.removeEventListener('focus',refreshTheme);window.removeEventListener('storage',storage);};
 },[workspace]);
 const checkUpdate=useCallback(async(manual:boolean)=>{
  if(!service)return;
  const channel=runtimeRelease();
  if(!channel.enabled){
    setUpdateVersion('');
    if(manual)setUpdateMessage(channel.reason);
    return;
  }
  if(manual)setUpdateMessage('正在检查更新…');
  const pending=checking.current??(checking.current=service.checkUpdate());
  try{
   const {available,current,latest}=await pending;
   if(disposed.current)return;
   setUpdateVersion(available?latest:'');
   if(available)setUpdateMessage('');
   else if(manual)setUpdateMessage(current===latest?`已是最新版本 ${current}`:`当前 ${current}，公开版本 ${latest}`);
  }catch(error){if(manual&&!disposed.current)setUpdateMessage(message(error));}
  finally{if(checking.current===pending)checking.current=null;}
 },[service]);
 const mainShell=snapshot?.windowId==='main';
 useEffect(()=>{
  if(!mainShell||!runtimeRelease().enabled)return;
  const timer=window.setTimeout(()=>void checkUpdate(false),1000);
  return ()=>window.clearTimeout(timer);
 },[mainShell,checkUpdate]);
 const command=useCallback(async(value:DesktopDocumentCommand,id=layoutRef.current.activeId??home?.id)=>{
  if(!service||!id)throw Error('请先新建或选择作品。');
  if(id===home?.id&&!['new','open','settings','library'].includes(value)&&!value.startsWith('workspace:'))return;
  const item=snapshotRef.current?.documents.find(doc=>doc.id===id);
  if(item?.workspace==='generate'){
   if(['save-artwork','save-crease','undo','redo','library','artwork-overview','print'].includes(value))return;
   if(['save','save-file','save-file-as','export'].includes(value)&&item.saveContext!=='generate-file')return;
  }
  await service.sendCommand(id,value);
 },[service,home?.id]);
 const activate=useCallback(async(id:string)=>{if(!service)return;setLayout(value=>activateLayoutDocument(value,id));try{await service.activate(id);}catch(cause){setFailure(message(cause));await refresh().catch(()=>{});}},[service,refresh]);
 const create=()=>run(()=>command('new'));
 const selectedTabs=documentGroups(layout.root).map(group=>group.selectedId).join(',');
 useLayoutEffect(()=>{for(const group of documentGroups(layoutRef.current.root)){if(group.selectedId)tabButtons.current.get(group.selectedId)?.closest<HTMLElement>('[data-document-tab]')?.scrollIntoView({block:'nearest',inline:'nearest'});}},[selectedTabs]);

 const sendBounds=useCallback(async()=>{
  if(!service||sendingBounds.current)return;sendingBounds.current=true;
  try{while(pendingBounds.current&&!disposed.current){
   const measurement=pendingBounds.current;pendingBounds.current=null;const {rects,viewport}=measurement;const signature=JSON.stringify(measurement);if(signature===lastBounds.current)continue;
   try{await service.setBounds(rects,viewport);lastBounds.current=signature;if(!disposed.current)setLayoutFailure('');}
   catch(cause){
    let obsolete=false;
    try{const latest=await service.list();const owned=new Set(latest.documents.filter(item=>item.windowId===latest.windowId).map(item=>item.id));obsolete=rects.some(rect=>!owned.has(rect.id));ingest(latest);}catch{/* Keep the original layout error when ownership cannot be checked. */}
    lastBounds.current='';
    if(!disposed.current)setLayoutFailure(obsolete?'':'作品视图布局未更新：'+message(cause));
   }
  }}
  finally{sendingBounds.current=false;}
 },[service,ingest]);
 const measure=useCallback(()=>{
  const current=snapshotRef.current;if(!service||!current)return;
  for(const group of documentGroups(layoutRef.current.root)){if(group.selectedId)tabButtons.current.get(group.selectedId)?.closest<HTMLElement>('[data-document-tab]')?.scrollIntoView({block:'nearest',inline:'nearest'});}
  const rectangles=new Map<string,DOMRect>();for(const group of documentGroups(layoutRef.current.root)){const element=paneElements.current.get(group.id);const id=element?.dataset.nativeDocument;if(element&&id)rectangles.set(id,element.getBoundingClientRect());}
  const viewport={width:window.innerWidth,height:window.innerHeight};
  if(viewport.width<1||viewport.height<1)return;
  const rects=current.documents.filter(item=>item.windowId===current.windowId).map(({id})=>documentViewBounds(id,rectangles.get(id),viewport));
  pendingBounds.current={rects,viewport};
  void sendBounds();
 },[service,sendBounds]);
 const ownership=ownViews.map(item=>item.id).join(',');
 useLayoutEffect(()=>{
  let request=0;const update=()=>{cancelAnimationFrame(request);request=requestAnimationFrame(measure);};
  const observer=new ResizeObserver(update);if(stage.current)observer.observe(stage.current);for(const element of paneElements.current.values())observer.observe(element);
  const off=window.desktop?.window?.onStateChanged(()=>{lastBounds.current='';update();});
  window.addEventListener('resize',update);update();
  return()=>{off?.();observer.disconnect();window.removeEventListener('resize',update);cancelAnimationFrame(request);};
 },[layout,ownership,measure]);
 useEffect(()=>{document.title=active?`${active.title||'未命名作品'} · 折纸工坊`:'折纸工坊';},[active?.title]);

 async function act(id:string){
  setFallbackMenu(null);
  if(id==='check-update'){void checkUpdate(true);return;}
  if(id==='new'){await create();return;}
  if(id==='open'||id==='workspace-open'){await command('open');return;}
  if(id==='close'){if(active)await service?.close(active.id);await refresh();return;}
  if(id==='close-window'){await window.desktop?.window?.close();return;}
  await command(id as DesktopDocumentCommand);
 }
 function menuItems(kind:MenuKind):DesktopDocumentMenuItem[]{
  const enabled=!!active?.ready,editable=enabled&&!active?.busy&&!active?.saving;
  if(kind==='file'&&generating)return [
   {id:'new',label:'新建设计\tCtrl+N',enabled:editable},
   {id:'open',label:'打开设计…\tCtrl+O',enabled:editable},
   {id:'save-file',label:'保存设计…\tCtrl+S',enabled:editable&&!generatorUnavailable},
   {id:'save-file-as',label:'另存为…\tCtrl+Shift+S',enabled:editable&&!generatorUnavailable},
   {id:'export',label:'导出…',enabled:editable&&!generatorUnavailable},
   {id:'file-separator',label:'',separator:true},
   {id:'settings',label:'工作区选项…',enabled},
   {id:'check-update',label:'检查更新…',enabled:!!service},
   {id:'file-close-separator',label:'',separator:true},
   {id:'close',label:'关闭创作工具\tCtrl+W'},
   {id:'close-window',label:'关闭窗口'},
  ];
  if(kind==='file')return[{id:'new',label:'新建作品\tCtrl+N'},{id:'open',label:'打开作品…\tCtrl+O',enabled:!!service},{id:'save-file',label:saveMenuLabel(saveHint.label)+'\tCtrl+S',enabled:editable},{id:'save-file-as',label:'另存为…\tCtrl+Shift+S',enabled:editable},{id:'file-workspace-separator',label:'',separator:true},{id:'workspace-open',label:`打开${workspaceFiles[active?.workspace??'edit']}工程…`,enabled:editable},{id:'export',label:'导出当前工作区…',enabled:editable},{id:'print',label:(active?.workspace==='diagram'?'打印折序…':'打印折痕图…')+'\tCtrl+P',enabled:editable&&active?.workspace!=='design'&&active?.workspace!=='precrease'},{id:'file-separator',label:'',separator:true},{id:'library',label:'打开文档库',enabled:editable},{id:'artwork-overview',label:'作品总览与恢复副本',enabled},{id:'settings',label:'工作区选项…',enabled:!!(active??home)?.ready},{id:'check-update',label:'检查更新…',enabled:!!service},{id:'file-close-separator',label:'',separator:true},{id:'close',label:'关闭当前作品\tCtrl+W',enabled:!!active},{id:'close-window',label:'关闭窗口'}];
  if(kind==='edit')return[{id:'undo',label:'撤销\tCtrl+Z',enabled:editable},{id:'redo',label:'重做\tCtrl+Shift+Z',enabled:editable}];
  if(kind==='workspace')return (Object.keys(workspaceNames) as (keyof typeof workspaceNames)[]).map(value=>({id:'workspace:'+value,label:workspaceNames[value],checked:active?.workspace===value,enabled:!!(active??home)?.ready}));
  return [];
 }
 async function openMenu(kind:MenuKind,event:MouseEvent<HTMLButtonElement>){
  const box=event.currentTarget.getBoundingClientRect(),items=menuItems(kind);
  if(service){await run(async()=>{const selected=await service.popupMenu(items,{x:box.left,y:box.bottom});if(selected)await act(selected);});}
  else setFallbackMenu(value=>value?.kind===kind?null:{kind,items,x:box.left,y:box.bottom});
 }
 useEffect(()=>{
  const key=(event:KeyboardEvent)=>{
   if(event.defaultPrevented||event.repeat||event.isComposing||event.altKey||!(event.ctrlKey||event.metaKey))return;
   const target=event.target as HTMLElement|null;if(target?.closest('input,textarea,select,[contenteditable=true]'))return;
   const value=event.key.toLowerCase();let action:string|undefined;
   if(value==='n')action='new';else if(value==='w')action='close';else if(value==='s')action=event.shiftKey?'save-file-as':'save-file';else if(value==='o')action='open';else if(value==='z')action=event.shiftKey?'redo':'undo';else if(value==='y')action='redo';
   if(action){event.preventDefault();void run(()=>act(action!));}
  };
  window.addEventListener('keydown',key);
  const off=window.desktop?.onCommand(value=>{if(value==='open'){void run(()=>act('open'));return;}if(value==='save'){void run(()=>command('save-file'));return;}if(value==='print'){void run(()=>command('print'));return;}void run(()=>command(value));});
  return()=>{window.removeEventListener('keydown',key);off?.();};
 });
 useEffect(()=>{if(!fallbackMenu)return;const close=()=>setFallbackMenu(null),escape=(event:KeyboardEvent)=>{if(event.key==='Escape')close();};window.addEventListener('pointerdown',close);window.addEventListener('keydown',escape);return()=>{window.removeEventListener('pointerdown',close);window.removeEventListener('keydown',escape);};},[fallbackMenu]);

 function startTabDrag(event:PointerEvent<HTMLButtonElement>,id:string){
  if(event.button!==0||!event.isPrimary||dragged.current)return;
  suppressClick.current=null;
  const button=event.currentTarget;
  // The editor is a separate WebView2 child and cannot deliver its drop to this shell.
  button.setPointerCapture(event.pointerId);
  dragged.current={id,pointerId:event.pointerId,x:event.clientX,y:event.clientY,button,moving:false};
 }
 function trackTabDrag(event:PointerEvent<HTMLButtonElement>,group:DocumentGroup,release:boolean){
  const drag=dragged.current;if(!drag||drag.pointerId!==event.pointerId)return;
  if(!drag.moving&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<6){if(release)endDrag();return;}
  drag.moving=true;
  const strip=drag.button.closest<HTMLElement>('.document-pane-tabs');
  const heading=strip?.parentElement;
  if(!strip||!heading){endDrag();return;}
  const tabs=Array.from(strip.querySelectorAll<HTMLElement>('[data-document-tab]'));
  const index=tabInsertionIndex(event.clientX,event.clientY,heading.getBoundingClientRect(),tabs.map(tab=>tab.getBoundingClientRect()));
  if(release){
   endDrag();
   if(index===null){void run(()=>service!.detach(drag.id));return;}
   setLayout(current=>moveLayoutDocument(current,drag.id,group.id,index));
   void activate(drag.id);
   return;
  }
  setDraggedId(drag.id);
  if(index===null){setDropSlot(null);return;}
  const after=index===tabs.length,target=tabs[after?index-1:index]?.dataset.documentTab;
  if(target)setDropSlot(before=>before?.id===target&&before.after===after?before:{id:target,after});
  const box=strip.getBoundingClientRect();
  if(event.clientX<box.left+24)strip.scrollLeft-=10;
  else if(event.clientX>box.right-24)strip.scrollLeft+=10;
 }
 async function closeTab(id:string){
  if(!service)return false;
  const before=layoutRef.current,group=documentGroups(before.root).find(group=>group.documentIds.includes(id)),index=group?.documentIds.indexOf(id)??-1;
  const adjacent=group?.documentIds[index+1]??group?.documentIds[index-1],selected=group?.selectedId===id,active=before.activeId===id;
  await service.close(id);const latest=await refresh();if(latest?.documents.some(item=>item.id===id))return false;
  if(selected&&adjacent&&latest?.documents.some(item=>item.id===adjacent&&item.windowId===latest.windowId)){
   setLayout(current=>{const next=activateLayoutDocument(current,adjacent);return active?next:{...next,activeId:current.activeId};});
   if(active)await service.activate(adjacent);
  }
  return true;
 }
 async function tabAction(action:string,id:string){
  if(!service)return;
  const current=snapshotRef.current,item=current?.documents.find(item=>item.id===id&&item.windowId===current.windowId);if(!item)return;
  if(action==='tab-detach'){await service.detach(id);return;}
  if(action==='tab-attach-main'){await service.attach(id,'main');return;}
  if(action==='tab-close'){await closeTab(id);return;}
  if(action==='tab-close-others'||action==='tab-close-right'){
   const group=documentGroups(layoutRef.current.root).find(group=>group.documentIds.includes(id));
   const ids=action==='tab-close-right'?group?.documentIds.slice(group.documentIds.indexOf(id)+1)??[]:current!.documents.filter(other=>!other.home&&other.windowId===current!.windowId&&other.id!==id).map(other=>other.id);
   for(const other of ids)if(!await closeTab(other))break;
   return;
  }
  if(action==='tab-options'){await activate(id);await command('settings',id);return;}
  if(action==='tab-save')await command('save-file',id);
 }
 async function tabContext(event:MouseEvent,id:string){
  event.preventDefault();event.stopPropagation();if(!service||working)return;
  const current=snapshotRef.current,item=current?.documents.find(item=>item.id===id);if(!item)return;
  const group=documentGroups(layoutRef.current.root).find(group=>group.documentIds.includes(id));
  const items:DesktopDocumentMenuItem[]=[{id:'tab-save',label:item.workspace==='generate'?'保存设计…':saveMenuLabel(describeSaveContext(item.saveContext).label),enabled:(item.workspace!=='generate'||item.saveContext==='generate-file')&&item.ready&&!item.busy&&!item.saving},{id:'tab-options',label:'工作区选项…',enabled:item.ready},
   {id:'tab-detach',label:'移到独立窗口'},...(!mainShell&&current?.windows.some(owner=>owner.id==='main')?[{id:'tab-attach-main',label:'移回主窗口'}]:[]),
   {id:'tab-close-separator',label:'',separator:true},{id:'tab-close',label:'关闭作品'},{id:'tab-close-others',label:'关闭其他作品',enabled:ownDocuments.length>1},{id:'tab-close-right',label:'关闭右侧作品',enabled:!!group&&group.documentIds.indexOf(id)<group.documentIds.length-1}];
  const box=event.currentTarget.getBoundingClientRect();await run(async()=>{const selected=await service.popupMenu(items,{x:event.clientX||box.left+8,y:event.clientY||box.bottom});if(selected)await tabAction(selected,id);});
 }
 async function showTabList(event:MouseEvent<HTMLButtonElement>,group:DocumentGroup){
  if(!service)return;const box=event.currentTarget.getBoundingClientRect();
  await run(async()=>{let page=0;while(true){const ids=group.documentIds.slice(page*96,(page+1)*96);const items:DesktopDocumentMenuItem[]=ids.map(id=>({id:'select:'+id,label:(documents.get(id)?.title||'未命名作品').slice(0,100)+(documents.get(id)?.dirty?' · 未保存':''),checked:id===group.selectedId}));if(group.documentIds.length>96)items.push({id:'page-separator',label:'',separator:true},{id:'page-prev',label:'上一页',enabled:page>0},{id:'page-next',label:'下一页',enabled:(page+1)*96<group.documentIds.length});const selected=await service.popupMenu(items,{x:Math.max(0,box.right-220),y:box.bottom});if(selected==='page-prev'){page--;continue;}if(selected==='page-next'){page++;continue;}if(selected?.startsWith('select:'))await activate(selected.slice(7));break;}});
 }
 async function focusTab(id:string){await activate(id);window.focus();requestAnimationFrame(()=>tabButtons.current.get(id)?.focus({preventScroll:true}));}
 function groupView(group:DocumentGroup){
  const selected=documents.get(group.selectedId??'')??home,isActive=!!group.documentIds.includes(layout.activeId??'');
  return <section className="document-window-pane" data-active={isActive} data-group-id={group.id} aria-label={selected?.title||'作品组'}>
   {group.documentIds.length>0&&<div className="document-pane-heading">
    <div className="document-pane-tabs" role="tablist" aria-label="作品标签" onWheel={event=>{if(Math.abs(event.deltaY)>Math.abs(event.deltaX))event.currentTarget.scrollLeft+=event.deltaY;}}>
     {group.documentIds.map((id,index)=>{const item=documents.get(id);if(!item)return null;return <div className="document-window-tab" key={id} onContextMenu={event=>void tabContext(event,id)} onAuxClick={event=>{if(event.button===1){event.preventDefault();void run(()=>closeTab(id));}}} onPointerDown={event=>{if(event.button===1)event.preventDefault();}} data-selected={group.selectedId===id} data-active={layout.activeId===id} data-document-tab={id} data-dragging={draggedId===id} data-drop={dropSlot?.id===id?(dropSlot.after?'after':'before'):undefined}>
      <button type="button" role="tab" tabIndex={group.selectedId===id?0:-1} aria-selected={group.selectedId===id} ref={element=>{if(element)tabButtons.current.set(id,element);else tabButtons.current.delete(id);}}
       title={[`${item.title||'未命名作品'}${item.dirty?' · 未保存':''}`,describeSaveContext(item.saveContext).label,'拖出标签栏可移到独立窗口，双击打开工作区选项'].filter(Boolean).join(' · ')}
       onPointerDown={event=>startTabDrag(event,id)} onPointerMove={event=>trackTabDrag(event,group,false)} onPointerUp={event=>trackTabDrag(event,group,true)}
       onPointerCancel={event=>{if(dragged.current?.pointerId===event.pointerId)endDrag();}} onLostPointerCapture={event=>{if(dragged.current?.pointerId===event.pointerId)endDrag();}}
       onClick={event=>{if(event.detail&&suppressClick.current===id){suppressClick.current=null;return;}void activate(id);}} onDoubleClick={()=>void run(()=>tabAction('tab-options',id))} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();event.stopPropagation();const next=event.key==='Home'?0:event.key==='End'?group.documentIds.length-1:(index+(event.key==='ArrowRight'?1:-1)+group.documentIds.length)%group.documentIds.length;void focusTab(group.documentIds[next]);}}><ChromeIcon name={item.workspace}/><span className="document-tab-title">{item.title||'未命名作品'}</span><span className="document-tab-mark" data-dirty={item.dirty} data-busy={item.busy||item.saving} aria-label={item.saving?'保存中':item.busy?'正在处理':item.dirty?'未保存':undefined}/></button>
      <button type="button" className="document-tab-close" tabIndex={group.selectedId===id?0:-1} draggable={false} title={'关闭作品：'+item.title} aria-label={'关闭作品：'+item.title} onClick={()=>void run(()=>closeTab(id))}><TabGlyph kind="close"/></button>
     </div>;})}
    </div>
    <div className="document-pane-tools"><button type="button" className="document-pane-add" disabled={!service||working} onClick={()=>void create()} title="新建作品（Ctrl+N）" aria-label="新建作品"><TabGlyph kind="plus"/></button><button type="button" className="document-pane-list" disabled={working} onClick={event=>void showTabList(event,group)} title={`窗口内 ${group.documentIds.length} 个作品`} aria-label="作品列表" aria-haspopup="menu"><TabGlyph kind="more"/></button></div>
   </div>}
   <div className="document-native-view-slot" ref={element=>{if(element)paneElements.current.set(group.id,element);else paneElements.current.delete(group.id);}} data-native-document={selected?.id??''} onPointerDown={()=>{if(group.selectedId)void activate(group.selectedId);}}>{selected&&!selected.ready&&<div className="document-view-wait" role="status">正在打开{selected.title?'“'+selected.title+'”':'作品'}…</div>}</div>
  </section>;
 }
 return <div className="document-window-shell" data-window-id={snapshot?.windowId??''}>
  <ProjectFileDrop onError={setFailure} onOpen={async(file,signal)=>{
    const fileType=await identifyProjectFile(file,signal);signal.throwIfAborted();
    await launchWorkspaceFile(projectFileWorkspace(fileType),{kind:'file',file,fileType});
  }}/>
  <header className="document-window-header" onMouseDown={handleDesktopTitlebarMouseDown}>
   <div className="document-window-brand"><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M3 3h22v22H3ZM3 3l22 22M25 3 3 25M14 3v22"/></svg><span>折纸工坊</span></div>
   <nav className="document-window-menus" aria-label="应用菜单" data-no-window-drag>{(['file','edit','workspace'] as MenuKind[]).map((kind,index)=><button type="button" key={kind} onClick={event=>void openMenu(kind,event)} aria-haspopup="menu" disabled={working||generating&&kind==='edit'}>{['文件','编辑',active?workspaceNames[active.workspace]:'工作区'][index]}{kind==='workspace'&&<ChromeIcon name="down"/>}</button>)}</nav>
   <div className="document-window-drag-space" aria-hidden="true"/>
   <div className="document-window-actions" data-has-document={!!active} data-no-window-drag>
    <button type="button" title="打开作品（Ctrl+O）" aria-label="打开作品" onClick={()=>void run(()=>act('open'))} disabled={!service||working}>打开</button>
    {active&&<>
     <button type="button" className="primary" title={saveHint.detail} aria-keyshortcuts="Control+S" onClick={()=>void run(()=>command('save-file'))} disabled={generatorUnavailable||!active.ready||active.saving||active.busy||working}>{active.saving?'保存中…':generating?'保存设计':'保存工程'}</button>
     <button type="button" title={saveAsTitle(active.saveContext)} aria-keyshortcuts="Control+Shift+S" onClick={()=>void run(()=>command('save-file-as'))} disabled={generatorUnavailable||!active.ready||active.saving||active.busy||working}>另存为</button>
    </>}
    <button type="button" className="document-options-button" aria-label="工作区选项" title="工作区选项" disabled={!(active??home)?.ready||working} onClick={()=>void run(()=>command('settings'))}><ChromeIcon name="settings"/></button>
   </div>
   <WindowControls onError={setFailure}/>
  </header>
  <main className="document-window-stage" ref={stage}>
   {service?groupView(documentGroups(layout.root)[0]):<div className="document-window-empty">请从桌面版打开作品窗口</div>}
  </main>
  <footer className="document-window-status">
   {active?<div className="document-window-current">
    <span className="document-window-current-title" title={active.title}>{active.title||'未命名作品'} · {workspaceNames[active.workspace]}</span>
    {active.dirty&&<span className="document-window-dirty">尚未保存</span>}
    {saveHint.label&&<span className="document-window-save-context" title={saveHint.detail}>{active.saveContext==='practice'?'':'Ctrl+S · '}{saveHint.label}</span>}
    {savedAt&&<button type="button" className="document-window-last-save" title={savedTitle} aria-label={savedTitle}
      disabled={!active.ready||active.busy||working} onClick={()=>void run(()=>command('settings',active.id))}>上次保存 <time dateTime={savedAt.toISOString()}>{saveClock.format(savedAt)}</time></button>}
   </div>:<span>文档区</span>}
   <span className="document-window-status-spacer"/>
   {updateMessage&&<span role="status" title={updateMessage}>{updateMessage}</span>}
   {updateVersion&&<button className="document-window-update" title="打开发行页，查看版本说明并下载" onClick={()=>void run(()=>service!.openReleasePage())}>发现新版 {updateVersion} · 查看更新</button>}
   {(failure||layoutFailure)?<span role="alert" className="document-window-error" title={failure||layoutFailure}>{failure||layoutFailure}</span>:<span>{ownDocuments.length?`本窗口已打开 ${ownDocuments.length} 个工程标签`:'本窗口尚未打开工程'}{working?' · 正在处理':''}</span>}
  </footer>
  {fallbackMenu&&<div className="document-window-fallback-menu" role="menu" aria-label="应用菜单" style={{left:fallbackMenu.x,top:fallbackMenu.y}} onPointerDown={event=>event.stopPropagation()}>{fallbackMenu.items.map(item=>item.separator?<hr key={item.id}/>:<button type="button" key={item.id} disabled={item.enabled===false} role={item.checked!==undefined?'menuitemcheckbox':'menuitem'} aria-checked={item.checked} onClick={()=>void run(()=>act(item.id))}>{item.checked?'✓ ':''}{item.label.replace('\t','　')}</button>)}</div>}
 </div>;
}
