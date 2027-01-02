import {projectFileBinding,rememberFileBinding} from './selectProjectFile';
import {useEffect,useRef} from 'react';
import type {DesktopDocumentWorkspace} from '../desktop';
import type {Doc} from '../core/types';
import type {DesignKind} from './baseDesign';
import type {BaseDesignSummary} from './baseDesignLibrary';
import type {DiagramBasicSettings} from './diagramBasicSettings';
import type {PreparedDiagramImage} from './diagramImageImport';
import {browserMutate} from './browserStorage';
import type {ProjectFileKind} from './projectFileRouting';
import type {PatternDocument} from './pattern/model';

export interface CPReturnTarget {origin:string;session:string;stepId:string;stateId:string;revision:number;documentVersion:number;generation:number;label:string;spatial?:boolean}
export interface LocalCPReturnTarget {origin:string;session:string}
export function libraryFileKey(workspace:DesktopDocumentWorkspace,id:string){
  const library=workspace==='precrease'?'precrease':workspace==='diagram'?'diagram':workspace==='design'?'design':'crease';
  return library+':'+id;
}
// A newly launched view may still be loading its reserved identity.
export function useLibraryFileIdentity(workspace:DesktopDocumentWorkspace|null,id:string|null){
  const previous=useRef<string|null>(null);
  useEffect(()=>{
    const documents=window.desktop?.documents;
    if(!workspace||!documents||!id&&!previous.current)return;
    const key=id?libraryFileKey(workspace,id):null;
    if(key===previous.current)return;
    previous.current=key;
    void documents.setLibraryIdentity(key).catch(error=>window.dispatchEvent(new CustomEvent('zhezhi-library-error',{detail:String(error)})));
  },[workspace,id]);
}
export type WorkspaceFile =
  | {kind:'workspace-source';doc:Doc|null;pattern?:PatternDocument;legacyParameters?:import('./tessellationParameters').TessParams}
  | {kind:'blank';example?:string}
  | {kind:'stored';id:string}
  | {kind:'file';file:File;binding?:string;fileType?:ProjectFileKind}
  | {kind:'cp';doc:Doc;returnTarget?:CPReturnTarget;adoptionNotice?:string;indexedDesign?:true}
  | {kind:'local-cp';doc:Doc;returnTarget:LocalCPReturnTarget}
  | {kind:'diagram-new';name:string;settings:DiagramBasicSettings;paper?:Doc}
  | {kind:'diagram-source';doc:Doc;name:string;settings:DiagramBasicSettings}
  | {kind:'design-new';design:DesignKind;example:boolean;studio?:import('./baseDesign').BaseDesignProject}
  | {kind:'design-tree-copy';copy:import('./corigami/treeMaker').TreeMakerCopy;build:boolean}
  | {kind:'design-stored';item:BaseDesignSummary}
  | {kind:'image';image:PreparedDiagramImage;asFigure?:boolean};
export type LaunchWorkspaceFile=(file:WorkspaceFile)=>Promise<void>;

export async function launchWorkspaceFile(workspace:DesktopDocumentWorkspace,file:WorkspaceFile,signal?:AbortSignal){
  signal?.throwIfAborted();
  const service=window.desktop?.documents;
  if(!service)throw Error('无法打开工作区窗口。');
  const token=crypto.randomUUID(),key='workspace-launch:'+token;
  await browserMutate(key,()=>({value:file.kind==='file'?{...file,binding:projectFileBinding(file.file)}:file,result:undefined}));
  const id=file.kind==='stored'?file.id:file.kind==='design-stored'?file.item.id:null;
  try{
    // The native host owns a dispatched request. Until dispatch, cancellation
    // must discard the transfer record even if its IDB write was queued.
    signal?.throwIfAborted();
    const returnToOrigin=file.kind==='local-cp'?'local-cp':file.kind==='cp'&&!!file.returnTarget;
    const opened=await service.openWorkspace(workspace,undefined,token,id?libraryFileKey(workspace,id):undefined,returnToOrigin);
    if(opened.alreadyOpen){
      // The native host notifies the owning WebView after focusing it. The
      // requesting tab must not also resume its unrelated document.
      await browserMutate(key,()=>({value:undefined,result:undefined}));
    }
    window.dispatchEvent(new Event('zhezhi-workspace-file-opened'));
    return opened;
  }
  catch(error){await browserMutate(key,()=>({value:undefined,result:undefined}));throw error;}
}
export async function takeWorkspaceFile(token:string){
  const file=await browserMutate<WorkspaceFile,WorkspaceFile|undefined>('workspace-launch:'+token,file=>({value:undefined,result:file}));
  if(file?.kind==='file')rememberFileBinding(file.file,file.binding);
  return file;
}
