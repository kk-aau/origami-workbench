import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,appendDiagramStep,updateDiagramCP,updateDiagramFoldLink} from '../../src/app/diagramProject';
import {buildDiagramStepAnimation} from '../../src/app/diagramStepAnimation';
import {DiagramFullAnimationSession,alignDiagramAnimationStart,diagramAnimationBoundary} from '../../src/app/diagramFullAnimation';
import {mapDiagramMaterialOrders} from '../../src/app/diagramAnimationRegistration';
import {stepViewPositions} from '../../src/engine/simStepViewFrame';
import {startDiagramFullAnimation} from '../../src/app/diagramFullAnimationTask';
import {prepareSimulationDocument} from '../../src/engine/simmodel';
import {diagramSinkDisplay} from '../../src/app/diagramSinkDisplay';
import {viewRotationFor} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/camera';
import type {Segment} from '../../src/core/types';

const crease=(angle:number):Segment=>({id:'center-fold',a:[50,0],b:[50,100],assignment:angle===0?'F':'V',angle});
function series(angles:number[]){
  let project=createDiagramProject(blankDoc('连续折叠',100,100));
  for(let i=0;i<angles.length;i++){
    if(i)project=appendDiagramStep(project);
    const doc=blankDoc('连续折叠',100,100);doc.segments.push(crease(angles[i]));
    project=updateDiagramCP(project,project.steps[i].afterId,doc);
  }
  return project;
}

test('the sink camera keeps the authored middle view in registered coordinates and encloses both trajectories',()=>{
  const project=series([90,180]),session=new DiagramFullAnimationSession(project);
  const opening=session.prepare(0,0),closing=session.prepare(1,0);
  const clip=buildDiagramStepAnimation(project,project.steps[1].id),{prepared}=prepareSimulationDocument(clip.fold);
  clip.camera={yaw:.4,pitch:-.3,zoom:1};
  const boundary=diagramAnimationBoundary(opening),p=boundary.positions;
  for(let v=0;v<p.length;v+=3){
    const x=p[v];p[v]=-p[v+1]+3;p[v+1]=x-4;
  }
  const aligned=alignDiagramAnimationStart(prepared,clip,boundary);
  const screen=(positions:number[],view:NonNullable<typeof clip.camera>)=>{
    const matrix=viewRotationFor(view);
    return positions.flatMap((_,i)=>i%3?[]:[0,1,2].map(row=>[0,1,2].reduce((sum,k)=>sum+matrix[3*row+k]*(positions[i+k]-positions[k]),0)));
  };
  const wanted=screen(clip.animation.initialPositions,clip.camera),actual=screen(aligned.animation.initialPositions,aligned.camera!);
  assert.ok(actual.every((n,i)=>Math.abs(n-wanted[i])<2e-6));
  const {cameraFrame}=diagramSinkDisplay(opening,closing);
  for(const entry of [opening,closing]){
    const positions=diagramAnimationBoundary(entry).positions;
    for(let v=0;v<positions.length;v+=3){
      assert.ok(Math.hypot(...cameraFrame.center.map((n,k)=>n-positions[v+k]))<=cameraFrame.radius);
    }
  }
});

test('partial folds continue from their actual endpoint and seeking is deterministic',()=>{
  const project=series([90,167.4,180]),saved=JSON.stringify(project),session=new DiagramFullAnimationSession(project);
  const entries=[0,1,2].map(i=>session.prepare(i,0));
  assert.ok(entries.every(e=>e.cameraFrame.radius>1&&e.cameraFrame.radius<3),'camera uses solver units rather than millimetres');
  for(let i=1;i<entries.length;i++){
    const previous=diagramAnimationBoundary(entries[i-1]);
    const current=entries[i].plan.animation.initialPositions;
    assert.equal(previous.positions.length,current.length);
    assert.ok(current.every((n,v)=>Math.abs(n-previous.positions[v])<2e-6),'no pose reset at step boundaries');
  }
  assert.ok(entries[2].clip.animation.ranges.some(r=>r.fromAngle===167.4&&r.toAngle===180));
  assert.deepEqual(session.prepare(0,0),entries[0]);assert.deepEqual(session.prepare(2,0),entries[2]);
  assert.equal(JSON.stringify(project),saved,'preview never edits source');
});

