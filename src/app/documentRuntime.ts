/** Stable document identity belongs to a native Webview, not its current OS
 * parent. Reparenting must never create a new recovery slot or editor scope. */
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export type DocumentWorkspace='edit'|'design'|'tess'|'sim'|'diagram'|'precrease'|'generate';
const workspaces:readonly string[]=['edit','design','tess','sim','diagram','precrease','generate'];

export function nativeDocumentId(desktop:unknown):string|null {
  if(!desktop||typeof desktop!=='object'||(desktop as {role?:unknown}).role!=='document')return null;
  const id=(desktop as {documentId?:unknown}).documentId;
  if(typeof id!=='string'||!UUID.test(id))throw Error('作品窗口编号无效，未启用可能覆盖其他作品的恢复存储。');
  return id;
}
export function documentWorkspaceCommand(command:string):DocumentWorkspace|null {
  const value=command.startsWith('workspace:')?command.slice(10):'';
  return workspaces.includes(value)?value as DocumentWorkspace:null;
}
export interface WorkspaceDocumentStatus {name?:string|null;dirty:boolean;busy:boolean;present:boolean}
export function artworkDocumentStatus(input:{name:string;workspace:DocumentWorkspace;creaseDirty:boolean;modelDirty:boolean;simulationDirty:boolean;constructionDirty:boolean;busy:boolean;saving:boolean;ready:boolean;diagram?:WorkspaceDocumentStatus;design?:WorkspaceDocumentStatus;precrease?:WorkspaceDocumentStatus;generate?:WorkspaceDocumentStatus}) {
  if(input.workspace==='generate'){
    const tool=input.generate;
    return {title:tool?.name||'创作工具',workspace:input.workspace,dirty:!!tool?.dirty,busy:input.busy||!!tool?.busy,saving:input.saving,ready:input.ready};
  }
  const dirty=input.creaseDirty||input.modelDirty||input.simulationDirty||input.constructionDirty||!!input.diagram?.dirty||!!input.design?.dirty||!!input.precrease?.dirty;
  const name=input.workspace==='precrease'?input.precrease?.name:input.workspace==='diagram'?input.diagram?.name:input.workspace==='design'?input.design?.name:null;
  return {title:name||input.name,workspace:input.workspace,dirty,busy:input.busy||!!input.diagram?.busy||!!input.design?.busy||!!input.precrease?.busy,saving:input.saving,ready:input.ready};
}

export interface ArtworkRecoveryOwner {id:string;revision:string|null;text:string}
export interface ArtworkRecoveryScope {scope:number;documentId:string|null;owner:ArtworkRecoveryOwner}
/** Native reparenting retains this scope token. Replacing content rotates the
 * recovery owner so the preceding complete artwork remains recoverable. */
export function nextArtworkRecoveryScope(previous:ArtworkRecoveryScope|undefined,scope:number,documentId:string|null,idFactory:()=>string=()=>crypto.randomUUID()):ArtworkRecoveryScope {
  if(documentId!==null&&!UUID.test(documentId))throw Error('完整作品恢复编号无效。');
  if(previous?.scope===scope&&previous.documentId===documentId)return previous;
  const id=documentId!==null&&(!previous||previous.documentId!==documentId)?documentId:idFactory();
  const owner={id,revision:null,text:''};
  return {scope,documentId,owner};
}

export function documentWorkingPreferenceKey(key:string,documentId?:string):string {
  if(key!=='zhezhi.diagram-project.v1'||documentId===undefined)return key;
  if(!UUID.test(documentId))throw Error('作品工作槽编号无效。');
  const encoded=documentId.replace(/-/g,'').replace(/[0-9a-f]/g,digit=>'abcdefghijklmnop'[parseInt(digit,16)]);
  return `zhezhi.document-${encoded}-diagram-project.v1`;
}

export interface ArtworkSaveStamp {content:number;simulation:number}
/** Only immutable root identity and a small live-simulation epoch are needed.
 * Never walk a geometry bank just to paint a document tab or close guard. */
export function createArtworkSaveTracker(initial:unknown,initialDesign?:unknown){
  // Revision numbers protect pending async operations, even on an A→B→A
  // undo. The actual saved design is an immutable history entry. Comparing
  // its identity allows an undo to clear just the design's own dirty flag.
  let key=initial,content=0,simulation=0,savedSimulation=0;
  let base=0,savedBase=0,design=initialDesign,savedDesign=initialDesign;
  const captures=new WeakMap<ArtworkSaveStamp,{base:number;design:unknown}>();
  const isCurrent=(stamp:ArtworkSaveStamp)=>stamp.content===content&&stamp.simulation===simulation;
  return {
    observe(next:unknown,source?:unknown){
      if(Object.is(next,key)&&Object.is(source,design))return;
      if(!Object.is(next,key)){key=next;base++;}
      design=source;content++;
    },
    simulationChanged(){simulation++;},
    capture():ArtworkSaveStamp{
      const stamp={content,simulation};
      captures.set(stamp,{base,design});return stamp;
    },
    isCurrent,
    acknowledge(stamp:ArtworkSaveStamp){
      const frozen=captures.get(stamp);
      if(!frozen)return false;
      // Saved bytes may have landed after another edit. Record exactly those
      // bytes as the baseline, never the newer UI state.
      savedBase=frozen.base;savedDesign=frozen.design;savedSimulation=stamp.simulation;
      captures.delete(stamp);return isCurrent(stamp);
    },
    designDirty:()=>!Object.is(design,savedDesign),
    dirty:()=>base!==savedBase||simulation!==savedSimulation||!Object.is(design,savedDesign),
  };
}
