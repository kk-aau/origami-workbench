import {adaptPlaybackCards} from '../../tutorial/cardViews';
import {coverWorkbench} from './PracticeContext';
import {adaptLegacyControlViews} from '../../tutorial/library/controlViews';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import type {DiagramWorkspaceHandle} from '../DiagramWorkspace';
import {useTutorialOwner} from './useTutorialOwner';
import {PracticeContext} from './PracticeContext';
import {EditPractice} from './EditPractice';
import {validateDoc,type Doc} from '../../core/types';
import {exportDiagramProject,type DiagramProject} from '../../app/diagramProject';
import type {TutorialDocument} from '../../tutorial/contracts';
import {catalog} from '../../tutorial/author/draft';
import {LocalPlayback} from '../../tutorial/localPlayback';
import {resolveTargetTree} from '../../tutorial/targets/adapter';
import {type Entry,type Release,Repository,sha} from '../../tutorial/library/repository';
import {manifest,validateSnapshot,limitedJSON,snapshotLimit} from '../../tutorial/library/portable';
import {beginLearning,parseProgress,progressKey,practiceId} from '../../tutorial/library/learning';
import TutorialPlayback,{type PlaybackLaunch} from '../TutorialPlayback';
import {chooseSurface,readySurfaces,surfaceVersion} from './surfaces';
const Workspace=lazy(()=>import('../DiagramWorkspace'));
type Props={repo:Repository;e:Entry;r:Release;resume:boolean;workspace:string;captureEdit:()=>Doc;close:()=>void};
export function FormalLesson({repo,e,r,resume,workspace,captureEdit,close}:Props){
 const [loaded,setLoaded]=useState<{doc:TutorialDocument;initial?:DiagramProject;edit?:Doc;expected:string;head:string|null}>(),[launch,setLaunch]=useState<PlaybackLaunch>(),[error,say]=useState(''),[working,busy]=useState(false);
 const diagramEditor=useRef<DiagramWorkspaceHandle>(null);
 const editDoc=useRef<Doc>(undefined),project=useRef<DiagramProject>(undefined),lock=useRef(false),practice=practiceId(e,r);
 const owner=useTutorialOwner();
 const scope='tutorial-practice-'+e.id+'-'+r.id;
 useEffect(()=>{let live=true;
   (async()=>{if(!r.snapshot)throw Error('此版本缺少工程快照，请打开原工程检查目标并保存新版本');
     const doc=await repo.definition(r),dependency=manifest(doc,r.snapshot),key=await progressKey(e,r,practice),raw=await repo.head(key);
     const prior=resume&&raw?parseProgress(raw,e,r,practice,doc):undefined;
     if(resume&&!prior?.step)throw Error('没有可继续的步骤');
     adaptPlaybackCards(doc);
     const expected=prior?.project??r.snapshot;
     if(prior&&!prior.project)throw Error('缺少对应练习检查点');
     const native=await repo.raw(expected);
     let initial:DiagramProject|undefined,edit:Doc|undefined;const modifies=doc.steps.some(s=>s.modules.some(m=>['core.diagramLineStart','core.diagramLine','core.diagramResult','core.newCrease','core.solvedCP','core.toolState'].includes(m.type)));
     if(resume&&modifies)throw Error('此操作练习需从案例初始状态重新开始，请返回目录选择重新学习');
     if(dependency.workspace==='diagram'||dependency.workspace==='edit'&&(workspace!==dependency.workspace||modifies||doc.steps.some(s=>s.practice==='isolated'))){
       if(dependency.workspace==='diagram'){initial=validateSnapshot(native);}else {const value=limitedJSON(native,snapshotLimit,'edit');validateDoc(value);edit=value;for(const t of doc.targets)if(t.kind==='ui'&&['edit.tool.line','edit.view.focus-canvas'].includes(String(t.locator.anchor)))t.locator.windowId=window.desktop?.documentId??'main';}
       for(const row of [...doc.steps,...doc.targets,...doc.workspaceDependencies]){if(row.documentRef===dependency.document)row.documentRef=scope;else if(row.documentRef)throw Error('教程含其他工程依赖');}
       adaptLegacyControlViews(doc,[{id:scope,viewports:[dependency.viewport]}]);
     }else if(dependency.workspace!=='edit'||await sha(JSON.stringify(captureEdit()))!==expected)throw Error('当前折痕工程与保存的版本不一致，请打开原文档或在作者目标库重绑');
     if(live){project.current=initial;editDoc.current=edit;setLoaded({doc,initial,edit,expected,head:raw});}
   })().catch(err=>{if(live)say(String(err));});return ()=>{live=false;};
 },[repo,e.id,r.id,resume]);
 surfaceVersion();
 const step=loaded?.doc.steps[0],surface=step&&readySurfaces(step.workspaceId).find(v=>v.view.documentRef===step.documentRef&&v.view.viewportId===step.viewportId);
 useEffect(()=>{chooseSurface(surface?.key??'');return ()=>chooseSurface('');},[surface?.key]);
 async function start(){if(lock.current||!loaded||!surface)return;lock.current=true;busy(true);say('');
   try{const port=surface.get();if(!port)throw Error('等待工作视口');
     const refs=new Map(loaded.doc.targets.map(t=>[t.id,t])),local=new LocalPlayback(()=>port,refs);
     for(const capability of r.capabilities??[])if(!local.capabilities.has(capability))throw Error('当前视口缺少本教程所需能力 '+capability);
     for(const t of refs.values()){
       const hit=resolveTargetTree(port.adapter,t,refs);
       if(hit.status==='not-ready'&&port.adapter.semanticAccess?.(t))continue;
       if(hit.status!=='resolved')throw Error(t.kind+' · '+hit.reason+'。请返回目标库重绑');
     }
     for(const s of loaded.doc.steps)for(const m of s.modules){const def=catalog.registry.get(m.type);if(!def.capabilities.every(c=>local.capabilities.has(c)))throw Error(s.name+' · 工作区缺少所需能力');}
     const capture=async()=>{if(loaded.edit){if(!editDoc.current)throw Error('练习文档尚未就绪');validateDoc(editDoc.current);return repo.put(JSON.stringify(editDoc.current));}if(loaded.initial){if(!project.current)throw Error('独立练习未就绪');const raw=exportDiagramProject(diagramEditor.current?.capture({flush:false})??project.current);validateSnapshot(raw);return repo.put(raw);}
       const hash=await sha(JSON.stringify(captureEdit()));if(hash!==loaded.expected)throw Error('折痕工程内容已改变，请恢复原文档后重试');return hash;};
     await owner.acquire();
     if(r.contentRevision)await repo.rememberBuiltin(e.id,await progressKey(e,r,practice));
     const {grant,savePosition}=await beginLearning(repo,e,r,practice,loaded.doc,resume,capture,()=>{},loaded.head);
     if(!owner.alive.current)return;
     setLaunch({doc:loaded.doc,mode:'learn',learning:grant,savePosition});
   }catch(err){owner.relinquish();say(String(err));}finally{lock.current=false;busy(false);}
 }
 return <PracticeContext.Provider value>{loaded?.edit&&<EditPractice initial={loaded.edit} id={scope} onChange={value=>{editDoc.current=value;}}/>}{loaded?.initial&&<div ref={coverWorkbench} data-tutorial-practice="" data-learning-editor="" className="tutorial-practice-workspace"><Suspense fallback={<p>正在打开独立练习工程</p>}><Workspace ref={diagramEditor} doc={loaded.initial.states[0].doc} model={null} onMessage={say} learningPractice={{initial:loaded.initial,tutorial:{documentRef:scope,viewportId:step!.viewportId},onChange:p=>{project.current=p;},onExit:()=>{if(!launch)close();else say('请通过播放栏退出教学并保存进度');}}}/></Suspense></div>}
 {launch?<TutorialPlayback launch={launch} targets={[]} surface={()=>surface?.get()} onExit={()=>close()}/>:<section role="dialog" aria-label="正式学习准备" className="tutorial-center tutorial-author-panel" data-tutorial-author-input=""><h3>{e.title}</h3><p>{resume?'将从上次记录的步骤重新开始，本步内的操作须重新完成。':'本次使用独立学习记录。'}</p>{loaded&&!surface&&<p>{loaded.edit?'请在日常工具栏展开含线段的绘制分类。若已调整排版，可用查找工具定位线段。':'等待匹配的真实工作区、文档及视口，请打开对应工程。'}</p>}{error&&<p role="alert">{error}</p>}<button disabled={!surface||working} onClick={()=>void start()}>进入正式学习</button><button disabled={working} onClick={close}>返回教学中心</button></section>}</PracticeContext.Provider>;
}