test('precrease returns to the unfolded endpoint before the next fold',()=>{
  let project=series([0,180]);
  project=updateDiagramFoldLink(project,project.steps[0].id,{enabled:true,layers:'all',selectedFaces:[],precreases:[crease(180)]});
  const session=new DiagramFullAnimationSession(project),first=session.prepare(0,0),next=session.prepare(1,0);
  assert.equal(first.still,false);assert.ok(first.clip.animation.ranges.some(r=>r.viaAngle===180&&r.toAngle===0));
  assert.ok(next.clip.animation.ranges.every(r=>r.fromAngle===0));
  const end=diagramAnimationBoundary(first);assert.ok(next.plan.animation.initialPositions.every((n,i)=>Math.abs(n-end.positions[i])<2e-6));
});

test('the displayed boundary carries into the next step while both ordinary material paths remain identical',()=>{
  const project=series([90,135]),ordinary=new DiagramFullAnimationSession(project);
  const base=ordinary.prepare(0,0),rawEnd=diagramAnimationBoundary(base).positions;
  const {prepared}=prepareSimulationDocument(base.clip.fold);
  const moving=prepared.facesVertices.find(face=>face.some(v=>Math.abs(rawEnd[v*3+1]-base.plan.animation.initialPositions[v*3+1])>.1))!;
  const point:[number,number]=[0,0];
  for(const v of moving){point[0]+=prepared.fold.vertices_coords[v][0]/3;point[1]-=prepared.fold.vertices_coords[v][2]/3;}
  const selected=updateDiagramFoldLink(project,project.steps[0].id,{enabled:true,layers:'all',selectedFaces:[],fixed:{point,matrix:[1,0,0,1,0,0]}});
  const session=new DiagramFullAnimationSession(selected),a=session.prepare(0,0),b=session.prepare(1,0);
  assert.deepEqual(diagramAnimationBoundary(a).positions,rawEnd);
  assert.deepEqual(diagramAnimationBoundary(b).positions,diagramAnimationBoundary(ordinary.prepare(1,0)).positions);
  const shown=stepViewPositions(a.plan.animation,rawEnd);
  assert.ok(shown.some((n,i)=>Math.abs(n-rawEnd[i])>.1));
  const next=stepViewPositions(b.plan.animation,Float32Array.from(b.plan.animation.initialPositions));
  assert.ok(next.every((n,i)=>Math.abs(n-shown[i])<2e-6));
  assert.deepEqual(session.prepare(0,0),a);
});

test('seeking back rebuilds evicted trajectories with the same endpoint',()=>{
  const session=new DiagramFullAnimationSession(series([45,90,135,167.4,180]));
  const first=session.prepare(0,0),endpoint=diagramAnimationBoundary(first);
  session.prepare(4,0);
  let rebuilt=false;const restored=session.prepare(0,0,()=>{rebuilt=true;});
  assert.equal(rebuilt,true);assert.deepEqual(diagramAnimationBoundary(restored),endpoint);
});

test('annotation-only steps hold real geometry; the standalone no-motion error remains',()=>{
  const project=appendDiagramStep(createDiagramProject(blankDoc('静止说明',100,100))),session=new DiagramFullAnimationSession(project);
  assert.throws(()=>buildDiagramStepAnimation(project,project.steps[0].id),/没有实际折叠变化/);
  const entry=session.prepare(1,0);assert.equal(entry.still,true);
  assert.ok(diagramAnimationBoundary(entry).positions.every((n,i)=>Math.abs(n-entry.plan.animation.initialPositions[i])<1e-6));
});

