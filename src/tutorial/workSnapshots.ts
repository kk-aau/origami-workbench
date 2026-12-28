import {exportDiagramProject,updateDiagramPoseViewport,type DiagramProject} from '../app/diagramProject';
import type {Doc} from '../core/types';
import {limitedJSON,snapshotLimit} from './library/portable';
import type {Repository} from './library/repository';
import {cardViewport} from './cardViews';
import {parseDiagramWorkState} from './diagramWorkState';
import {parseEditWorkState} from './editWorkState';
import {workStateHost,type WorkState} from './workState';
import {describeFrame,type WorkFrame} from './workFrames';
import type {ModelViewState} from '../app/modelViewState';

type WorkSample={state:WorkState;project:Doc|DiagramProject};
export function sampleWork(documentRef:string):WorkSample{
  const host=workStateHost(documentRef);
  if(!host)throw Error('工作区已关闭或正在切换文档，请刷新视口后重试。');
  const state=host.capture();
  if(state.workspace!==host.workspace)throw Error('当前控件与工程不属于同一工作区。');
  return {state,project:host.project()};
}

const controlsLimit=512*1024;
export function readControls(text:string,frame:WorkFrame):WorkState{
  const raw=limitedJSON(text,controlsLimit);
  const value=frame.workspace==='diagram'?parseDiagramWorkState(raw):parseEditWorkState(raw);
  const expected=describeFrame(value,frame.project,frame.controls);
  if(Object.entries(expected).some(([k,v])=>!(k==='foldAction'&&frame.foldAction===undefined)&&frame[k as keyof WorkFrame]!==v))throw Error('步骤摘要与实际工作状态不一致，请重新绑定。');
  if(value.workspace==='diagram'&&(value.comparison||value.viewportId==='diagram-toolbar')){
    const viewportId=cardViewport(value.viewportId) as typeof value.viewportId;
    return {...value,viewportId,comparison:false,comparisonCamera:null,comparisonCPCollapsed:false,
      cpCollapsed:viewportId.startsWith('card-')?false:value.cpCollapsed};
  }
  return value;
}
export async function loadControls(repo:Pick<Repository,'raw'>,frame:WorkFrame){
  return readControls(await repo.raw(frame.controls),frame);
}

/** Editors publish immutable documents. Repeated tool operations keep the
 * same bytes, including on large CPs. Avoid retaining old native projects. */
export class FrameWriter {
  private projects=new WeakMap<object,Promise<string>>();
  private recent?:{text:string;hash:Promise<string>};
  private lastView?:{stepId:string;cameras:ModelViewState['cameras'];raw:string;hash:Promise<string>};
  constructor(private readonly repo:Pick<Repository,'put'>){}
  async save({state,project}:WorkSample):Promise<WorkFrame>{
    const text=JSON.stringify(state);
    if(new TextEncoder().encode(text).length>controlsLimit)throw Error('工作状态过大，请减少选区数量后重试。');
    let stored=this.projects.get(project);
    if(!stored){
      const diagram=state.workspace==='diagram'?project as DiagramProject:undefined;
      const step=diagram?.steps.find(s=>s.id===diagram.activeStepId),view=step?.pose?.view;
      const prior=this.lastView;
      if(diagram&&step?.pose&&!step.simulationSurface&&view&&state.workspace==='diagram'&&state.camera&&!state.zoomed&&
        prior?.stepId===step.id&&JSON.stringify(view.cameras)===JSON.stringify(state.camera.cameras)&&
        JSON.stringify(prior.cameras)!==JSON.stringify(view.cameras)){
        // A first pen-down materializes the default camera. It is already in
        // the controls blob. Reuse the prior native bytes only when replacing
        // that camera alone yields a byte-for-byte identical native file.
        const candidate=updateDiagramPoseViewport(diagram,step.id,prior.cameras);
        if(exportDiagramProject(candidate)===prior.raw)stored=prior.hash;
      }
      if(!stored){
        const raw=diagram?exportDiagramProject(diagram):JSON.stringify(project);
        if(new TextEncoder().encode(raw).length>snapshotLimit)throw Error('练习工程快照过大，未保存不完整状态。');
        stored=this.repo.put(raw);
        if(step&&view)this.lastView={stepId:step.id,cameras:view.cameras,raw,hash:stored};
      }
      this.projects.set(project,stored);
    }
    if(this.recent?.text!==text)this.recent={text,hash:this.repo.put(text)};
    const [native,controls]=await Promise.all([stored,this.recent.hash]);
    return describeFrame(state,native,controls);
  }
}
