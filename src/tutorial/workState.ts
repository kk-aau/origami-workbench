import type {DiagramProject} from '../app/diagramProject';
import type {Doc} from '../core/types';
import type {DiagramWorkState} from './diagramWorkState';
import type {EditWorkState} from './editWorkState';

export type WorkState=DiagramWorkState|EditWorkState;
type Host<S extends WorkState,P>={
  workspace:S['workspace'];
  project:()=>P;
  capture:()=>S;
  /** In-memory learner checkpoint only. Never serialize into a lesson. */
  capturePractice?:()=>S;
  /** Only isolated practice documents expose a writer. */
  restore?:(state:S)=>void;
};
export type WorkStateHost=Host<DiagramWorkState,DiagramProject>|Host<EditWorkState,Doc>;
const documents=new Map<string,WorkStateHost>();

export function registerWorkState(documentRef:string,host:WorkStateHost){
  if(!documentRef)throw Error('缺少工作文档标识。');
  documents.set(documentRef,host);
  return ()=>{if(documents.get(documentRef)===host)documents.delete(documentRef);};
}
export function workStateHost(documentRef:string){return documents.get(documentRef);}
export function restoreWorkState(documentRef:string,state:WorkState){
  const host=workStateHost(documentRef);
  if(host?.workspace==='edit'&&state.workspace==='edit'&&host.restore)return host.restore(state);
  if(host?.workspace==='diagram'&&state.workspace==='diagram'&&host.restore)return host.restore(state);
  throw Error('仅能在对应的独立练习中恢复工作状态。');
}
