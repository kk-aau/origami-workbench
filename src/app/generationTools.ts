import type {WorkspaceDocumentStatus} from './documentRuntime';

export type GenerationToolId='digits'|'hanzi-grid'|'pixel-board'|'maze'|'relief';
export interface GenerationState {
  id:GenerationToolId;
  status:WorkspaceDocumentStatus;
  pending:{count:number;canSaveOnClose:boolean};
}
export function generationState(tools:GenerationState[],active?:GenerationToolId){
  const visible=tools.find(t=>t.id===active);
  const pending=tools.filter(t=>t.status.dirty||t.pending.count>0);
  const count=pending.reduce((n,t)=>n+Math.max(1,t.pending.count),0);
  const busy=tools.some(t=>t.status.busy);
  const owner=count===1&&!busy&&pending[0].pending.canSaveOnClose?pending[0]:undefined;
  return {
    status:{name:visible?.status.name||'创作工具',present:!!visible?.status.present,dirty:count>0,busy},
    pending:{count,canSaveOnClose:!!owner,ownerName:owner?.status.name??undefined},
    saveTool:owner?.id,
  };
}

// The receiving editor still validates the actual design before replacing a draft.
export function generationFileTool(text:string):GenerationToolId|null{
  try{
    const data=JSON.parse(text.replace(/^\uFEFF/,''));
    if(data?.format==='oripixel-1')return 'pixel-board';
    if(data?.format==='origami-maze')return 'maze';
    if(data?.format==='origami-relief')return 'relief';
    if(data?.format==='hanzi-grid')return 'hanzi-grid';
    if(data?.metadata?.numberOrigami)return 'digits';
  }catch{/* An invalid file must leave the selected tool and drafts intact. */}
  return null;
}
