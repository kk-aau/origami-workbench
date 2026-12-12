import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,updateDiagramImages,adoptDiagramPose,updateDiagramPoseView,exportDiagramProject,importDiagramProject,upsertDiagramProcessFigure} from '../../src/app/diagramProject';
import {appendImageProcessFigures,createImageProcessFigure,insertDiagramImage} from '../../src/app/diagramImageInsert';
import {replaceSimulationFigurePoint} from '../../src/components/useDiagramAnimationCaptures';
import type {DiagramFrameArtwork} from '../../src/app/diagramFrameArtwork';
import {computeFlatFold} from '../../src/core/flatFold';
import {defaultModelView} from '../../src/app/modelViewState';
import {initializeDiagramPaperStates} from '../../src/app/diagramPaperState';

const input={name:'成品图',dataUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',pixelWidth:1,pixelHeight:1,source:'file' as const};
test('simulation sources can mark the same progress and updating one replaces only its frozen view',()=>{
  const point=(source:'before'|'after',tick:number,color:string)=>{
    const artwork:DiagramFrameArtwork={box:{x:0,y:0,width:1,height:1},pieces:[{kind:'face',color,points:[0,0,1,0,0,1]}]};
    return {source,tick,name:source+' '+tick/100+'%',capture:{dataUrl:input.dataUrl,width:1,height:1,artwork}};
  };
  const before=point('before',5000,'#112233'),after=point('after',5000,'#445566'),replacement=point('after',5000,'#887766');
  const early=point('after',1000,'#123456');
  let points=replaceSimulationFigurePoint([],after);
  for(const p of [before,early,replacement])points=replaceSimulationFigurePoint(points,p);
  assert.deepEqual(points,[before,early,replacement]);
  const initial=createDiagramProject(blankDoc('三维矢量过程图',100,100)),id=initial.activeStepId;
  const project=appendImageProcessFigures(initial,id,points.map(p=>({...input,name:p.name,source:'simulation',artwork:p.capture.artwork})));
  const saved=importDiagramProject(exportDiagramProject(project));
  assert.deepEqual(saved.steps[0].processFigures!.map(f=>f.steps[0].images?.[0]?.artwork),points.map(p=>p.capture.artwork));
  assert.equal(saved.steps[0].images,undefined);
  assert.deepEqual(project.states,initial.states);
  assert.equal(initial.steps[0].processFigures,undefined);
  const invalid={...input,artwork:{box:{x:0,y:0,width:1,height:1},pieces:[]}};
  assert.throws(()=>appendImageProcessFigures(project,id,[input,invalid]),/矢量画幅无效/);
  assert.equal(project.steps[0].processFigures?.length,3);
});
test('separate progress captures round-trip as editable process figures on the same step',()=>{
  const initial=createDiagramProject(blankDoc('多点过程图',200,200)),id=initial.activeStepId;
  let project=initial;
  for(const name of ['50%','80%']){
    const figure=createImageProcessFigure(project,id,{...input,source:'simulation',name});
    project=upsertDiagramProcessFigure(project,id,figure);
  }
  const restored=importDiagramProject(exportDiagramProject(project)),figures=restored.steps[0].processFigures!;
  assert.deepEqual(figures.map(f=>f.steps[0].title),['50%','80%']);
  assert.notEqual(figures[0].activeStepId,figures[1].activeStepId);
  assert.notEqual(figures[0].steps[0].images![0].id,figures[1].steps[0].images![0].id);
  assert.deepEqual(restored.states,initial.states);
  assert.equal(initial.steps[0].processFigures,undefined);
});
test('image placement fits paper, becomes primary artwork, preserves CPs and source project',()=>{
  const project=createDiagramProject(blankDoc('图片',200,100)),snapshot=structuredClone(project);
  const result=insertDiagramImage(project,project.activeStepId,input,'photo');
  assert.deepEqual(project,snapshot);assert.deepEqual(result.project.states,project.states);
  assert.equal(result.image.width,100);assert.equal(result.image.height,100);
  assert.equal(result.project.steps[0].paperVisible,false);assert.equal(result.project.steps[0].images?.[0].id,'photo');
});
test('additional images retain explicit paper visibility and bounded counts reject atomically',()=>{
  const original=createDiagramProject(blankDoc('图片',200,100));
  let current=insertDiagramImage(original,original.activeStepId,input,'first').project;
  current=updateDiagramImages(current,current.activeStepId,current.steps[0].images!,true);
  const next=insertDiagramImage(current,current.activeStepId,input,'second');
  assert.equal(next.project.steps[0].paperVisible,true);assert.equal(next.project.steps[0].images?.length,2);
  assert.deepEqual(next.image.position,current.steps[0].images![0].position.map(value=>value+8));
  for(let i=2;i<16;i++)current=insertDiagramImage(current,current.activeStepId,input,`image-${i}`).project;
  // current holds the first image plus fourteen additions.
  current=insertDiagramImage(current,current.activeStepId,input,'sixteenth').project;
  const before=structuredClone(current);
  assert.throws(()=>insertDiagramImage(current,current.activeStepId,input,'overflow'),/16/);
  assert.deepEqual(current,before);
  assert.throws(()=>insertDiagramImage(current,'missing',input,'missing'),/目标步骤/);
});

test('inserting from an overview fits images while keeping active flat or pulled snapshots consistent',()=>{
  let base=createDiagramProject(blankDoc('造型步骤',200,100));
  base=adoptDiagramPose(base,base.activeStepId,base.steps[0].beforeId,computeFlatFold(base.states[0].doc));
  base=updateDiagramPoseView(base,base.activeStepId,{...defaultModelView(),cameras:{'front-solid':{x:500,y:700,width:5,height:8,rotation:0}}});
  for(const active of ['flat','pulled'] as const){
    const pose=base.steps[0].pose!,original=initializeDiagramPaperStates(base,base.activeStepId,pose,pose,active);
    const snapshot=structuredClone(original),result=insertDiagramImage(original,original.activeStepId,input,'art').project;
    const restored=importDiagramProject(exportDiagramProject(result)),step=restored.steps[0];
    assert.deepEqual(step.pose?.view?.cameras,{});assert.deepEqual(step.pose,step.paperStates?.[active]);
    assert.equal(step.paperStates?.active,active);assert.deepEqual(original,snapshot);
    assert.deepEqual(result.states,original.states);
  }
});
