import {DiagramLibraryConflictError,type createDiagramLibrary} from './diagramLibrary';
import {updateDiagramStep,type DiagramProject} from './diagramProject';
import {sameDiagramProjectContent} from './diagramProjectContent';

export interface PendingDiagramCaptions {stepId:string;title?:string;description?:string}

export function withDiagramCaptions(current:DiagramProject,pending:PendingDiagramCaptions|null):DiagramProject {
  const target=pending&&current.steps.find(item=>item.id===pending.stepId);
  if(!pending||!target)return current;
  const title=pending.title?.trim()??target.title,description=pending.description??target.description;
  return title===target.title&&description===target.description?current:updateDiagramStep(current,target.id,{title,description});
}

/** Desktop close probes prefer the bound file. The browser also protects
 * in-flight library writes independently of a file downloaded by the user. */
export function diagramHasUnsavedChanges(project:DiagramProject,saved:DiagramProject|null,pending:boolean,
  binding?:string,diskSnapshot?:DiagramProject|null):boolean {
  if(binding)return !diskSnapshot||!sameDiagramProjectContent(project,diskSnapshot);
  return pending||!saved||!sameDiagramProjectContent(project,saved);
}

interface SaveState {
  project:DiagramProject;
  pending:PendingDiagramCaptions|null;
  id:string|null;
  checkpoint:DiagramProject;
  saved:DiagramProject|null;
  conflict:string|null;
}
export interface DiagramSaveReceipt {
  id:string;
  snapshot:DiagramProject;
  // A copy changes the name/binding without replacing edits made during I/O.
  renamed?:DiagramProject;
  unchanged:boolean;
}
export interface DiagramSaveSession {
  library:Pick<ReturnType<typeof createDiagramLibrary>,'hasPendingSave'|'waitForPendingSaves'|'saveAsync'>;
  isCurrent:()=>boolean;
  read:()=>SaveState;
  accept:(receipt:DiagramSaveReceipt)=>void;
}
export type DiagramSaveRequest={kind:'draft';snapshot?:DiagramProject;idle?:boolean}|{kind:'saved'|'copy'};
type SaveOutcome=
  | {status:'saved';receipt:DiagramSaveReceipt}
  | {status:'unchanged'}
  | {status:'obsolete'}
  | {status:'blocked';reason:string}
  | {status:'failed';error:unknown;conflict:boolean};

/** The storage queue owns serialization and compare-and-set. This layer owns
 * which workspace may accept a receipt and which edits still need a write. */
export async function saveDiagramLibrarySnapshot(session:DiagramSaveSession,request:DiagramSaveRequest):Promise<SaveOutcome>{
  const {library,isCurrent,read,accept}=session;
  const draft=request.kind==='draft',copy=request.kind==='copy',idle=draft&&!!request.idle;
  let explicit=draft?request.snapshot:undefined;
  try{
    if(!isCurrent())return {status:'obsolete'};
    const initial=read();
    // The first pending write will assign the document ID. Never queue a
    // second new document for a save of the same drawing.
    if(copy||!initial.id&&library.hasPendingSave())await library.waitForPendingSaves();
    while(isCurrent()){
      const state=read(),source=state.project;
      const current=explicit??withDiagramCaptions(source,state.pending);
      if(draft&&state.id&&!library.hasPendingSave()&&sameDiagramProjectContent(current,state.checkpoint))return {status:'unchanged'};
      if(!copy&&state.conflict)return {status:'blocked',reason:state.conflict};
      if(!copy&&state.id&&sameDiagramProjectContent(current,state.checkpoint)&&
        (draft||state.saved&&sameDiagramProjectContent(current,state.saved)))return {status:'unchanged'};
      const suffix='（副本）';
      const snapshot=copy?{...current,name:current.name.slice(0,160-suffix.length)+suffix}:current;
      const entry=await library.saveAsync(snapshot,{id:copy?undefined:state.id??undefined,kind:draft?'draft':'saved'},
        draft?{incremental:idle,coalesce:idle,legacyDraft:!idle}:undefined);
      if(!isCurrent())return {status:'obsolete'};
      const latest=read();
      const renamed=copy?(latest.project===source?snapshot:{...latest.project,name:snapshot.name}):undefined;
      const unchanged=sameDiagramProjectContent(withDiagramCaptions(renamed??latest.project,latest.pending),snapshot);
      const receipt={id:entry.id,snapshot,renamed,unchanged};
      accept(receipt);
      // An explicit manual save owns exactly one snapshot. A leave checkpoint
      // or coalesced idle save must drain edits (including unblurred text).
      if(!draft||unchanged||explicit&&!idle)return {status:'saved',receipt};
      explicit=undefined;
    }
    return {status:'obsolete'};
  }catch(error){
    return isCurrent()?{status:'failed',error,conflict:error instanceof DiagramLibraryConflictError}:{status:'obsolete'};
  }
}
