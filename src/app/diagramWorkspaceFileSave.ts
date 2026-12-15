import {safeName,saveNamedDiagram} from './api';
import {diagramFileName} from './diagramFileName';
import {isIndexedDiagramFile} from './diagramIndexedFile';
import type {DiagramProject} from './diagramProject';
import {sameDiagramFileSnapshot} from './diagramProjectContent';
import {saveProjectFile} from './selectProjectFile';

interface FileSaveSession {
  isCurrent:()=>boolean;
  snapshot:DiagramProject;
  binding?:string;
  diskSnapshot:DiagramProject|null;
  source:Blob|null;
  prepare:(snapshot:DiagramProject,progress:(stage:string)=>void)=>Promise<Blob>;
  progress:(stage:string)=>void;
  writeProgress:(written:number,total:number)=>void;
  verify?:(binding:string)=>Promise<string>;
}
const writer={saveNamedDiagram,saveProjectFile};
type FileOutcome=
  | {status:'obsolete'|'cancelled'|'browser'}
  | {status:'verified'|'exported';path:string}
  | {status:'saved';path:string;binding?:string;source:File;snapshot:DiagramProject};

/** Only a native commit yields a new binding. A verified original and an
 * exported insertion draft leave the current drawing and its targets alone. */
export async function saveDiagramFileSnapshot(session:FileSaveSession,mode:'save'|'save-as'|'insertion-draft',host=writer):Promise<FileOutcome>{
  const {isCurrent,snapshot,diskSnapshot,source,prepare,progress,writeProgress,verify}=session;
  const binding=mode==='save'?session.binding:undefined,exportDraft=mode==='insertion-draft';
  if(!isCurrent()||exportDraft&&!snapshot.insertion)return {status:'obsolete'};
  if(binding&&diskSnapshot&&source&&verify&&sameDiagramFileSnapshot(snapshot,diskSnapshot)&&await isIndexedDiagramFile(source)){
    if(!isCurrent())return {status:'obsolete'};
    progress('正在校验原文件…');
    const path=await verify(binding);
    return isCurrent()?{status:'verified',path}:{status:'obsolete'};
  }
  let savedSnapshot=snapshot,content:Blob|undefined;
  const encode=async(filename?:string)=>{
    if(!isCurrent())throw Error('当前折序工程已切换。');
    const name=filename?diagramFileName(filename):undefined;
    if(filename&&!name)throw Error('请选择 1 至 160 个字符的折序工程名称。');
    savedSnapshot=!exportDraft&&name&&name!==snapshot.name?{...snapshot,name}:snapshot;
    content=await prepare(savedSnapshot,progress);
    if(!isCurrent())throw Error('当前折序工程已切换。');
    progress('工程编码完成，正在准备写入…');
    return content;
  };
  if(!isCurrent())return {status:'obsolete'};
  const filename=safeName(snapshot.name)+(exportDraft?' - 插入草稿.zds':'.zds');
  if(!binding)progress('请选择保存位置…');
  const result=binding?
    await host.saveProjectFile(await encode(source instanceof File?source.name:undefined),filename,binding,{onProgress:writeProgress}):
    await host.saveNamedDiagram(filename,encode,{onProgress:writeProgress});
  if(!isCurrent())return {status:'obsolete'};
  if(result.status!=='saved')return result;
  if(exportDraft)return {status:'exported',path:result.path};
  if(!content)throw Error('工程未完成编码。');
  const file=new File([content],result.path.split(/[\\/]/).pop()!,{type:content.type});
  return {...result,snapshot:savedSnapshot,source:file};
}
