import {diagramDrawingFrame,diagramPoseView} from './diagramDrawing';
import {diagramDrawingRotationFrame} from './diagramDrawingRotation';
import {diagramViewportUnits} from './diagramDrawingTools';
import {applyDiagramLineAppearance,readDiagramLineDefaults} from './diagramLineStyles';
import {diagramPanelRoute} from './diagramPDFBranchPanels';
import {defaultDiagramCanvas,type DiagramProject,type DiagramStep} from './diagramProject';
import {diagramProcessFigureZoom,diagramStepZoom,diagramStepZooms} from './diagramStepZoom';
import type {DiagramSymbolStyles} from './diagramSymbolStyles';
import type {DiagramZoomRegion} from './diagramZoomGeometry';
import {defaultModelView} from './modelViewState';

export interface DiagramPDFInkReference {width:number;height:number;stepId:string;units:number}

const positive=(value:number|undefined):value is number=>value!==undefined&&Number.isFinite(value)&&value>0;

function mapChanged<T>(items:T[],update:(item:T,index:number)=>T):T[] {
  const mapped=items.map(update);
  return mapped.every((item,index)=>item===items[index])?items:mapped;
}

/** Snapshot the editor's drawing units per CSS pixel for the PDF renderer. Each
 * embedded figure owns its step IDs, even when copied from its host project. */
export function withDiagramPDFInkReference(project:DiagramProject,reference:DiagramPDFInkReference):DiagramProject {
  if(!positive(reference.width)||!positive(reference.height))return project;
  let legacyLines:ReturnType<typeof readDiagramLineDefaults>|undefined;

  function snapshot(owner:DiagramProject,isRoot:boolean,figureZoom?:()=>DiagramZoomRegion|null,hostStyles?:DiagramSymbolStyles):DiagramProject {
    const styles=hostStyles??owner.basicSettings?.symbolStyles;
    let mainZooms:ReturnType<typeof diagramStepZooms>|undefined;
    const mainZoom=(step:DiagramStep,index:number)=>index===0&&figureZoom?figureZoom():(mainZooms??=diagramStepZooms(owner)).get(step.id)?.region??null;

    function updateStep(step:DiagramStep,index:number,branch:boolean):DiagramStep {
      const route=()=>branch?diagramPanelRoute(owner,{stepIndex:-1,branchStepId:step.id}):owner;
      const routeStep=()=>branch?route().steps.find(item=>item.id===step.id)!:step;
      let canvas=step.canvas;
      if(!positive(canvas?.inkUnits)){
        let units=reference.units;
        if(!isRoot||step.id!==reference.stepId||!positive(units)){
          const selected=routeStep();
          const zoom=branch?diagramStepZoom(route(),step.id)?.region:mainZoom(selected,index);
          const view=selected.pose?diagramPoseView(selected.pose):defaultModelView();
          // Entering a focused drawing fits its crop. The ordinary camera remains
          // stored so the editor can restore it when the focus ends.
          const camera=!zoom&&view.cameras[`${view.side}-${view.xray?'transparent':'solid'}`];
          if(camera)units=diagramViewportUnits(camera,reference);
          else{
            const lines=owner.basicSettings?.lineDefaults??(legacyLines??=readDiagramLineDefaults());
            const annotations=(selected.annotations??[]).map(item=>item.kind==='line'?applyDiagramLineAppearance(item,lines):item);
            const frame=diagramDrawingFrame(selected.pose,annotations,{...view,cameras:{}},selected.images,selected.paperVisible!==false,selected.callouts,zoom,selected.simulationSurface,false,styles);
            units=diagramViewportUnits(diagramDrawingRotationFrame(frame,canvas?.drawingRotation),reference);
          }
        }
        if(positive(units)){
          const previous=canvas??defaultDiagramCanvas(route().states.find(state=>state.id===step.beforeId)?.doc.paper.width);
          canvas={...previous,inkUnits:units};
        }
      }
      const figures=step.processFigures&&mapChanged(step.processFigures,figure=>snapshot(figure,false,()=>diagramProcessFigureZoom(route(),routeStep(),figure),styles));
      if(canvas===step.canvas&&figures===step.processFigures)return step;
      return {...step,...(canvas!==step.canvas?{canvas}:{}),...(figures!==step.processFigures?{processFigures:figures}:{})};
    }

    const steps=mapChanged(owner.steps,(step,index)=>updateStep(step,index,false));
    const branchSteps=owner.branchSteps&&mapChanged(owner.branchSteps,entry=>{
      const step=updateStep(entry.step,-1,true);
      return step===entry.step?entry:{...entry,step};
    });
    if(steps===owner.steps&&branchSteps===owner.branchSteps)return owner;
    return {...owner,steps,...(branchSteps!==owner.branchSteps?{branchSteps}:{})};
  }

  return snapshot(project,true);
}
