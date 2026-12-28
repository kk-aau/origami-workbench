import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold,recomputeFlatLayers} from '../../src/core/flatFold';
import type {Point} from '../../src/core/types';
import {defaultModelView} from '../../src/app/modelViewState';
import {adoptDiagramPose,advanceDiagramStep,createDiagramProject,removeDiagramStep,updateDiagramFoldLink,type DiagramProject} from '../../src/app/diagramProject';
import {alignDiagramFoldResult,diagramFoldStartingFace,pickDiagramFoldAnchor} from '../../src/app/diagramFoldLink';
import {reconcileDiagramFoldAnnotations,refreshDiagramFoldDrawing} from '../../src/app/diagramFoldTransactions';

import {checkDiagramResult as check,type DiagramResultConfig} from '../../src/app/diagramFoldEffectChecks';
import {diagramStepLayerPlan} from '../../src/app/diagramStepInheritance';

const link={enabled:true,layers:'all' as const,selectedFaces:[]};
function solve(p:DiagramProject){
  const s=p.steps.at(-1)!,before=p.states.at(-2)!,fixed=p.steps.at(-2)?.foldLink?.fixed;
  const result=computeFlatFold(before.doc,undefined,{flatCreases:'marks',startingFace:fixed?diagramFoldStartingFace(before.doc,fixed):undefined});
  const aligned=fixed?alignDiagramFoldResult(before.doc,result,fixed):result;
  const ready=aligned.layers.status==='unknown'?recomputeFlatLayers(aligned,{},before.doc):aligned;
  return refreshDiagramFoldDrawing(adoptDiagramPose(p,s.id,before.id,ready,defaultModelView()),s.id);
}
function draw(p:DiagramProject,a:Point,b:Point,foldAction:'precrease'|'fold'){
  const s=p.steps.at(-1)!;
  return reconcileDiagramFoldAnnotations(updateDiagramFoldLink(p,s.id,link),s.id,[...s.annotations??[],{id:'new'+s.annotations?.length,kind:'line',a,b,style:'valley',width:.7,color:'#314b3c',foldAction}]);
}
function fix(p:DiagramProject,point:Point){
  const s=p.steps.at(-1)!;
  return updateDiagramFoldLink(p,s.id,{...s.foldLink!,fixed:pickDiagramFoldAnchor(s.pose!,point,undefined,p.states.at(-2),true)});
}

test('预折展开后更换固定侧并重新计算',()=>{
 const start=solve(createDiagramProject(blankDoc('练习',200,200)));
 const a=draw(start,[0,0],[200,200],'precrease');
 const b=solve(advanceDiagramStep(a));
 const c=draw(b,[0,200],[200,0],'fold');
 const d=fix(c,[40,60]);
 const e=solve(advanceDiagramStep(d));

 const first:DiagramResultConfig={step:1,result:'drawn',effect:'precrease',style:'valley',x:50,y:50,x1:0,y1:0,x2:200,y2:200,tolerance:1,checkLine:true,checkSide:false};
 const second:DiagramResultConfig={...first,step:2,effect:'fold',y1:200,y2:0};
 assert.ok(check(a,first));
 assert.ok(!check(draw(start,[0,0],[200,200],'fold'),first));
 assert.ok(!check(draw(start,[0,200],[200,0],'precrease'),first));
 assert.ok(!check(draw(a,[0,100],[200,100],'precrease'),first));
 assert.ok(!check(a,{...first,style:'mountain'}));
 assert.ok(!check(advanceDiagramStep(a),{...first,result:'solved'}));
 assert.ok(check(b,{...first,result:'solved'}));
 assert.ok(check(c,second));
 const upper:DiagramResultConfig={...second,result:'fixed',checkSide:true};
 const lower={...upper,x:150,y:150};
 assert.ok(!check(c,upper));
 assert.ok(check(d,upper));
 assert.ok(!check(d,lower));
 assert.ok(check(e,{...upper,result:'solved'}));
 assert.ok(!check(e,{...lower,result:'solved'}));
 const failed=structuredClone(e);
 failed.steps[2].pose!.result.layers.status='unknown';
 assert.ok(!check(failed,{...upper,result:'solved'}));
 const flat=structuredClone(e);
 flat.steps[2].pose!.result.geometry.vertices=[[0,0],[200,0],[200,200],[0,200]];
 assert.ok(!check(flat,{...upper,result:'solved'}));
 const back=removeDiagramStep(e,e.activeStepId);
 assert.ok(check(back,{...upper,result:'deleted'}));
 assert.ok(!check(back,lower));
 const changed=fix(back,[160,140]);
 assert.ok(check(changed,lower));
 assert.ok(check(solve(advanceDiagramStep(changed)),{...lower,result:'solved'}));
});

