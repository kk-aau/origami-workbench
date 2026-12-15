import {buildDiagramStepAnimation} from '../app/diagramStepAnimation';
import {DiagramNoFoldActionError} from '../app/diagramAnimationCreases';
import {discoverDiagramSink} from '../app/diagramAutomaticSinkPlayback';
import type {DiagramProject} from '../app/diagramProject';

self.onmessage=({data}:MessageEvent<{project:DiagramProject;stepId:string;probe?:{project:DiagramProject;offset:number}}>)=>{
  try{
    const route=data.probe&&discoverDiagramSink(data.probe);
    if(route){self.postMessage({route});return;}
    self.postMessage({clip:buildDiagramStepAnimation(data.project,data.stepId)});
  }catch(error){
    self.postMessage(error instanceof DiagramNoFoldActionError?{still:true}:{error:error instanceof Error?error.message:'无法准备本步动画。'});
  }
};
