import {coordinateSlots,coordinatesFrom,type CoordinateSlot} from '../../tutorial/author/resultCoordinates';
import {adaptCardViews} from '../../tutorial/cardViews';
import {confirmWorkbench,decide,decisionPending} from '../../ui/decisions';
import {PaletteButton} from './PaletteButton';
import type {PaletteAction} from './graphGesture';
import {presetAvailable,presetInfo} from '../../tutorial/author/presets';
import {RecordingPanel} from './RecordingPanel';
import {chosenTopics,topicOptions} from './guideCatalog';
import {TutorialError} from '../../tutorial/contracts';
import {linearFlow} from '../../tutorial/graphFlow';
import {referenced} from '../../tutorial/author/graphChanges';
import {addSlot,availableSlots,bindSlot} from '../../tutorial/author/slots';
import {acceptsSlot,slotPathDiagnostics} from '../../tutorial/dynamicSlots';
import {RouteFields} from './RouteFields';
import {useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {AuthorHistory,blank,catalog,labels,makeModule,makeStep,sameView,checkBudget,compile,type Picked,type Draft,type View} from '../../tutorial/author/draft';
import {decodeDraft,encodeDraft} from '../../tutorial/author/storage';
import {findTrialBake} from '../../tutorial/library/trialBake';
import {Repository,type Entry,type Release} from '../../tutorial/library/repository';
import {archivedPracticeSources,checkedSources,releaseSources,signature,type Verified} from '../../tutorial/author/sources';
import {sourcePlan,type PracticeSource} from '../../tutorial/library/practice';
import {frameLabel,type WorkFrame} from '../../tutorial/workFrames';
import {bindWorkFrame,workDifference} from '../../tutorial/author/workEditing';
import {bindRows,bindGuideStop,accepts,setDiagramStep} from '../../tutorial/author/commands';
import type {Data,Operation} from '../../tutorial/author/channel';
import TargetLibrary from './TargetLibrary';
import {desktopClient,isAuthor,native,type AuthorClient,type Lease,type SurfaceInfo} from '../../tutorial/author/channel';
import {FlowFields} from './FlowFields';
import {Properties} from './Properties';
import {Conditions,Timing} from './Conditions';
import {viewName} from './viewNames';
import {ComposerLibrary} from './ComposerLibrary';
import {TutorialCenter,saveText} from './TutorialCenter';
import {initialStep} from '../../tutorial/routePolicy';
import type {DebugAction,Detail,RunReply} from '../../tutorial/author/runView';
import {RunInspector,runMarks,origin,type RunDisplay} from './RunInspector';
import {GraphCanvas,type GraphLocation} from './GraphCanvas';
import {project,nodeKey,type ComposerNode} from '../../tutorial/author/graph';
import {canvasLayout} from '../../tutorial/author/canvasCommands';
import {emptyPresentation} from '../../tutorial/author/presentation';
import {insertPreset,presets,type Preset} from '../../tutorial/author/commands';
import './author.css';
import './composer.css';

function EnableLesson({draft,confirm,cancel}:{draft:Draft;confirm:(topics?:string[])=>void;cancel:()=>void}){
  const areas=draft.steps.filter(s=>s.enabled).map(s=>s.workspaceId);
  const options=topicOptions(areas);
  const initial=chosenTopics(areas,draft.metadata?.guideTopics);
  const [selected,setSelected]=useState(initial);
  const changed=initial.length!==selected.length||initial.some(t=>!selected.includes(t));
  return <dialog open aria-label="启用本地教程">
    <h2>保存为可学习教程？</h2>
    <p>将保存草稿，并为“{draft.title}”建立可正式学习的本地版本。已有学习进度继续使用原版本。</p>
    {!!options.length&&<fieldset className="guide-publish-topics">
      <legend>操作主题</legend>
      <div>{options.map(name=><label key={name}>
        <input type="checkbox" checked={selected.includes(name)}
          onChange={e=>setSelected(e.target.checked?[...selected,name]:selected.filter(t=>t!==name))}/>
        {name}
      </label>)}</div>
      <small>可多选，留空时按教程名称、说明和步骤自动归类。</small>
    </fieldset>}
    <button onClick={()=>confirm(changed?chosenTopics(areas,selected):undefined)}>确认启用本地教程</button>
    <button onClick={cancel}>取消启用</button>
  </dialog>;
}

export default function Composer({client=desktopClient}:{client?:AuthorClient}){
  const [history]=useState(()=>new AuthorHistory());
  useSyncExternalStore(history.subscribe,history.snapshot);
  const d=history.current,s=d.steps.find(x=>x.id===history.selection.stepId)??d.steps[0],m=s?.modules.find(x=>x.id===history.selection.moduleId);
  const [lease,setLease]=useState<Lease>(),[notice,tell]=useState('');
  const verified=useRef<Verified>({}),flight=useRef<AbortController|undefined>(undefined);
  const previewScope=useRef<''|'step'|'module'>(''),previewSignature=useRef('');
  const [busy,setBusy]=useState(''),[running,setRunning]=useState(false),[shared,setShared]=useState(true);
  const [display,setDisplay]=useState<RunDisplay>(),runDraft=useRef<Draft|undefined>(undefined);
  const currentRun=useRef<RunDisplay|undefined>(undefined),monitorEpoch=useRef(0);
  const stale=!!display&&runDraft.current?.steps!==d.steps;
  const marks=useMemo(()=>display&&!stale?runMarks(display):undefined,[display,stale]);
  const [locateRequest,setLocateRequest]=useState<GraphLocation>();
  const [confirmEnable,setConfirmEnable]=useState<Draft>();
  function clearDisplay(){monitorEpoch.current++;currentRun.current=undefined;setDisplay(undefined);}
  const [saving,setSaving]=useState(false),pending=useRef(false),failedSave=useRef<Draft|undefined>(undefined),entry=useRef<Entry|undefined>(undefined),binding=useRef('');
  const [center,setCenter]=useState<Repository>();
  const [library,setLibrary]=useState(true);
  const opening=useRef<AbortController|null>(null);
  const [openingItem,setOpeningItem]=useState(false);
  const [recording,showRecording]=useState(false);
  const [debugChoice,setDebugChoice]=useState('');
  const debugInstances=useMemo(()=>{
    if(!s||!d.subflows?.templates.some(t=>t.steps.includes(s.id)))return [];
    try{const source=compile(d).metadata?.graphSourceMap as Record<string,string[]>|undefined;
      return Object.entries(source??{}).filter(([,ids])=>ids.at(-1)===s.id).map(([id,ids])=>({id,label:ids.slice(0,-2).map(k=>'调用 '+((d.subflows?.calls.findIndex(c=>c.id===k)??-1)+1)).join(' / ')}));
    }catch{return [];}
  },[d,s]);
  const [entries,setEntries]=useState<Entry[]>(),file=useRef<HTMLInputElement>(null);
  const [views,setViews]=useState<SurfaceInfo[]>([]),[key,setKey]=useState('');
  const surface=views.find(v=>v.key===key)??views.find(v=>s&&v.view.viewportId===s.viewportId&&v.view.documentRef===s.documentRef)??views.find(v=>v.view.viewportId.endsWith('-window'))??views[0];
  const capabilities=new Set(surface?.capabilities??[]);
  function change(f:(draft:Draft)=>void){try{history.change(f);tell('');}catch(e){tell(String(e));}}
  const select=(id:string)=>history.select({stepId:id,moduleId:''});
  const module=(id:string)=>history.select({moduleId:id});
  const action=(f:()=>Promise<unknown>)=>void f().catch(e=>tell(String(e)));
  const update=async()=>{const next=await client.status();setLease(l=>JSON.stringify(l)===JSON.stringify(next)?l:next);return next;};
  useEffect(()=>{let alive=true;const poll=()=>client.status().then(l=>{if(alive)setLease(old=>JSON.stringify(old)===JSON.stringify(l)?old:l);}).catch(e=>{if(alive)tell(String(e));});void poll();const t=setInterval(poll,800);return ()=>{alive=false;clearInterval(t);};},[client]);
  const viewRequest=useRef<AbortController|undefined>(undefined);
  const [connectedDraft,setConnectedDraft]=useState('');
  const switchingDraft=!!lease?.online&&connectedDraft!==d.id;
  async function refresh(){
    viewRequest.current?.abort();
    const controller=new AbortController();viewRequest.current=controller;
    try{
      const list=await client.request('surfaces',{},d.id,history.revision,controller.signal) as SurfaceInfo[];
      if(!controller.signal.aborted&&history.current.id===d.id)setViews(list);
    }catch(error){if(!controller.signal.aborted)throw error;}
    finally{
      if(viewRequest.current===controller){
        viewRequest.current=undefined;
        if(!controller.signal.aborted&&history.current.id===d.id)setConnectedDraft(d.id);
      }
    }
  }
  // Switch the workbench's draft before the author imports a practice project.
  useEffect(()=>{
    setViews([]);setKey('');setConnectedDraft('');
    if(lease?.online&&!library)action(refresh);
    return ()=>viewRequest.current?.abort();
  },[lease?.owner,lease?.generation,lease?.online,client,d.id,library]);
  useEffect(()=>()=>{opening.current?.abort();flight.current?.abort();},[]);
  useEffect(()=>{flight.current?.abort();clearDisplay();setRunning(false);},[lease?.generation,lease?.owner,lease?.online]);
  async function transact<T>(kind:Operation,payload:Data,write?: (result:T)=>void,focus=false){
    if(flight.current)throw Error('请先结束当前工作台请求');const c=new AbortController(),rev=history.revision,snap=history.current;flight.current=c;setBusy(kind);if(kind==='pick')tell('');
    const original={...history.selection};const unwatch=kind==='pick'?history.subscribe(()=>{if(history.revision!==rev||original.stepId!==history.selection.stepId||original.moduleId!==history.selection.moduleId)c.abort();}):()=>{};
    try{
      if(kind!=='runtime'&&kind!=='stop'){const repo=await Repository.open();payload={...payload,draft:await repo.put(encodeDraft(snap))};}
      c.signal.throwIfAborted();if(history.revision!==rev)throw Error('操作期间草稿已改变');
      if(focus)await client.focus();
      const result=await client.request(kind,payload,snap.id,rev,c.signal) as T;
      c.signal.throwIfAborted();if(history.revision!==rev)throw Error('草稿已改变，已忽略过期结果');write?.(result);return result;
    }finally{unwatch();if(flight.current===c){flight.current=undefined;setBusy('');}}
  }
  const address=()=>({key:surface?.key,surfaceRevision:surface?.revision,stepId:s?.id,moduleId:m?.id});
  async function pickTarget(targetId?:string,library=false,moduleId=m?.id,stop?:{replace?:number},slot?:CoordinateSlot){
    if(!s||!surface||!sameView(s,surface.view))throw Error('请选择本步骤对应的真实工作视口');
    const routes=!targetId&&(!library||slot)&&s.viewportId.endsWith('-window')&&(slot||s.modules.every(x=>!x.targetIds.length))?views.filter(v=>v.view.documentRef===s.documentRef&&v.view.workspaceId===s.workspaceId&&v.capabilities.some(c=>c==='target.point'||c==='target.edge'||c==='target.cp-region'||c==='target.geometry')).map(v=>({key:v.key,revision:v.revision})).slice(0,24):[];
    const guidePoint=!!stop&&stop.replace!==m!.targetIds.length-1&&surface.capabilities.includes('target.region');
    await transact<{rows:Picked[];id:string;scope:View;routeKey?:string;pickedRevision?:string}>('pick',{...address(),moduleId:library&&!slot?undefined:moduleId,targetId,protocol:'semantic-v2',intent:guidePoint?'guide-point':library&&!slot?'library':'bind',routes},result=>{
      history.change(v=>{const dest=v.steps.find(st=>st.id===s.id)!;
        if(!sameView(dest,result.scope)){
          const route=views.find(item=>item.key===result.routeKey&&sameView(item.view,result.scope));
          if(!route||!routes.some(item=>item.key===route.key&&item.revision===result.pickedRevision)||(!slot&&dest.modules.some(x=>x.targetIds.length)))throw Error('未授权的几何视口或步骤已有目标');
          if(!slot)dest.viewportId=route.view.viewportId;
        }
        if(slot){
          const ref=result.rows.find(row=>row.ref.id===result.id)?.ref;
          const coords=ref&&coordinatesFrom(ref,slot);
          if(!coords)throw Error(slot==='line'?'请选择一条线段':slot==='side'?'请选择点、矩形或圆形区域':'请选择一个点');
          Object.assign(dest.modules.find(x=>x.id===moduleId)!.config,coords);
        }else if(stop&&moduleId)bindGuideStop(v,s.id,moduleId,result.rows,result.id,stop.replace);
        else bindRows(v,s.id,library?'':moduleId??'',result.rows,result.id,shared,targetId,library);
      });if(!slot&&result.routeKey)setKey(result.routeKey);
    });tell(slot?'已复制'+coordinateSlots[slot]+'坐标':stop?'鼠标路径已更新':'真实目标已绑定');
  }
  function locateRecord(row:Detail){
    const id=origin(row.id),route=['edge','guard','visit'].includes(row.kind)?d.flow?.transitions.find(edge=>edge.id===id):undefined;
    const slot=d.dynamicSlots?.find(slot=>slot.id===id);
    const stepId=route?.fromStepId??(row.step?origin(row.step):slot?.stepId);
    const step=d.steps.find(st=>st.id===stepId);
    if(!step){tell('当前草稿中没有可定位的来源步骤');return;}
    const internal=!route&&row.kind!=='visit'&&row.kind!=='step';
    const scope=internal?step.id:undefined;
    let node=nodeKey('step',step.id);
    if(internal){
      if(step.modules.some(m=>m.id===id))node=nodeKey('module',step.id,id);
      else if(slot||d.targets.some(t=>t.id===id))node=nodeKey('target',step.id,id);
      else if(row.kind==='condition')node=nodeKey('condition',step.id,...(id?id.split('.').map(Number):[]));
      else node=nodeKey('finish',step.id);
    }
    setMode('graph');enter(scope);select(step.id);
    if(route)showPanel('panel',true);
    setLocateRequest({scope,node,edge:route?.id});
  }
  async function previewTarget(id:string){if(running)await command('stop');clearDisplay();runDraft.current=history.current;previewScope.current='';await transact('preview',{...address(),targetId:id});setRunning(true);}
  async function inspect(){
    const snap=history.current,source=await transact<PracticeSource>('inspect',address());
    const next:Verified={...verified.current};
    for(const st of snap.steps.filter(st=>sameView(st,surface!.view)&&st.enabled&&(!st.viewportId.endsWith('-window')||st.id===s?.id))){
      next[st.id]={signature:await signature(snap,st),source:st.work&&next[st.id]?next[st.id].source:source};
    }
    if(history.current!==snap)throw Error('验证期间草稿已改变');verified.current=next;tell('已验证当前视口和来源工程');
  }
  async function workCapture(view:View){
    const selected=views.find(row=>sameView(view,row.view));
    if(!selected)throw Error('当前工作区未显示此步骤对应的文档和视口，请刷新视口。');
    const {frame,...source}=await transact<PracticeSource&{frame:WorkFrame}>('inspect',{key:selected.key,captureWork:true});
    const current=history.current.steps.find(st=>st.documentRef===view.documentRef&&verified.current[st.id]?.source.workspace===view.workspaceId);
    const base=current&&verified.current[current.id].source;
    return {frame,source:base?{...base,viewports:source.viewports}:source};
  }
  async function storeProofs(ids:string[],source:PracticeSource){
    const snap=history.current;
    const rows=await Promise.all(ids.map(async id=>{
      const step=snap.steps.find(st=>st.id===id)!;
      return {id,signature:await signature(snap,step),source:{...source,viewports:[step.viewportId]}};
    }));
    if(history.current.id!==snap.id)return;
    for(const {id,...proof} of rows)verified.current[id]=proof;
  }
  async function bindCurrent(side:'before'|'after'){
    if(!s)return;
    const {frame,source}=await workCapture(s);
    let changed:string[]=[];
    history.change(v=>{changed=bindWorkFrame(v,s.id,side,frame);});
    await storeProofs(changed,source);
    tell((side==='before'?'已记录操作前状态':'已记录操作后状态')+(changed.length>1?'，并同步相邻步骤。':'。'));
  }
  async function start(kind:'preview'|'debug'|'trial'|'learn',one=false){
    if(!s)throw Error('请先添加步骤');if(running){
      if(currentRun.current)await command('stop');
      else if((await transact<RunReply>('runtime',{})).header)throw Error('请等待当前播放同步后重试');
    }
    clearDisplay();runDraft.current=history.current;
    if(kind==='preview'){if(one&&m?.targetIds.some(id=>id.startsWith('slot/')))throw Error('动态目标尚未产生。请从生产步骤开始调试，完成实际绘图后观察效果。');await transact('preview',{...address(),moduleId:one?m?.id:undefined});previewScope.current=one?'module':'step';previewSignature.current=JSON.stringify([s,d.targets,one?m?.id:'',surface?.key]);setRunning(true);return;}
    previewScope.current='';
    const repo=await Repository.open(),snap=history.current,rev=history.revision;
    const verifiedSources=Object.keys(verified.current).length?await checkedSources(snap,verified.current):undefined;
    const known=await releaseSources(repo,snap,entry.current,verifiedSources);
    if(kind==='learn'&&!known)throw Error('当前草稿没有对应的可学习版本。可试播草稿，或先明确保存为可学习教程。');
    const archived=verifiedSources||known||kind==='learn'?undefined:await archivedPracticeSources(repo,snap);
    const sources=verifiedSources??(known?sourcePlan(compile(snap),known.r):archived??await checkedSources(snap,verified.current));
    const payload:Data={stepId:kind==='trial'?initialStep(compile(snap)).id:kind==='debug'&&debugInstances.length?(debugInstances.find(x=>x.id===debugChoice)??debugInstances[0]).id:s.id};
    if(kind==='debug'||kind==='trial'){payload.sources=await repo.put(JSON.stringify(sources));if(kind==='trial')payload.trial=true;}
    else if(known){payload.entry=known.e.id;payload.release=known.r.id;}
    if(history.revision!==rev)throw Error('准备播放期间草稿发生变化');
    await transact(kind==='trial'?'debug':kind,payload,undefined,true);setRunning(true);
  }
  async function command(control:DebugAction){
    const h=currentRun.current?.header;
    if(!h)throw Error('正在同步当前访问，请稍后再试');
    monitorEpoch.current++;
    const reply=await transact<RunReply>('runtime',{control,run:h.run,stamp:h.stamp});
    if(!reply.header){clearDisplay();setRunning(false);}else if(reply.next===null){const next={header:reply.header,rows:reply.rows};currentRun.current=next;setDisplay(next);}else currentRun.current=undefined;
  }
  useEffect(()=>{if(!running)return;
    const c=new AbortController();let timer:ReturnType<typeof setTimeout>,partial:RunDisplay|undefined,offset:number|null=null;
    async function tick(){
      let delay=document.hidden?1000:250;
      const epoch=monitorEpoch.current;
      try{
        if(flight.current||pending.current)return;
        const known=partial??currentRun.current;
        const request=known?{run:known.header.run,serial:known.header.serial,cursor:offset??known.header.count}:{};
        const reply=await client.request('runtime',request,history.current.id,history.revision,c.signal) as RunReply;
        if(c.signal.aborted||epoch!==monitorEpoch.current)return;
        if(!reply.header){clearDisplay();setRunning(false);return;}
        if(!partial&&currentRun.current?.header.run===reply.header.run&&currentRun.current.header.serial===reply.header.serial&&currentRun.current.rows.length===reply.header.count)return;
        partial={header:reply.header,rows:reply.cursor&&partial?[...partial.rows,...reply.rows]:reply.rows};offset=reply.next;
        currentRun.current=partial;setDisplay(partial);
        if(offset===null)partial=undefined;else delay=0;
      }catch(error){
        if(c.signal.aborted)return;
        partial=undefined;offset=null;
        if(String(error).includes('播放已结束')){clearDisplay();setRunning(false);}
        else if(String(error).includes('详情页已过期')){
          currentRun.current=undefined;delay=0;
        }else {tell(String(error));delay=1000;}
      }finally{if(!c.signal.aborted)timer=setTimeout(()=>void tick(),delay);}
    }
    void tick();return ()=>{c.abort();clearTimeout(timer);};},[running,client]);
  useEffect(()=>{const mode=previewScope.current;if(!running||!mode||!s||!surface)return;
    const sem=JSON.stringify([s,d.targets,mode==='module'?m?.id:'',surface.key]);if(sem===previewSignature.current)return;
    const t=setTimeout(()=>{if(flight.current)return;action(async()=>{try{await transact('preview',{...address(),moduleId:mode==='module'?m?.id:undefined});previewSignature.current=sem;}catch(e){await command('stop');throw e;}});},220);return ()=>clearTimeout(t);
  },[running,s,d.targets,m?.id,surface?.key]);
  async function saveLesson(topics?:string[]){
    if(confirmEnable!==history.current)throw Error('草稿已经修改，请重新确认启用');
    if(topics)history.change(v=>{
      const metadata={...v.metadata};
      if(topics.length)metadata.guideTopics=topics;
      else delete metadata.guideTopics;
      if(Object.keys(metadata).length)v.metadata=metadata;
      else delete v.metadata;
    });
    setConfirmEnable(undefined);const snap=history.current,repo=await Repository.open(),sources=await checkedSources(snap,verified.current);
    if(history.current!==snap||!await save())throw Error('保存期间草稿改变，请重试');
    const saved=entry.current!;
    const baked=await findTrialBake(repo,compile(snap),sources);
    const existing=await releaseSources(repo,snap,saved,sources);
    if(!existing||(baked&&existing.r.baked!==baked))entry.current=await repo.publish(saved,snap,sources[0].hash,sources,baked);
    tell('已保存为可学习教程'+(baked||existing?.r.baked?' · 已附试播成果':' · 未附试播成果'));
  }
  async function save(copy=false){
    if(pending.current)throw Error('请等待草稿保存确认');pending.current=true;setSaving(true);
    const snap=history.current;
    try{const repo=await Repository.open(),toSave=copy?{...snap,id:crypto.randomUUID(),title:snap.title+' 副本'}:snap;
      const metadata=await repo.put(JSON.stringify(Object.fromEntries(Object.entries(verified.current).filter(([id])=>snap.steps.some(s=>s.id===id)))));const saved=await repo.save(toSave,copy?undefined:entry.current,{authorSources:metadata});
      if(history.current.id!==snap.id)throw Error('草稿已经切换，已保存点击时的版本');
      if(copy&&history.current!==snap)throw Error('副本已保存，当前编辑仍保留');
      entry.current=saved;binding.current=saved.title;
      if(copy)history.replace(toSave);else history.saved=snap;
      tell(history.dirty?'已保存先前修订，当前修改待保存':'已确认保存');return !history.dirty;
    }catch(error){failedSave.current=snap;throw error;}finally{pending.current=false;setSaving(false);}
  }
  const [mode,setMode]=useState<'graph'|'list'>('graph'),[inner,setInner]=useState<string>(),[chosen,setChosen]=useState<ComposerNode[]>([]);
  const [checks,setChecks]=useState(false);
  const [desktopPanels,setDesktopPanels]=useState(()=>{
    try{const saved=JSON.parse(localStorage.getItem('tutorial-author-panels-v1')??'null');if(saved&&typeof saved.rail==='boolean'&&typeof saved.panel==='boolean')return saved as {rail:boolean;panel:boolean};}catch{/* Layout preferences are optional. */}
    return {rail:true,panel:true};
  });
  const [search,setSearch]=useState(''),[palette,setPalette]=useState('节点库');
  const [compact,setCompact]=useState(()=>window.innerWidth<850);
  const [drawer,setDrawer]=useState<'rail'|'panel'|null>(null);
  useEffect(()=>{
    const query=window.matchMedia('(max-width: 849px)');
    const sync=()=>{setCompact(query.matches);setDrawer(null);};
    sync();
    query.addEventListener('change',sync);
    return ()=>query.removeEventListener('change',sync);
  },[]);
  const rail=compact?drawer==='rail':desktopPanels.rail;
  const panel=compact?drawer==='panel':desktopPanels.panel;
  function showPanel(side:'rail'|'panel',open:boolean){
    if(compact){setDrawer(open?side:null);return;}
    const next={...desktopPanels,[side]:open};
    setDesktopPanels(next);
    try{localStorage.setItem('tutorial-author-panels-v1',JSON.stringify(next));}catch{/* Private browsing may disable preferences. */}
  }
  const scope=d.steps.some(st=>st.id===inner)?inner:undefined;
  useEffect(()=>{if(scope&&s?.id!==scope){setInner(s?.id);setChosen([]);}},[s?.id,scope]);
  const issues=useMemo(()=>{if(!checks)return [];const rows:Array<{message:string;stepId?:string;moduleId?:string}>=[];
    try{const doc=compile(d);if(doc.schemaVersion===3)rows.push(...slotPathDiagnostics(doc.flow,doc.steps,doc.dynamicSlots??[]));}catch(error){const issue=error instanceof TutorialError?error.issue:undefined;const edge=issue?.path ? d.flow?.transitions.find(t=>issue.path!.includes(t.id)) : undefined;rows.push({message:issue?.message??String(error),stepId:issue?.stepId??edge?.fromStepId,moduleId:issue?.moduleId});}
    for(const st of d.steps.filter(x=>x.enabled)){for(const issue of project(d,st.id).issues)rows.push({...issue,stepId:st.id});}
    return rows;},[checks,d]);
  const proxyIds=useMemo(()=>d.targets.filter(t=>s&&sameView(t,s)).map(t=>t.id),[d.targets,s?.id,s?.viewportId,s?.documentRef]);
  function enter(id?:string){setLocateRequest(undefined);setInner(id);setChosen([]);if(id)select(id);}
  function choose(rows:ComposerNode[]){setChosen(rows);if(rows.length===1){const n=rows[0];history.select({stepId:n.stepId??s?.id??'',moduleId:n.moduleId??''});}}
  function createNode(type:string,at?:{x:number;y:number},index?:number){
    if(type==='step'&&!scope){insertStep(index,at);return;}
    let key='';
    change(v=>{const step=v.steps.find(st=>st.id===scope);if(!step)throw Error('请先进入步骤内部画布');
      let id:string;
      if(type in presets){if(!presetAvailable(type as Preset,step,capabilities))throw Error('当前视口不具备组合所需能力');id=insertPreset(step,type as Preset);}
      else{const def=catalog.registry.get(type);if(def.capabilities.some(c=>!capabilities.has(c)))throw Error('所选视口缺少模块能力');const mod=makeModule(type);if(type==='core.layerOrder'||type==='core.paperScope'||type==='core.diagramResult'||type==='core.stepAnimation')step.practice='isolated';step.modules.push(mod);id=mod.id;}
      history.select({stepId:step.id,moduleId:id});key=nodeKey('module',step.id,id);
    if(at)canvasLayout(v.presentation??=emptyPresentation(),scope).nodes[key]=at;checkBudget(v);});
    if(key&&!at&&mode==='graph'&&history.current!==d)setLocateRequest({scope,node:key});
  }
  const canvas=useRef<PaletteAction|null>(null);
  function tile(type:string,label:string,disabled=false,hint?:string){
    return <PaletteButton key={type} type={type} label={label} disabled={disabled} hint={hint} canvas={canvas} add={createNode}/>;
  }
  const dirty=history.dirty;
  useEffect(()=>{if(isAuthor()||!dirty)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return ()=>window.removeEventListener('beforeunload',warn);},[dirty]);
  useEffect(()=>{if(!entry.current||!dirty||saving||failedSave.current===d)return;const t=setTimeout(()=>action(()=>save()),1100);return ()=>clearTimeout(t);},[d,saving]);
  const canReplace=async()=>{
    const rev=history.revision;
    if(running||flight.current||pending.current)return false;
    if(history.dirty&&!await confirmWorkbench('「'+history.current.title+'」尚未保存的修改将丢失。',{title:'切换教程？',accept:'放弃并切换',danger:true}))return false;
    return !flight.current&&!pending.current&&history.revision===rev;
  };
  function replace(next:Draft,e?:Entry,sources:Verified={}){if(running||flight.current)throw Error('请先结束当前作者操作');setLibrary(false);clearDisplay();verified.current=sources;setLocateRequest(undefined);setChosen([]);setInner(undefined);entry.current=e;binding.current=e?.title??'';adaptCardViews(next);history.replace(next);setEntries(undefined);tell('');}
  async function finishClose(){opening.current?.abort();flight.current?.abort();if(lease?.online&&running)await command('stop');await client.close();}
  async function close(toLibrary=false){
    if(pending.current)throw Error('草稿正在保存');
    if(decisionPending())return;
    if(history.dirty){
      const revision=history.revision;
      const choice=await decide('「'+history.current.title+'」有未保存的修改。',toLibrary?{title:'保存修改后返回教程库？',cancel:'继续编辑',accept:'放弃并返回',save:'保存并返回',danger:true}:{title:'保存草稿后关闭？',cancel:'取消关闭',accept:'放弃并关闭',save:'保存并关闭',danger:true});
      if(choice==='cancel'||pending.current||revision!==history.revision)return;
      if(choice==='save'&&history.dirty&&(!await save()||history.dirty))return;
    }
    if(toLibrary){
      if(recording||flight.current||running)throw Error('请先结束当前作者操作');
      replace(blank());setLibrary(true);setConfirmEnable(undefined);setChecks(false);setMode('graph');
    }else await finishClose();
  }
  const closeRef=useRef(close);closeRef.current=close;
  useEffect(()=>{const handle=()=>action(closeRef.current);window.addEventListener('author-close-request',handle);return ()=>window.removeEventListener('author-close-request',handle);},[]);
  function insertStep(index?:number,at?:{x:number;y:number}){
    action(async()=>{
      if(!surface||!lease?.online||running)throw Error('请先连接工作台，结束试播并选取工作视口。');
      const view=surface.view,{frame,source}=await workCapture(view);
      const row=makeStep(view),key=nodeKey('step',row.id);
      let ids:string[]=[];
      history.change(v=>{
        v.steps.splice(index??v.steps.length,0,row);
        if(v.flow&&!v.flow.entryStepId)v.flow.entryStepId=row.id;
        if(at)canvasLayout(v.presentation??=emptyPresentation(),undefined).nodes[key]=at;
        ids=bindWorkFrame(v,row.id,'before',frame);checkBudget(v);
      });
      select(row.id);setChosen([]);
      if(!at&&mode==='graph')setLocateRequest({node:key,scope:undefined});
      await storeProofs(ids,source);tell('已绑定当前工程和操作前状态。');
    });
  }
  const det=s?.modules.filter(x=>x.enabled&&catalog.registry.get(x.type).role==='detector')??[];
  // Reading a release or its source metadata precedes the workbench request.
  // Protect this interval too, including dismissal of the management dialog.
  function openItem(read:(signal:AbortSignal)=>Promise<void>){
    if(opening.current||flight.current||pending.current||running)return;
    const request=new AbortController();
    opening.current=request;setOpeningItem(true);
    action(async()=>{
      try{await read(request.signal);}
      catch(error){if(!request.signal.aborted)throw error;}
      finally{if(opening.current===request){opening.current=null;setOpeningItem(false);}}
    });
  }
  function learnFromLibrary(row:Entry,r:Release,resume:boolean){
    openItem(async signal=>{
      const revision=history.revision;
      if(!await canReplace()||signal.aborted)return;
      const repo=await Repository.open(),snap=decodeDraft(await repo.raw(r.draft));
      if(signal.aborted||history.revision!==revision)return;
      // A release needs its own runtime identity, not an editable document.
      // Keep the catalogue mounted so cancelling or finishing returns there.
      if(library){history.replace(snap);clearDisplay();tell('');}
      else replace(snap);
      runDraft.current=snap;setCenter(undefined);
      await transact('learn',{entry:row.id,release:r.id,resume},undefined,true);
      setRunning(true);
    });
  }
  const management=center&&<TutorialCenter repo={center} openLegacy={()=>client.request('legacy',{},d.id,history.revision,new AbortController().signal)} close={()=>{opening.current?.abort();setCenter(undefined);}}
    edit={(row,draft)=>openItem(async signal=>{
      const revision=history.revision;
      if(!await canReplace()||signal.aborted)return;
      const sources=row.authorSources?JSON.parse(await center.raw(row.authorSources)):{};
      if(signal.aborted||history.revision!==revision)return;
      replace(draft,row,sources);setCenter(undefined);
    })}
    learn={learnFromLibrary}/>;
  if(library)return <ComposerLibrary online={!!lease?.online} notice={running?'正在工作台学习':notice} busy={openingItem||!!busy||saving||running}
    onNew={()=>replace(blank())} onOpen={replace} onLearn={learnFromLibrary}
    onManage={()=>openItem(async signal=>{const repo=await Repository.open();if(!signal.aborted)setCenter(repo);})} onClose={()=>action(close)}
    connectionActions={running?<button disabled={!!busy||!display} onClick={()=>action(()=>command('stop'))}>结束学习</button>:lease?.offer&&<button onClick={()=>action(async()=>{await client.accept(lease.offer!);await update();})}>连接此工作台</button>}>
    {management}
  </ComposerLibrary>;
  return <main className="composer" onKeyDown={e=>{if(e.nativeEvent.isComposing||(e.target as Element).closest("input,textarea,select,[contenteditable=true]")||!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();if(k==="z"||k==="y"){e.preventDefault();if(k==="y"||e.shiftKey)history.redo();else history.undo();}}} data-tutorial-author-input="" aria-label="教学编排器" onFocusCapture={e=>{if(e.target.matches('input:not([type=checkbox]),textarea'))history.group='field';}} onBlurCapture={()=>history.endGroup()}>
    <header><button disabled={running||recording||saving||!!busy} onClick={()=>action(()=>close(true))} aria-label="返回教程库">‹ 教程库</button><strong>教学编排器</strong><div role="group" aria-label="创建"><button disabled={recording||!lease?.online||running||!!busy||saving} onClick={()=>showRecording(true)}>录制操作</button></div><input aria-label="教程名称" aria-busy={switchingDraft} readOnly={switchingDraft} value={d.title} onChange={e=>change(v=>{v.title=e.target.value;})}/><span role="status">{switchingDraft?'正在切换草稿…':saving?'保存中':dirty?'未保存':binding.current?'已确认保存':'草稿'}</span>
    {!d.flow&&<button disabled={running||!!busy} onClick={()=>change(v=>{v.flow=linearFlow(v.steps.filter(s=>s.enabled));})}>转换为图流程</button>}{d.flow&&<span>图流程 V3</span>}<div role="group" aria-label="文件"><button disabled={switchingDraft||running||!!busy||saving} onClick={async()=>{if(await canReplace())replace(blank());}}>新建</button><button onClick={()=>action(async()=>setEntries(await (await Repository.open()).list()))}>打开</button><button disabled={saving} onClick={()=>action(()=>save())}>保存</button><button disabled={saving||running||!!busy||!d.steps.length} onClick={()=>setConfirmEnable(d)}>保存为可学习教程</button>
    </div><details className="composer-file-menu" onClick={e=>{if((e.target as Element).closest('button'))e.currentTarget.open=false;}} onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.open=false;}}><summary>更多文件操作</summary><div><button disabled={saving} onClick={()=>action(()=>save(true))}>另存副本</button>
    <button onClick={()=>action(async()=>tell(await saveText(JSON.stringify(compile(d),null,2),d.title+(d.flow?'.tutorial-v3.json':'.tutorial-v2.json'))))}>导出执行定义</button><button onClick={()=>file.current?.click()}>导入草稿</button><input type="file" ref={file} aria-label="导入教程文件" accept=".json" hidden onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)action(async()=>{if(!await canReplace())return;if(f.size>8*1024*1024)throw Error('文件超过限制');replace(decodeDraft(await f.text()));});}}/>
    <button onClick={()=>action(async()=>{const raw=encodeDraft(d),name=d.title.replace(/[<>:"/\\|?*]/g,'_')+'.tutorial-draft.json';if(isAuthor()||window.desktop?.documents)await native('export',{name,text:raw});else{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([raw]));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}})}>导出草稿</button></div></details><button onClick={()=>action(async()=>setCenter(await Repository.open()))}>本地教程管理</button>
    <div role="group" aria-label="编辑"><button disabled={!history.undoable} onClick={()=>history.undo()}>撤销</button><button disabled={!history.redoable} onClick={()=>history.redo()}>重做</button></div><button onClick={()=>action(close)}>关闭编排器</button></header>
    <div className="composer-path"><button aria-pressed={rail} onClick={()=>showPanel('rail',!rail)}>节点库</button><button aria-pressed={mode==='graph'} onClick={()=>{setDrawer(null);setMode('graph');}}>节点视图</button><button aria-pressed={mode==='list'} onClick={()=>{setDrawer(null);setMode('list');}}>列表视图</button><button onClick={()=>enter()}>主流程</button>{scope&&<span>／ {s?.name}</span>}<button aria-pressed={panel} onClick={()=>showPanel('panel',!panel)}>属性面板</button><button aria-pressed={checks} onClick={()=>setChecks(!checks)}>教程检查</button></div>
    <div className="composer-work" data-rail={rail} data-panel={panel} style={{gridTemplateColumns:(rail?'minmax(145px,17%)':'0px')+' minmax(200px,1fr) '+(panel?'minmax(195px,25%)':'0px')}}><nav hidden={!rail}>
    {['节点库','目标库'].map(x=><button key={x} aria-pressed={palette===x} onClick={()=>setPalette(x)}>{x}</button>)}
    {palette==='节点库'?<><input type="search" aria-label="搜索节点" placeholder="搜索节点" value={search} onChange={e=>setSearch(e.target.value)}/>
    {!scope?tile('step','＋ 步骤',!surface):<>{(Object.keys(presets) as Preset[]).map(k=>{const available=!!s&&presetAvailable(k,s,capabilities),def=presetInfo(k);return tile(k,k,!available,(available?'可添加':'当前视口不可用')+' · '+def.targets+' · '+def.purpose);})}{(['visual','guide','detector','feedback','action'] as const).map((role,i)=><details key={role} open><summary>{['视觉','引导','检测','反馈','操作'][i]}</summary>{[...catalog.definitions,...catalog.software].filter(def=>def.role===role&&(labels[def.type]+def.type).toLowerCase().includes(search.toLowerCase())).map(def=>tile(def.type,labels[def.type],def.capabilities.some(c=>!capabilities.has(c))))}</details>)}</>}</>:<TargetLibrary picking={!!busy||running} add={()=>action(()=>pickTarget(undefined,true))} d={d} change={change} connected={surface?.view} rebind={id=>action(()=>pickTarget(id))} preview={id=>action(()=>previewTarget(id))}/>}
    <h2>步骤列表</h2>{d.steps.map((x,i)=><button key={x.id} aria-pressed={x===s} onClick={()=>{setDrawer(null);select(x.id);if(mode==='graph'&&!scope)setLocateRequest({node:nodeKey('step',x.id)});}}>{i+1} · {x.name}{marks?.step(x.id)&&<small aria-hidden="true"> · {marks.step(x.id)}</small>}</button>)}
    <button disabled={!surface||!!busy||running} onClick={()=>insertStep()}>添加步骤</button></nav>
    <section className={mode==='graph'?'graph-host':''}>{mode==='graph'?<GraphCanvas key={d.id} palette={canvas} locate={locateRequest} display={stale?undefined:display} pick={id=>action(()=>pickTarget(undefined,false,id))} history={history} scope={scope} targets={proxyIds} caps={capabilities} tell={tell} choose={choose} enter={enter} add={createNode}/>:<><h2>步骤与模块</h2>{s&&<FlowFields insert={insertStep} d={d} s={s} m={m} change={change} select={select} module={module} capabilities={capabilities}/>}</>}</section>
    <aside hidden={!panel}>{s&&d.flow&&<RouteFields d={d} s={s} change={change}/>}<h2>{chosen.length>1?'已选 '+chosen.length+' 个节点':m?.label??'属性'}</h2>
    {s&&verified.current[s.id]?.builtinSource&&<p className="composer-practice-view">本步练习 · {viewName(s.workspaceId,s.viewportId)}
      <small>试播从随课工程开始。下方视口用于从当前工作台拾取目标。</small></p>}
    <label>工作视口<select aria-label="工作视口" value={surface?.key??''} onChange={e=>setKey(e.target.value)}>{views.map(v=><option key={v.key} value={v.key}>{viewName(v.view.workspaceId,v.view.viewportId)}</option>)}</select></label><button disabled={!lease?.online} onClick={()=>action(refresh)}>刷新视口</button>
    {s&&chosen.length<=1&&!m&&<fieldset className="step-work" aria-label="步骤工作状态">
      <legend>工作状态</legend>
      <div>操作前　{s.work?frameLabel(s.work.before):s.resetPractice?'恢复随课初始工程':verified.current[s.id]?.builtinSource?(s===d.steps[0]?'随课初始工程':'沿用上个环节的实际结果'):'尚未绑定'}</div>
      <div>操作后　{s.work?.after?frameLabel(s.work.after):verified.current[s.id]?.builtinSource?'保留本次练习结果':'待记录'}</div>
      {s.work&&<small>{workDifference(s.work.before,s.work.after)}</small>}
      <div><button disabled={!lease?.online||running||!!busy} onClick={()=>action(()=>bindCurrent('before'))}>记录操作前</button>
      <button disabled={!s.work||!lease?.online||running||!!busy} onClick={()=>action(()=>bindCurrent('after'))}>记录操作后</button></div>
    </fieldset>}
    {chosen.length<=1&&mode==='graph'&&s&&<><button onClick={()=>enter(s.id)}>进入步骤内部</button>{(!scope||!m)&&!chosen[0]?.targetId&&!chosen[0]?.occurrence?<FlowFields insert={insertStep} d={d} s={s} m={m} change={change} select={select} module={module} capabilities={capabilities}/>:<details><summary>步骤及并行模块</summary><FlowFields insert={insertStep} d={d} s={s} m={m} change={change} select={select} module={module} capabilities={capabilities}/></details>}</>}
    {s&&<><label>本步导航<select value={s.navigation??'automatic'} onChange={e=>change(v=>{v.steps.find(st=>st.id===s.id)!.navigation=e.target.value as 'automatic'|'learner';})}><option value="automatic">自动进入工作视口</option><option value="learner">等待用户到达</option></select></label>{s.workspaceId==='diagram'&&s.viewportId.startsWith('card-')&&<label>播放位置<select value={s.desktopSurface??'local'} onChange={e=>change(v=>{const st=v.steps.find(st=>st.id===s.id)!;if(e.target.value==='local')delete st.desktopSurface;else st.desktopSurface='independent-cp';})}><option value="local">当前工作区</option><option value="independent-cp">独立 CP 窗口</option></select></label>}</>}
    {chosen.length===1&&chosen[0].targetId&&<fieldset><legend>目标属性</legend><label>目标名称<input value={d.names[chosen[0].targetId]} onChange={e=>change(v=>{v.names[chosen[0].targetId!]=e.target.value;})}/></label><small>{chosen[0].targetKind} · {s?.viewportId}</small><button onClick={()=>action(()=>pickTarget(chosen[0].targetId))}>重绑目标</button><button onClick={()=>action(()=>previewTarget(chosen[0].targetId!))}>定位目标</button></fieldset>}
    {chosen.length===1&&chosen[0].occurrence&&s&&<fieldset><legend>条件位置 {chosen[0].occurrence.join('.')||'根'}</legend><Conditions graph={!!d.flow} step={s} change={f=>change(v=>f(v.steps.find(st=>st.id===s.id)!))}/></fieldset>}
    {chosen.length<=1&&m&&s&&<><label>模块名称<input value={m.label} onChange={e=>change(v=>{v.steps.find(st=>st.id===s.id)!.modules.find(x=>x.id===m.id)!.label=e.target.value;})}/></label><label><input type="checkbox" disabled={m.enabled&&referenced(d,m.id)} checked={m.enabled} onChange={e=>change(v=>{v.steps.find(st=>st.id===s.id)!.modules.find(x=>x.id===m.id)!.enabled=e.target.checked;})}/>启用模块</label>{m.type==='core.layerOrder'&&m.config.action==='inspectLayers'&&<small>在主图圈出一个区域，按实际遮挡顺序填写面号。按「满足条件后确认」编排，可留出时间观察右上角。</small>}{m.type==='core.paperScope'&&m.config.action==='selectSet'&&<small>请在操作后 CP 绑定所有需要参与绘线的材料面。学员可以连续拖选或逐面点击，多选、漏选都不会通过。</small>}{m.type==='core.paperScope'&&m.config.action!=='selectSet'?<small>先在整窗引导学员打开操作后 CP 的「选择纸面」，再让学员在主图悬停，最后到操作后 CP 点选表层。三次操作分别编排到三个环节。</small>:m.type==='core.stepAnimation'?<small>从第 1 步开始计数。观看指定步骤动画并关闭后通过。</small>:m.type==='core.diagramResult'?<fieldset>
      <legend>从工作区复制坐标</legend>
      <small>步号填发生操作的那一步。画线检测请用主图视口。固定侧可在操作后 CP 中圈选，取矩形或圆形中心。主图是投影坐标，纸已折过时请以 CP 材料坐标为准。复制后可微调，目标改变时需重选。</small>
      {(Object.keys(coordinateSlots) as CoordinateSlot[]).map(slot=>{
        const options=d.targets.filter(t=>t.documentRef===s.documentRef&&coordinatesFrom(t,slot));
        return <div key={slot} className="author-actions">
          <button disabled={!surface||!lease?.online||!!busy||running} onClick={()=>action(()=>pickTarget(undefined,true,m.id,undefined,slot))}>选取{coordinateSlots[slot]}</button>
          {!!options.length&&<select aria-label={'从已有目标复制'+coordinateSlots[slot]} value="" onChange={e=>{
            const t=options.find(t=>t.id===e.target.value);
            if(t)change(v=>{Object.assign(v.steps.find(st=>st.id===s.id)!.modules.find(x=>x.id===m.id)!.config,coordinatesFrom(t,slot));});
          }}><option value="">从已有目标复制</option>{options.map(t=><option key={t.id} value={t.id}>{d.names[t.id]}</option>)}</select>}
        </div>;
      })}
    </fieldset>:<fieldset><legend>目标绑定</legend><button disabled={!surface||!lease?.online||!!busy} onClick={()=>action(()=>pickTarget())}>在工作区选取目标</button>
      {m.group&&<label><input type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/>同时绑定组合中的模块</label>}
      {d.flow&&m.type==='core.newCrease'&&s.viewportId==='edit-canvas'&&<button onClick={()=>change(v=>{addSlot(v,s.id,m.id);})}>创建本次新折痕结果槽</button>}
      {d.flow&&acceptsSlot(m.type)&&<label>引用动态目标<select value="" onChange={ev=>change(v=>{bindSlot(v,s.id,m.id,ev.target.value);})}><option value="">选择结果槽</option>{availableSlots(d,s.id).filter(t=>sameView(t,s)&&t.stepId!==s.id&&!m.targetIds.includes(t.id)).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      <label>引用已有目标<select value="" onChange={e=>{const t=d.targets.find(t=>t.id===e.target.value);if(t)change(v=>bindRows(v,s.id,m.id,[{ref:t,name:d.names[t.id]}],t.id,shared));}}><option value="">选择目标</option>{d.targets.filter(t=>sameView(s,t)&&accepts(m,t)&&!m.targetIds.includes(t.id)).map(t=><option key={t.id} value={t.id}>{d.names[t.id]} · {t.kind}</option>)}</select></label>
      {m.type==='core.mouseGuide'&&m.targetIds.length>0&&<div className="author-guide-path">
        <small>{m.targetIds.length===1?(m.config.gesture==='drag'?'请选取拖动起点，已绑定的目标将作为终点。':'单个目标在原地提示。需要移动时可另选起点。'):'按下列顺序移动，最后停在终点。'}</small>
        <button disabled={!surface||!lease?.online||!!busy} onClick={()=>action(()=>pickTarget(undefined,false,m.id,{}))}>{m.targetIds.length===1?'选取起点':'添加途经点'}</button>
      </div>}
      {m.targetIds.map((id,i)=><div key={id} className={m.type==='core.mouseGuide'?'author-guide-stop':undefined}>
        {d.targets.filter(t=>t.id===id&&t.kind==='ui'&&t.locator.locatorVersion===2).map(t=>
          <details key={id} className="bound-control"><summary>控件 ID</summary><code>{String(t.locator.anchor)}{t.locator.itemKey?' / '+String(t.locator.itemKey):''}</code>
          <small>窗口变化时自动引导展开或滚动。</small></details>)}
        {m.type==='core.mouseGuide'&&<b>{i===m.targetIds.length-1?'终点':i===0?'起点':'途经 '+i}</b>}
        {d.names[id]??d.dynamicSlots?.find(t=>t.id===id)?.name??id}
        {d.targets.filter(t=>t.id===id&&t.workspaceId==='diagram'&&t.viewportId==='diagram-main'&&t.phase==='main'&&
          (t.kind==='point'||t.kind==='region'&&['rectangle','circle','polygon'].includes(String(t.locator.shape)))).map(t=>
          <details key={id+'-'+t.diagramStep}><summary>{t.diagramStep?'隔离练习 · 折序第 '+t.diagramStep+' 步':'绑定到学员生成的折序步骤'}</summary>
            <small>仅在隔离练习的指定步匹配。按拾取时的主图模型坐标定位，替换原步骤身份，所有共享引用同步更新。</small>
            <form className="author-actions" onSubmit={e=>{e.preventDefault();const n=Number(new FormData(e.currentTarget).get('step'));change(v=>setDiagramStep(v,s.id,id,n));}}>
              <label>折序步号<input name="step" type="number" min="1" step="1" required defaultValue={t.diagramStep}/></label>
              <button type="submit" disabled={!!busy||running||t.kind==='point'&&!coordinatesFrom(t,'side')}>应用步号</button>
              <button type="button" disabled={!surface||!lease?.online||!!busy||running} onClick={()=>action(()=>pickTarget(id))}>重新拾取</button>
            </form>
            {t.kind==='point'&&!coordinatesFrom(t,'side')&&<small>缺少模型坐标，请先重新拾取。</small>}
          </details>)}

        {m.type==='core.mouseGuide'&&<button disabled={!surface||!lease?.online||!!busy} onClick={()=>action(()=>pickTarget(undefined,false,m.id,{replace:i}))}>重选</button>}
        {(i>0||m.type!=='core.mouseGuide')&&<button disabled={!i} onClick={()=>change(v=>{const a=v.steps.find(st=>st.id===s.id)!.modules.find(x=>x.id===m.id)!.targetIds;[a[i-1],a[i]]=[a[i],a[i-1]];})}>前移</button>}
        <button onClick={()=>change(v=>{v.steps.find(st=>st.id===s.id)!.modules.find(x=>x.id===m.id)!.targetIds=m.targetIds.filter(k=>k!==id);})}>{m.type==='core.mouseGuide'?'移除':'解除引用'}</button>
      </div>)}
      </fieldset>}{catalog.registry.get(m.type).role==='detector'&&<button onClick={()=>change(v=>{v.steps.find(st=>st.id===s.id)!.completion={mode:'condition',condition:{op:'leaf',moduleId:m.id}};})}>设为本步完成条件</button>}<Properties key={m.id} m={m} detectors={det} set={(k,value)=>change(v=>{
        const item=v.steps.find(x=>x.id===s.id)!.modules.find(x=>x.id===m.id)!;
        item.config[k]=value;
        if(item.type==='core.diagramResult'&&k==='checkLine'&&!value&&item.config.foldedFaces)item.config.foldedFaces='';
        if(item.type==='core.diagramResult'&&item.config.requireTopLayer&&
           (!item.config.checkLine||item.config.layerCount!==1))item.config.requireTopLayer=false;
      })}/><Timing m={m} detectors={det} change={f=>change(v=>f(v.steps.find(x=>x.id===s.id)!.modules.find(x=>x.id===m.id)!))}/></>}</aside></div>
    <div className="composer-playbar">
    <button className="composer-trial" aria-describedby="composer-play-help" disabled={!lease?.online||!s||!!busy} onClick={()=>action(()=>start('trial'))}>试播草稿</button>
    <button disabled={!surface||!!busy} onClick={()=>action(inspect)}>验证并记录当前视口</button><button disabled={!surface||!m||!!busy} onClick={()=>action(()=>start('preview',true))}>预览本模块</button><button disabled={!surface||!s||!!busy} onClick={()=>action(()=>start('preview'))}>预览本步</button>{debugInstances.length>0&&<label>调试调用实例<select value={debugInstances.find(x=>x.id===debugChoice)?.id??debugInstances[0].id} onChange={e=>setDebugChoice(e.target.value)}>{debugInstances.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}<button disabled={!lease?.online||!s||!!busy} onClick={()=>action(()=>start('debug'))}>从本步调试</button>
    <button disabled={!lease?.online||!s||!!busy} aria-describedby="composer-play-help" onClick={()=>action(()=>start('learn'))}>正式学习</button>
    <small id="composer-play-help">预览只看效果。试播从头开始，调试从本步开始。只有正式学习会记录进度。练习使用独立副本，不改原工程。</small>
    {busy&&<button onClick={()=>flight.current?.abort()}>取消请求</button>}{display&&<RunInspector display={display} busy={!!busy} stale={stale} control={a=>action(()=>command(a))} locate={locateRecord}/>}</div>
    {confirmEnable&&<EnableLesson draft={confirmEnable} confirm={topics=>action(()=>saveLesson(topics))} cancel={()=>setConfirmEnable(undefined)}/>}
    <footer><span>{isAuthor()?'Windows 独立窗口':window.desktop?.documents?'桌面紧凑作者窗口':'同页作者窗口'}</span><span>{lease?.online?'已连接 · '+(surface?viewName(surface.view.workspaceId,surface.view.viewportId):'等待视口'):'工作台已断开'}</span>{lease?.online&&<button onClick={()=>action(async()=>{await client.disconnect();await update();})}>断开连接</button>}{lease?.offer&&<button onClick={()=>action(async()=>{await client.accept(lease.offer!);await update();})}>连接此工作台</button>}<output>{notice}</output></footer>
    {recording&&<RecordingPanel client={client} history={history} proofs={verified} done={()=>{setInner(undefined);setMode('list');tell('已生成可编辑草稿，可撤销本次生成。检查步骤后点“试播草稿”。');}} close={()=>showRecording(false)}/>}
    {checks&&<dialog open><h2>教程检查</h2>{issues.length&&<h3>需要修正</h3>||null}{issues.length?issues.map((issue,i)=><div key={i}>{issue.message}{issue.stepId&&<button onClick={()=>{setMode('graph');enter(issue.stepId);module(issue.moduleId??'');setLocateRequest({scope:issue.stepId,node:issue.moduleId?nodeKey('module',issue.stepId!,issue.moduleId):nodeKey('finish',issue.stepId!)});setChecks(false);}}>定位</button>}</div>):<p>执行定义与步骤引用通过检查。工程中的目标可通过“验证并记录当前视口”确认。</p>}{d.steps.some(st=>st.enabled&&!verified.current[st.id])&&<><h3>待验证来源</h3>{d.steps.filter(st=>st.enabled&&!verified.current[st.id]).map(st=><button key={st.id} onClick={()=>{enter(st.id);setChecks(false);}}>{st.name}</button>)}</>}<button onClick={()=>setChecks(false)}>关闭检查</button></dialog>}
    {management}
    {entries&&<dialog open><h2>打开草稿</h2>{entries.map(e=><button key={e.id} onClick={()=>{action(async()=>{if(!await canReplace())return;const repo=await Repository.open();replace(await repo.draft(e),e,e.authorSources?JSON.parse(await repo.raw(e.authorSources)):{});});}}>{e.title}</button>)}<button onClick={()=>setEntries(undefined)}>取消</button></dialog>}
  </main>;
}
