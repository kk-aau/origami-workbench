import type {FlowRuntime} from '../../tutorial/runtime';
import type {WorkState,WorkStateHost} from '../../tutorial/workState';
import type {DiagramProject} from '../../app/diagramProject';
import type {Doc} from '../../core/types';
import type {CPReturnTarget} from '../../app/workspaceFileWindow';

export type PracticeFrame={controls?:WorkState;diagram?:DiagramProject;edit?:Doc};
type Checkpoint={stepId:string;documents:Map<string,PracticeFrame>;returnTo?:CPReturnTarget};
type Entry=Pick<FlowRuntime['snapshot'],'stepIndex'|'stepId'|'arrival'|'address'> & {
  graph?:{path:readonly string[];transitions:readonly {action:string}[]};
};

// The two editors already publish immutable project versions for undo. Keep
// those shared versions here and clone on remount, not once per instruction.
export function capturePracticeFrame(host:WorkStateHost):PracticeFrame {
  if(host.workspace==='edit')return {controls:host.capture(),edit:host.project()};
  const controls=host.capturePractice?.()??host.capture(),diagram=host.project();
  if(diagram.activeStepId!==controls.stepId||diagram.steps[controls.stepIndex]?.id!==controls.stepId)
    throw Error('折序步骤还在切换，请重试本步。');
  return {controls,diagram};
}

// A graph may visit the same step several times. The runtime replaces the
// visit ID on rewind, but preserves the prefix of the path to that visit.
export class PracticeHistory {
  private session?:string;
  private entries:Checkpoint[]=[];
  readonly inactive=new Map<string,PracticeFrame>();
  returnTo?:CPReturnTarget;

  enter({stepId,stepIndex,address,arrival,graph}:Entry){
    if(!stepId||stepIndex===undefined||!address)throw Error('教学步骤尚未就绪。');
    if(this.session!==address.sessionId){
      this.entries=[];this.inactive.clear();this.returnTo=undefined;
      this.session=address.sessionId;
    }
    const depth=graph?graph.path.length-1:stepIndex;
    const action=graph?graph.transitions.at(-1)?.action:arrival;
    const rewind=action==='back'||action==='replay'||action==='retry';
    const saved=rewind&&this.entries[depth]?.stepId===stepId?this.entries[depth]:undefined;
    this.entries.length=depth+(saved?1:0);
    return {saved,remember:(documents:Map<string,PracticeFrame>)=>{
      if(!saved)this.entries[depth]={stepId,documents,returnTo:this.returnTo};
    }};
  }
}