test('两层谷折按纸面反向映射山谷线，并按材料位置检查固定侧',()=>{
  const start=solve(createDiagramProject(blankDoc('练习',200,200)));
  const triangle=solve(advanceDiagramStep(fix(draw(start,[0,200],[200,0],'fold'),[160,140])));
  const drawn=draw(triangle,[150,200],[200,150],'fold');
  const config:DiagramResultConfig={step:2,result:'drawn',effect:'fold',style:'valley',x:70,y:70,x1:150,y1:200,x2:200,y2:150,tolerance:1,checkLine:true,checkSide:false,layerCount:2};
  assert.ok(check(drawn,config));
  const pre=draw(triangle,[200,150],[150,200],'precrease');
  assert.ok(check(pre,{...config,effect:'precrease'}));
  assert.ok(!check(pre,config));
  const partial=reconcileDiagramFoldAnnotations(
    updateDiagramFoldLink(triangle,triangle.activeStepId,{...link,layers:'selected',selectedFaces:[0]}),
    triangle.activeStepId,[{id:'one',kind:'line',a:[150,200],b:[200,150],style:'valley',width:.7,color:'#314b3c',foldAction:'fold'}]);
  assert.ok(!check(partial,config));
  assert.ok(check(partial,{...config,layerCount:1}));
  assert.ok(!check(drawn,{...config,layerCount:0}));
  assert.ok(!check(drawn,{...config,layerCount:1}));
  assert.ok(!check(drawn,{...config,x1:140}));
  assert.ok(!check(draw(drawn,[125,200],[200,125],'fold'),config));
  for(const change of ['missing','direction','position']){
    const bad=structuredClone(drawn),edges=bad.states.at(-1)!.doc.segments;
    const edge=edges.find(e=>e.assignment==='M')!;
    if(change==='missing')edges.splice(edges.indexOf(edge),1);
    if(change==='direction'){edge.assignment='V';edge.angle=180;}
    if(change==='position')edge.a=[0,45];
    assert.ok(!check(bad,config));
  }
  const fixed=fix(drawn,[130,130]);
  const side={...config,result:'fixed' as const,checkSide:true};
  assert.ok(check(fixed,side));
  assert.ok(!check(fixed,{...side,x:10,y:10}));
  assert.ok(check(solve(advanceDiagramStep(fixed)),{...side,result:'solved'}));
  const finished=solve(advanceDiagramStep(fixed)),pose=finished.steps[2].pose!;
  const expected={...side,result:'solved' as const,requireStackTurn:true};
  const plan=diagramStepLayerPlan(finished.steps[1].pose!,pose.sourceDoc,pose.result);
  const original=pose.result;
  pose.result=recomputeFlatLayers(original,{layerPreferences:plan.stationary},pose.sourceDoc);
  assert.equal(pose.result.layers.status,'solved');
  assert.ok(!check(finished,expected),'an interleaved tip is legal but does not meet this lesson');
  pose.result=recomputeFlatLayers(original,{layerPreferences:[...plan.stationary,...plan.turned]},pose.sourceDoc);
  assert.ok(check(finished,expected));
});
test('表层谷折只翻上层纸尖，下层保持原位',()=>{
  const start=solve(createDiagramProject(blankDoc('练习',200,200)));
  const triangle=solve(advanceDiagramStep(fix(draw(start,[0,200],[200,0],'fold'),[160,140])));
  const config:DiagramResultConfig={step:2,result:'drawn',effect:'fold',style:'valley',x:70,y:70,x1:150,y1:200,x2:200,y2:150,tolerance:1,checkLine:true,checkSide:false,layerCount:1,requireTopLayer:true};
  const single=(face:number)=>reconcileDiagramFoldAnnotations(
    updateDiagramFoldLink(triangle,triangle.activeStepId,{...link,layers:'selected',selectedFaces:[face]}),
    triangle.activeStepId,[{id:'one',kind:'line',a:[150,200],b:[200,150],style:'valley',width:.7,color:'#314b3c',foldAction:'fold'}]);
  const first=single(0),second=single(1);
  const [top,bottom]=first.states.at(-1)!.doc.segments.some(s=>s.assignment==='M')?[first,second]:[second,first];
  assert.ok(check(top,config));
  assert.ok(check(bottom,{...config,requireTopLayer:false}));
  assert.ok(!check(bottom,config));
  assert.ok(!check(draw(triangle,[150,200],[200,150],'fold'),config));
  const fixed=fix(top,[130,130]),side={...config,result:'fixed' as const,checkSide:true};
  assert.ok(check(fixed,side));
  const done=solve(advanceDiagramStep(fixed)),expected={...side,result:'solved' as const};
  assert.ok(check(done,expected));
  const geometry=done.steps[2].pose!.result.geometry;
  const upperTip=geometry.vertices.findIndex(([x,y])=>Math.abs(x-150)+Math.abs(y-150)<1e-5);
  assert.ok(upperTip>=0);
  const unfolded=structuredClone(done);
  unfolded.steps[2].pose!.result.geometry.vertices[upperTip]=[200,200];
  assert.ok(!check(unfolded,expected));
  const lowerTip=geometry.vertices.findIndex(([x,y])=>Math.abs(x-200)+Math.abs(y-200)<1e-5);
  assert.ok(lowerTip>=0);
  geometry.vertices[lowerTip]=[150,150];
  assert.ok(check(done,{...expected,requireTopLayer:false}));
  assert.ok(!check(done,expected));
});
import {prepareTutorialFold} from '../../src/app/tutorialFold';