test('material or folding discontinuity stops instead of morphing; a new start is explicit',()=>{
  const project=series([90,180]),session=new DiagramFullAnimationSession(project),first=session.prepare(0,0);
  const clip=buildDiagramStepAnimation(project,project.steps[1].id),{prepared}=prepareSimulationDocument(clip.fold),boundary=diagramAnimationBoundary(first);
  boundary.positions[0]+=.1;
  assert.throws(()=>alignDiagramAnimationStart(prepared,clip,boundary),/无法连续衔接/);
  const missing={...boundary,cp:boundary.cp.map(p=>[p[0]+100,p[1]+100])};
  assert.throws(()=>alignDiagramAnimationStart(prepared,clip,missing),/材料范围/);
  assert.equal(session.prepare(1,1).index,1);
});

test('merging a temporary relief hinge inherits the contact on each part of the material triangle',()=>{
  const vertices=[[0,0],[2,0],[0,2],[2,2]],extra=[.2,0];
  const {prepared}=prepareSimulationDocument({
    vertices_coords:vertices,faces_vertices:[[0,1,2],[1,3,2]],
    edges_vertices:[[0,1],[1,3],[3,2],[2,0],[1,2]],edges_assignment:['B','B','B','B','V'],
  });
  // The first daughter is a narrow wedge outside the merged face's centroid.
  // The second sheet folds back over both daughters across the diagonal.
  const previous={cp:[...vertices,extra],indices:Uint32Array.of(0,4,2,4,1,2,1,3,2),sourceFaces:[0,1,2],
    positions:Float32Array.from([vertices[0],vertices[1],vertices[2],vertices[0],extra].flatMap(([x,y])=>[x,0,-y]))};
  assert.deepEqual(mapDiagramMaterialOrders(prepared,previous,[[0,2,1]]),[[0,1,1]]);
  assert.deepEqual(mapDiagramMaterialOrders(prepared,previous,[[0,1,1]]),[],'a common material boundary has no area');
  assert.throws(()=>mapDiagramMaterialOrders(prepared,previous,[[0,2,1],[1,2,-1]]),/纸层关系不一致/);
  const cut={...previous,indices:Uint32Array.of(0,4,2,1,3,2),sourceFaces:[0,2]};
  assert.throws(()=>mapDiagramMaterialOrders(prepared,cut,[[0,2,1]]),/材料范围不一致/);
});

test('worker posts the project once, routes queued replies, and cancels all outstanding work',async()=>{
  const previous=globalThis.Worker;
  class FakeWorker{
    static last:FakeWorker;messages:any[]=[];stopped=false;
    onmessage:((event:{data:any})=>void)|null=null;onerror:(()=>void)|null=null;onmessageerror:(()=>void)|null=null;
    constructor(){FakeWorker.last=this;}postMessage(message:any){this.messages.push(message);}terminate(){this.stopped=true;}
  }
  globalThis.Worker=FakeWorker as unknown as typeof Worker;
  try{
    const project=series([90,180]),task=startDiagramFullAnimation(project),worker=FakeWorker.last;
    const messages:string[]=[],first=task.prepare(0,0,(_,m)=>messages.push(m)),second=task.prepare(1,0);
    assert.equal(worker.messages.filter(m=>m.type==='init').length,1);
    assert.ok(worker.messages.slice(1).every(m=>!('project' in m)));
    worker.onmessage?.({data:{type:'progress',id:1,index:0,message:'准备纸面'}});
    worker.onmessage?.({data:{type:'result',id:1,entry:{index:0}}});assert.equal((await first).index,0);assert.deepEqual(messages,['准备纸面']);
    task.cancel();worker.onmessage?.({data:{type:'result',id:2,entry:{index:1}}});
    await assert.rejects(second,{name:'AbortError'});assert.equal(worker.stopped,true);
    await assert.rejects(task.prepare(1,0),/已停止/);
  }finally{globalThis.Worker=previous;}
});
