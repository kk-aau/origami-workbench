import {coverWorkbench} from './PracticeContext';
import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {Doc} from '../../core/types';
import type {DiagramProject} from '../../app/diagramProject';
import {prepareDiagramEditorCP} from '../../app/diagramEditorCP';
import type {CPPreviewData} from '../DiagramCPPreviewWindow';
import type {DiagramWorkspaceHandle} from '../DiagramWorkspace';
import {validateSnapshot} from '../../tutorial/library/portable';
import {PracticeContext} from './PracticeContext';
import {EditPractice} from './EditPractice';
const Diagram=lazy(()=>import('../DiagramWorkspace'));

export function useAuthorWorkspace(draft:string,original:string,enabled:boolean,phase:'before'|'after',readCP:(phase:'before'|'after')=>CPPreviewData|null,report:(text:string)=>void){
 const [area,show]=useState<'edit'|'diagram'>(),edit=useRef<Doc>(undefined),fold=useRef<DiagramProject>(undefined),handle=useRef<DiagramWorkspaceHandle>(null);
 const picker=useRef<HTMLInputElement>(null),generation=useRef(0);
 const reset=()=>{generation.current++;edit.current=undefined;fold.current=undefined;show(undefined);};
 useLayoutEffect(()=>{reset();},[draft]);
 useEffect(()=>{if(!enabled)show(undefined);},[enabled]);
 function navigate(next:string){
   if(next===original){show(undefined);return;}
   if(next==='edit'){
     if(!edit.current){const cp=readCP(phase);if(!cp){report('请先打开来源折序的 CP 对照视口');return;}edit.current=prepareDiagramEditorCP(cp.doc);}
     show('edit');
   }else if(next==='diagram'){if(fold.current)show('diagram');else picker.current?.click();}
 }
 useEffect(()=>{
   if(!enabled)return;
   const go=(event:Event)=>{const next=(event as CustomEvent<string>).detail;if(next!=='edit'&&next!=='diagram')return;event.preventDefault();navigate(next);};
   window.addEventListener('tutorial-author-workspace',go);return ()=>window.removeEventListener('tutorial-author-workspace',go);
 });
 const id='author-'+draft+'-'+area;
 return {workspace:area??original,edit:()=>area==='edit'?edit.current:undefined,fold:()=>area==='diagram'?handle.current?.capture({flush:false}):undefined,
  cp:(phase:'before'|'after')=>area==='diagram'?handle.current?.tutorialCP(phase):undefined,
  controls:enabled&&<div className="author-actions" role="group" aria-label="桌面编排工作区">
   <button onClick={()=>navigate(original==='diagram'?'edit':'diagram')}>{original==='diagram'?'在折痕编辑中编排':'在折序绘图中编排'}</button>
   {area&&<button onClick={()=>navigate(original)}>返回来源工作区</button>}
   <input ref={picker} type="file" hidden accept=".zds,.diagram.json" onChange={async event=>{
     const file=event.target.files?.[0];event.target.value='';if(!file)return;const revision=++generation.current;
     try{const project=file.name.toLowerCase().endsWith('.zds')?(await (await import('../../app/diagramIndexedFile')).readIndexedDiagram(file,true)).project:validateSnapshot(await file.text());
       if(revision!==generation.current)return;fold.current=project;show('diagram');
     }catch(err){report(String(err));}
   }}/></div>,
  surface:enabled&&area&&createPortal(<PracticeContext.Provider value><div className="guided-practice" ref={coverWorkbench} data-tutorial-practice="" aria-label="作者编排工程">
   {area==='edit'&&edit.current?<EditPractice key={id} id={id} initial={edit.current} onChange={value=>{edit.current=value;}}/>:fold.current&&<Suspense fallback={<p>正在载入折序工程…</p>}>
    <Diagram ref={handle} doc={fold.current.states[0].doc} model={null} onMessage={report} learningPractice={{initial:fold.current,tutorial:{documentRef:id,viewportId:'compare-before'},onChange:project=>{fold.current=project;},onExit:()=>show(undefined)}}/>
   </Suspense>}</div></PracticeContext.Provider>,document.body)};
}