test('双三角只翻右上两层，旧山折展开，未选材料不动',()=>{
  const start=solve(createDiagramProject(blankDoc('双三角',200,200)));
  const diagonals=draw(draw(start,[0,0],[200,200],'fold'),[200,0],[0,200],'fold');
  const base=reconcileDiagramFoldAnnotations(diagonals,diagonals.activeStepId,[...diagonals.steps[0].annotations!,
    {id:'middle',kind:'line',a:[0,100],b:[200,100],style:'mountain',width:.7,color:'#123',foldAction:'fold'}]);
  function advance(p:DiagramProject){
    const source=p.steps.at(-1)!,q=advanceDiagramStep(p),state=q.states.at(-2)!;
    const result=prepareTutorialFold(state.doc,source.foldLink!.fixed,source.pose);
    return refreshDiagramFoldDrawing(adoptDiagramPose(q,q.activeStepId,state.id,result,defaultModelView()),q.activeStepId);
  }
  const triangle=advance(fix(base,[100,170]));
  const selected=(selectedFaces:number[])=>reconcileDiagramFoldAnnotations(
    updateDiagramFoldLink(triangle,triangle.activeStepId,{...link,layers:'selected',selectedFaces}),
    triangle.activeStepId,[...triangle.steps[1].annotations??[],{id:'turn',kind:'line',a:[100,100],b:[100,200],style:'valley',width:.7,color:'#123',foldAction:'fold'}]);
  const config:DiagramResultConfig={step:2,result:'drawn',effect:'fold',style:'valley',x:50,y:20,x1:100,y1:100,x2:100,y2:200,tolerance:1,checkLine:true,checkSide:false,layerCount:2,foldedFaces:'F1、F3'};
  const drawn=selected([2,0]);
  assert.ok(check(drawn,config));
  assert.ok(!check(selected([0,3]),config));
  assert.ok(!check(selected([0]),config));
  assert.ok(!check(drawn,{...config,foldedFaces:'F1、F1'}));
  assert.ok(!check(drawn,{...config,style:'mountain'}));
  const missing=structuredClone(drawn);
  missing.states[2].doc.segments=missing.states[2].doc.segments.filter(s=>s.assignment!=='F');
  assert.ok(!check(missing,config));
  const side={...config,checkSide:true,result:'fixed' as const},fixed=fix(drawn,[50,180]);
  assert.ok(check(fixed,side));
  assert.ok(!check(fix(drawn,[150,180]),side));
  const done=advance(fixed),expected={...side,result:'solved' as const};
  assert.ok(check(done,expected));
  for(const index of [2,4]){
    const wrong=structuredClone(done),v=wrong.steps[2].pose!.result.geometry.vertices[index];
    v[0]=200-v[0];
    assert.ok(!check(wrong,expected));
  }
});
