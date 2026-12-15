import {defaultDiagramCanvas,resyncDiagramStepViews,type DiagramProject} from './diagramProject';
import {diagramPoseView as poseView} from './diagramDrawing';
import {repairDiagramBranchLabels} from './diagramBranches';
import {cancelDiagramInsertion} from './diagramInsertion';
import {refreshChangedViewDrawings} from './diagramProjectPreparation';

const HISTORY_LIMIT=24;
interface Stacks {
  past:readonly DiagramProject[];
  future:readonly DiagramProject[];
}
export interface DiagramHistory extends Stacks {
  outer:Stacks|null;
  version:number;
}
export interface DiagramTransition {
  project:DiagramProject;
  history:DiagramHistory;
}
export type DiagramSettlement='apply'|'cancel'|'autoNext';

export function emptyDiagramHistory(version=0):DiagramHistory {
  return {past:[],future:[],outer:null,version};
}

function remember(past:Stacks['past'],project:DiagramProject){
  return [...past,project].slice(-HISTORY_LIMIT);
}

/** A draft suspends both outer stacks. A file reopened mid-insertion has no
 * in-memory stacks, but still carries the original project for a single undo. */
export function recordDiagramHistory(history:DiagramHistory,previous:DiagramProject,next:DiagramProject,record:boolean,settle?:DiagramSettlement):DiagramHistory {
  const {past,future,outer}=history,version=history.version+Number(record);
  if(!previous.insertion&&next.insertion)return {past:[],future:[],outer:{past,future},version};
  if((settle==='apply'||settle==='cancel')&&previous.insertion&&!next.insertion){
    const restored=outer??{past:[],future:[]};
    return settle==='cancel'?{...restored,outer:null,version}:
      {past:remember(restored.past,cancelDiagramInsertion(previous)),future:[],outer:null,version};
  }
  return record?{past:remember(past,previous),future:[],outer,version}:history;
}

/** Build the full result before publishing either stack. A failed drawing
 * projection must leave the current drawing and its undo target intact. */
export function moveDiagramHistory(current:DiagramProject,history:DiagramHistory,direction:'undo'|'redo'):DiagramTransition|null {
  const undo=direction==='undo',from=undo?history.past:history.future,target=from.at(-1);
  if(!target)return null;
  const project=keepCurrentViews(target,current);
  return {project,history:{
    past:undo?history.past.slice(0,-1):[...history.past,current],
    future:undo?[...history.future,current]:history.future.slice(0,-1),
    outer:history.outer,version:history.version+1,
  }};
}

/** View changes do not enter drawing history; keep them when undoing a drawing edit. */
function keepCurrentViews(next:DiagramProject,current:DiagramProject):DiagramProject {
  let result:DiagramProject={...next,steps:next.steps.map(step=>{
    const latestStep=current.steps.find(s=>s.id===step.id),latest=latestStep?.pose;
    if(latestStep?.canvas?.drawingRotation!==undefined)step={...step,canvas:{...(step.canvas??defaultDiagramCanvas(next.states.find(state=>state.id===step.beforeId)!.doc.paper.width)),drawingRotation:latestStep.canvas.drawingRotation}};
    if(latestStep?.orientationLocked!==undefined)step={...step,orientationLocked:latestStep.orientationLocked};
    if(step.pose&&latest&&step.pose.sourceStateId===latest.sourceStateId&&step.pose.sourceRevision===latest.sourceRevision){
      // Relief moves drawing coordinates, so undo it with the artwork rather
      // than retaining it like an ordinary viewport change.
      const view=structuredClone(poseView(latest));
      if(step.pose.view?.depth)view.depth=structuredClone(step.pose.view.depth);else delete view.depth;
      const pose={...step.pose,view:structuredClone(view)};
      return {...step,pose,...(latestStep?.viewMode==='manual'?{viewMode:'manual' as const}:{}),...(step.paperStates?{paperStates:{...step.paperStates,[step.paperStates.active]:structuredClone(pose)}}:{})};
    }
    return step;
  })};
  if('exportSettings' in current)result.exportSettings=current.exportSettings;
  else delete result.exportSettings;
  const ribbon=result.exportSettings?.pdf?.ribbon,previousColors=next.exportSettings?.pdf?.ribbon?.branchColors;
  if(ribbon&&next.branchOrder!==current.branchOrder&&(previousColors||ribbon.branchColors)){
    // A splice can replace the first step of an arm. Restore the colors of
    // arms returning to the tree and keep current colors on surviving arms.
    result.exportSettings={...result.exportSettings,pdf:{...result.exportSettings?.pdf,ribbon:{...ribbon,branchColors:{...previousColors,...ribbon.branchColors}}}};
    repairDiagramBranchLabels(result);
  }
  result=resyncDiagramStepViews(result,next);
  return refreshChangedViewDrawings(result,next);
}
