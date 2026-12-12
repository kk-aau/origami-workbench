import assert from 'node:assert/strict';
import test from 'node:test';
import {computeFlatFold} from '../../src/core/flatFold';
import type {DiagramSymbolAnnotation} from '../../src/app/diagramAnnotations';
import {diagramDrawingFrame} from '../../src/app/diagramDrawing';
import {diagramViewportUnits} from '../../src/app/diagramDrawingTools';
import {withDiagramPDFInkReference} from '../../src/app/diagramPDFInkReference';
import {addDiagramBranch,adoptDiagramPose,appendDiagramStep,createDiagramProject,defaultDiagramCanvas,selectDiagramBranchStep,type DiagramStep} from '../../src/app/diagramProject';
import {defaultModelView} from '../../src/app/modelViewState';
import {blankDoc} from '../../src/app/state';

const size={width:400,height:200};
function fixture(count=1){
  let n=0;const ids=()=>`object-${++n}`;
  let project=createDiagramProject(blankDoc('旧版示例',80,40),ids);
  for(let i=1;i<count;i++)project=appendDiagramStep(project,ids);
  return {project,ids};
}
const camera=(width:number,height:number)=>({x:10,y:20,width,height,rotation:0});
const focus:DiagramSymbolAnnotation={kind:'symbol',symbol:'zoom',id:'zoom',position:[0,0],size:7,rotation:0,color:'#776644',width:1,
  zoomArea:{basis:{x:0,y:0,width:80,height:40},region:{kind:'circle',center:[40,20],radius:10}}};
const units=(step:DiagramStep)=>step.canvas?.inkUnits;

test('a legacy drawing uses the live CSS scale for the current step and preserves its CP, geometry and saved settings',()=>{
  const {project}=fixture(3),[old,active,saved]=project.steps;
  delete old.canvas;
  saved.canvas={...saved.canvas!,inkUnits:.75};
  const original=structuredClone(project),ref={...size,stepId:active.id,units:.3125};
  const snapshot=withDiagramPDFInkReference(project,ref);
  assert.equal(units(snapshot.steps[1]),.3125);
  assert.deepEqual(snapshot.steps[0].canvas,{...defaultDiagramCanvas(80),inkUnits:diagramViewportUnits(diagramDrawingFrame(null,[]),size)});
  assert.equal(snapshot.steps[2],saved);
  assert.equal(withDiagramPDFInkReference(snapshot,{...ref,stepId:saved.id,units:1.8}),snapshot);
  assert.equal(snapshot.states,project.states);
  assert.equal(snapshot.steps[1].annotations,active.annotations);
  assert.deepEqual(project,original);
  assert.equal(withDiagramPDFInkReference(project,{...ref,height:0}),project);
});

test('inactive steps select the saved camera for the observed side and transparency, or fit rotated artwork',()=>{
  let {project}=fixture(3);
  for(const step of project.steps.slice(1)){
    const doc=project.states.find(state=>state.id===step.beforeId)!.doc;
    project=adoptDiagramPose(project,step.id,step.beforeId,computeFlatFold(doc));
  }
  const [active,back,rotated]=project.steps,originalPose=back.pose!;
  back.pose={...originalPose,view:{...defaultModelView(),side:'back',xray:true,cameras:{'front-solid':camera(600,50),'back-solid':camera(50,100),'back-transparent':camera(80,20)}}};
  rotated.canvas={...rotated.canvas!,drawingRotation:90};
  const snapshot=withDiagramPDFInkReference(project,{...size,stepId:active.id,units:2});
  assert.equal(units(snapshot.steps[1]),.2);
  const frame=diagramDrawingFrame(rotated.pose,[]);
  assert.ok(Math.abs(units(snapshot.steps[2])!-Math.max(frame.width/size.height,frame.height/size.width))<1e-12);
  assert.equal(snapshot.steps[1].pose,back.pose);
  assert.equal(snapshot.steps[2].pose,rotated.pose);
});

test('a process figure with the host step ID fits its own inherited crop and ignores the whole-paper camera',()=>{
  const {project}=fixture(),host=project.steps[0];
  let child=fixture().project;
  child=adoptDiagramPose(child,child.steps[0].id,child.states[0].id,computeFlatFold(child.states[0].doc));
  child.steps[0].pose={...child.steps[0].pose!,view:{...defaultModelView(),cameras:{'front-solid':camera(300,200)}}};
  const sibling=fixture().project;
  sibling.steps[0].canvas={...sibling.steps[0].canvas!,inkUnits:7};
  host.annotations=[focus];host.processFigures=[child,sibling];
  const snapshot=withDiagramPDFInkReference(project,{...size,stepId:host.id,units:3});
  const [cropped,unchanged]=snapshot.steps[0].processFigures!;
  assert.equal(host.id,child.steps[0].id);
  assert.equal(units(snapshot.steps[0]),3);
  const zoom=focus.zoomArea!.region;
  assert.equal(units(cropped.steps[0]),diagramViewportUnits(diagramDrawingFrame(null,[],undefined,[],true,[],zoom),size));
  assert.equal(cropped.steps[0].pose,child.steps[0].pose);
  assert.equal(unchanged,sibling);
  assert.equal(units(child.steps[0]),undefined);
});

test('a parked branch follows its own ancestors and keeps its boundary state, distinct from its sibling',()=>{
  const {project:start,ids}=fixture(2);
  const firstBranch=start.steps[1].id;
  let project=addDiagramBranch(start,start.steps[0].id,ids);
  project=appendDiagramStep(project,ids);
  const forkLeafId=project.activeStepId;
  project.steps[1].annotations=[focus];
  project=selectDiagramBranchStep(project,firstBranch);
  const entry=project.branchSteps!.find(item=>item.step.id===forkLeafId)!;
  const original=structuredClone(project);
  const snapshot=withDiagramPDFInkReference(project,{...size,stepId:firstBranch,units:2});
  const changed=snapshot.branchSteps!.find(item=>item.step.id===forkLeafId)!;
  assert.equal(units(snapshot.steps[1]),2);
  assert.equal(units(changed.step),diagramViewportUnits(diagramDrawingFrame(null,[],undefined,[],true,[],focus.zoomArea!.region),size));
  assert.equal(changed.after,entry.after);
  assert.deepEqual(project,original);
});
