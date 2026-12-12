import test from 'node:test';
import assert from 'node:assert/strict';
import {addDiagramBranch,appendDiagramStep,createDiagramProject,createDiagramProcessFigure,exportDiagramProject,importDiagramProject,selectDiagramBranchStep,updateDiagramAnnotations,updateDiagramCallouts,updateDiagramImages,updateDiagramStep,validateDiagramCanvas} from '../../src/app/diagramProject';
import {recordDiagramDrawingInk} from '../../src/app/diagramProjectContent';
import {readIndexedDiagram,writeIndexedDiagram} from '../../src/app/diagramIndexedFile';
import type {DiagramImage} from '../../src/app/diagramImages';
import {blankDoc} from '../../src/app/state';

const line={id:'line',kind:'line' as const,style:'valley' as const,a:[10,10] as [number,number],b:[10,90] as [number,number],color:'#123456',width:2};
const image:DiagramImage={id:'art',name:'截图',source:'simulation',position:[20,40],width:40,height:40,rotation:0,pixelWidth:1,pixelHeight:1,
  dataUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4f+D0fwAI1gOKrQfC8QAAAABJRU5ErkJggg=='};

test('record scale only for the edited step; changing the view, selection, metadata or cloning artwork preserves its scale',()=>{
  const old=createDiagramProject(blankDoc('无画笔比例的旧工程'));
  delete old.steps[0].canvas;
  const stepId=old.activeStepId,view={stepId,units:.75};
  const authored=recordDiagramDrawingInk(old,updateDiagramAnnotations(old,stepId,[line]),view);
  assert.equal(authored.steps[0].canvas!.inkUnits,.75);
  assert.equal(old.steps[0].canvas,undefined,'the undo snapshot must remain intact');
  const zoomed={...view,units:.23},renamed=updateDiagramStep(authored,stepId,{title:'标题修改'});
  assert.equal(recordDiagramDrawingInk(authored,renamed,zoomed),renamed);
  const clone=structuredClone(authored);
  assert.equal(recordDiagramDrawingInk(authored,clone,zoomed),clone);
  for(const invalid of [0,-1,Infinity,NaN]){
    assert.throws(()=>validateDiagramCanvas({...authored.steps[0].canvas,inkUnits:invalid}));
    assert.equal(recordDiagramDrawingInk(old,authored,{stepId,units:invalid}),authored);
  }
  const changed=updateDiagramAnnotations(authored,stepId,[{...line,width:3}]);
  assert.equal(recordDiagramDrawingInk(authored,changed,{stepId:'another',units:1}),changed);
  const edited=recordDiagramDrawingInk(authored,changed,zoomed);
  assert.equal(edited.steps[0].canvas!.inkUnits,.23);
  assert.equal(authored.steps[0].canvas!.inkUnits,.75);
  const later=appendDiagramStep(edited);
  assert.equal(recordDiagramDrawingInk(edited,later,zoomed),later);
  assert.equal(later.steps[1].canvas?.inkUnits,undefined);
});

test('captured image, moved image and callout edits retain their own scale in both supported file encodings',async()=>{
  const initial=createDiagramProject(blankDoc('过程截图与标绘'));
  const stepId=initial.activeStepId;
  const inserted=recordDiagramDrawingInk(initial,updateDiagramImages(initial,stepId,[image]),{stepId,units:.5});
  const moved=recordDiagramDrawingInk(inserted,updateDiagramImages(inserted,stepId,[{...image,rotation:30}]),{stepId,units:.25});
  const callout=updateDiagramCallouts(moved,stepId,[{id:'paper',source:{kind:'paper',center:[10,10],radius:5},target:{center:[40,40],radius:10}}]);
  const marked=recordDiagramDrawingInk(moved,callout,{stepId,units:.3125});
  assert.deepEqual([inserted,moved,marked].map(p=>p.steps[0].canvas!.inkUnits),[.5,.25,.3125]);
  for(const reopened of [importDiagramProject(exportDiagramProject(marked)),(await readIndexedDiagram(await writeIndexedDiagram(marked))).project]){
    assert.equal(reopened.steps[0].canvas!.inkUnits,.3125);
    assert.equal(reopened.steps[0].images![0].rotation,30);
  }
  const figure=createDiagramProcessFigure(marked,stepId,'copy');
  const local=recordDiagramDrawingInk(figure,updateDiagramAnnotations(figure,figure.activeStepId,[line]),{stepId:figure.activeStepId,units:.11});
  assert.equal(local.steps[0].canvas!.inkUnits,.11);
  assert.equal(marked.steps[0].canvas!.inkUnits,.3125);
});

test('drawing on a branch records its scale on that branch across route changes and reopening',()=>{
  const initial=createDiagramProject(blankDoc('支线'));
  const parent=initial.activeStepId,main=appendDiagramStep(initial),mainId=main.activeStepId;
  const branch=addDiagramBranch(main,parent),stepId=branch.activeStepId;
  assert.notEqual(mainId,stepId);
  const edited=recordDiagramDrawingInk(branch,updateDiagramAnnotations(branch,stepId,[line]),{stepId,units:.29});
  const viaMain=selectDiagramBranchStep(edited,mainId);
  assert.equal(viaMain.steps.find(step=>step.id===mainId)?.canvas?.inkUnits,undefined);
  assert.equal(viaMain.branchSteps?.find(entry=>entry.step.id===stepId)?.step.canvas?.inkUnits,.29);
  const reopened=selectDiagramBranchStep(importDiagramProject(exportDiagramProject(viaMain)),stepId);
  assert.equal(reopened.steps.find(step=>step.id===stepId)?.canvas?.inkUnits,.29);
});
