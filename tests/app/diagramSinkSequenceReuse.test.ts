import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,appendDiagramStep,updateDiagramCP} from '../../src/app/diagramProject';
import {DiagramPlaybackSequence} from '../../src/app/diagramPlaybackSequence';
import {diagramAnimationPreparation,diagramPlaybackInput} from '../../src/app/diagramAnimationPreparation';
import {discoverDiagramSink} from '../../src/app/diagramAutomaticSinkPlayback';
import {readIndexedDiagram,writeIndexedDiagram} from '../../src/app/diagramIndexedFile';
import {diagramAnimationBoundary,type DiagramFullAnimationEntry} from '../../src/app/diagramFullAnimation';
import {sampleDiagramMaterialPoint} from '../../src/app/diagramAnimationRegistration';
import {prepareSimulationDocument} from '../../src/engine/simmodel';
import {computeFlatFold} from '../../src/core/flatFold';
import {findAutomaticSinkPattern,automaticSinkGuideDocuments} from '../../src/app/diagramSinkGuide';
import {createDiagramSpatialPose} from '../../src/app/diagramSpatialPose';
import {getDiagramSpatialDiagnostic} from '../../src/app/diagramSpatialDiagnostic';
import type {Point,Segment} from '../../src/core/types';

function series(){
  const start=blankDoc('沉折前',200,200),end=blankDoc('沉折后',200,200);
  const rim:Point[]=[[75,75],[125,75],[125,125],[75,125]],center:Point=[100,100];
  let serial=0;
  const line=(a:Point,b:Point,angle:number):Segment=>({id:'s-'+serial++,a,b,angle,assignment:angle<0?'M':'V'});
  for(const [i,p] of rim.entries()){
    const corner:Point=[p[0]<100?0:200,p[1]<100?0:200];
    start.segments.push(line(center,corner,-180));
    end.segments.push(line(corner,p,-180),line(p,rim[(i+1)%4],-180),line(center,p,180));
  }
  start.segments.push(line([0,100],[200,100],180));
  end.segments.push(line([0,100],[75,100],180),line([75,100],[125,100],-180),line([125,100],[200,100],180));
  let project=createDiagramProject(start);
  for(let i=0;i<8;i++)project=appendDiagramStep(project);
  project=updateDiagramCP(project,project.steps[8].afterId,end);
  for(let i=0;i<4;i++)project=appendDiagramStep(project);
  return project;
}

function foldCorners(directions:string,sizeAt:(corner:number)=>number,round=0){
  const corners:Point[]=[[0,0],[200,0],[200,200],[0,200]];
  const tips:Segment[]=[];
  for(const [i,[x,y]] of corners.entries()){
    const size=sizeAt(i),dx=x?-size:size,dy=y?-size:size;
    const mid:Point=[x+dx/2,y+dy/2],ends:Point[]=[[x+dx,y],[x,y+dy]];
    for(const [j,end] of ends.entries()){
      const valley=(directions[i]==='1')===(j===round%2);
      tips.push({id:'tip-'+i+'-'+round+'-'+j,a:mid,b:end,angle:valley?180:-180,assignment:valley?'V':'M'});
    }
  }
  return tips;
}

// Fold all four corners, unfold them, sink the centre and repeat the corner
// sequence twice. Every leg changes angles, including the approach to CP8.
function movingSeries(directions='1100'){
  let project=series();
  const tips=foldCorners(directions,i=>32-2*i);
  for(let i=1;i<=25;i++){
    if(i===9)continue;
    if(i>project.steps.length)project=appendDiagramStep(project);
    const base=project.states[i<9?0:9].doc,n=(i<9?i:i-9)%8;
    const segments=[...base.segments,...tips.slice(0,2*Math.min(n,8-n))];
    project=updateDiagramCP(project,project.states[i].id,{...base,segments});
  }
  return project;
}

function stackedSeries(){
  let project=series();
  const tips=Array.from({length:12},(_,r)=>foldCorners('1100',k=>(52-2*k)*.66**r,r)).flat();
  const post=project.states[9].doc;
  for(let i=1;i<=25;i++){
    if(i>project.steps.length)project=appendDiagramStep(project);
    const base=i<9?project.states[0].doc:post,count=i<9?8*i:64+2*(i-9);
    project=updateDiagramCP(project,project.states[i].id,{...base,segments:[...base.segments,...tips.slice(0,count)]});
  }
  return project;
}

function connected(first:DiagramFullAnimationEntry,next:DiagramFullAnimationEntry){
  const boundary=diagramAnimationBoundary(first);
  const {prepared}=prepareSimulationDocument(next.plan.fold??next.clip.fold);
  for(const [v,p] of prepared.fold.vertices_coords.entries()){
    const target=sampleDiagramMaterialPoint(boundary,[p[0],-p[2]]).position;
    for(let k=0;k<3;k++)assert.ok(Math.abs(target[k]-next.plan.animation.initialPositions[3*v+k])<2e-5);
  }
  assert.deepEqual(next.plan.animation.viewBaseTransform,boundary.viewTransform);
}

test('后台识别只接收邻近纸张，第九步及紧接的展示图都指向原工程第九步',()=>{
  const project=series(),step=project.steps[8],image='x'.repeat(1024*256);
  project.thumbnails={[step.id]:{key:'page',src:image}};
  project.insertion={targetStepId:step.id,original:createDiagramProject(blankDoc('插入前',200,200))};
  step.processFigures=[project.insertion.original];
  const saved=JSON.stringify(project);
  for(const i of [8,9,10]){
    const prep=diagramAnimationPreparation(project,project.steps[i].id,true);
    const probe=structuredClone(prep.sinkProbe()!);
    assert.equal(probe.project.steps.length,4);
    assert.equal(probe.project.states.length,5);
    assert.equal(JSON.stringify(probe).includes(image),false);
    const route=discoverDiagramSink(probe);
    if(i<10){
      assert.equal(route?.kind,'automatic');
      assert.equal(route?.kind==='automatic'&&route.operation.index,8);
    }else assert.equal(route,undefined);
  }
  const fallback=diagramAnimationPreparation(project,step.id);
  assert.equal(fallback.sinkProbe(),undefined);
  assert.notEqual(diagramAnimationPreparation(project,step.id,true).preparation,fallback.preparation);
  const input=structuredClone(diagramPlaybackInput(project,8,10));
  assert.equal(input.activeStepId,step.id);
  assert.deepEqual(input.states,project.states.slice(8,11));
  assert.deepEqual(input.steps.map(s=>s.id),project.steps.slice(8,10).map(s=>s.id));
  assert.ok(!input.steps[0].processFigures&&!input.insertion&&!input.thumbnails);
  assert.equal(JSON.stringify(project),saved);
});

test('直接定位第九步时从前一步终态规划沉折，两腿各一次，后四步连续',()=>{
  const project=series(),saved=JSON.stringify(project);
  const seq=new DiagramPlaybackSequence(project),preparations:number[]=[];
  const report=(i:number,text:string)=>{if(text.includes('准备步骤与材料衔接'))preparations.push(i);};
  const opening=seq.prepare(8,0,report),closing=seq.prepare(8,0,report,.75);
  const previous=seq.prepare(7,0,report);
  assert.equal(opening.automaticSinkPhase,0);
  assert.equal(closing.automaticSinkPhase,1);
  connected(previous,opening);connected(opening,closing);
  let last=closing;
  for(let i=9;i<13;i++){
    const next=seq.prepare(i,0,report);
    connected(last,next);last=next;
  }
  assert.deepEqual(preparations,[0,1,2,3,4,5,6,7,8,8,9,10,11,12]);
  assert.equal(JSON.stringify(project),saved);
});

test('分块工程按需交接，第九步开放沉折与前后共 25 步真实动作连续，可回查和重新指定起点',async()=>{
  const original=movingSeries();
  assert.equal(original.steps.length,25);
  original.states.forEach((state,i)=>{state.doc={...state.doc,name:'独立纸张 '+i};});
  const saved=JSON.stringify(original);
  const file=await writeIndexedDiagram(original),{project,stats}=await readIndexedDiagram(file);
  const head=structuredClone(diagramPlaybackInput(project,0,2));
  const firstRead=stats().decoded;
  assert.ok(firstRead<project.states.length);
  const seq=new DiagramPlaybackSequence(head);
  assert.throws(()=>seq.append(3,head.steps[0],head.states[1]),/传输顺序/);
  const attempts:number[]=[];
  const report=(i:number,m:string)=>{if(m.includes('准备步骤与材料衔接'))attempts.push(i);};
  let last:DiagramFullAnimationEntry|undefined;
  for(let i=0;i<project.steps.length;i++){
    if(i>0&&i+1<project.steps.length){
      const part=diagramPlaybackInput(project,i+1,i+2);
      const [step,after]=structuredClone([part.steps[0],part.states[1]] as const);
      seq.append(i+1,step,after);
    }
    const entry=seq.prepare(i,0,report);
    assert.equal(entry.index,i);
    assert.ok(entry.plan.animation.ranges.some(r=>r.fromAngle!==r.toAngle),'第 '+(i+1)+' 步没有折角变化');
    if(last)connected(last,entry);
    last=entry;
    if(i===8){
      assert.equal(entry.automaticSinkPhase,0);
      last=seq.prepare(i,0,report,.5);
      assert.equal(last.automaticSinkPhase,1);connected(entry,last);
      assert.ok(last.plan.animation.ranges.some(r=>r.fromAngle!==r.toAngle));
      for(const leg of [entry,last])assert.ok(leg.plan.animation.dynamic!.endAngleError<1);
    }
  }
  assert.deepEqual(attempts,[0,1,2,3,4,5,6,7,8,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24]);
  assert.equal(head.steps.length,2);
  assert.equal(head.states.length,3);
  assert.equal(seq.prepare(11,0).index,11);
  assert.equal(seq.prepare(12,11).index,12);
  assert.deepEqual(project.steps.map(s=>s.id),original.steps.map(s=>s.id));
  assert.equal(JSON.stringify(original),saved);
});

test('各页单独可解但展开后接触方向相反时，禁止跨过第九步，保留原纸层并允许单独看后续动作',()=>{
  const project=movingSeries('0101'),saved=JSON.stringify(project);
  for(const {doc} of project.states){
    assert.equal(computeFlatFold(doc,undefined,{flatCreases:'marks',solutionIndex:0}).layers.status,'solved');
  }
  const seq=new DiagramPlaybackSequence(project);
  assert.throws(()=>seq.prepare(24,0),(e:Error&{stepIndex:number})=>e.stepIndex===8&&/相反的上下关系/.test(e.message));
  assert.equal(seq.prepare(24,9).index,24);
  assert.equal(JSON.stringify(project),saved);
});

test('第九步仍有贴合的角部叠褶时，自动中间图从实际 CP 恢复接触顺序，70 面连续折至 108 面',()=>{
  const project=stackedSeries(),before=project.states[8].doc,after=project.states[9].doc;
  const saved=JSON.stringify(project);
  const pattern=findAutomaticSinkPattern(before,after)!;
  const guide=automaticSinkGuideDocuments(before,after,pattern).next().value!;
  assert.throws(()=>createDiagramSpatialPose(guide.doc),e=>getDiagramSpatialDiagnostic(e)?.kind==='missing-layer-order');
  for(const [index,count] of [[8,70],[9,76],[25,108]]){
    const state=computeFlatFold(project.states[index].doc,undefined,{flatCreases:'marks',solutionIndex:0});
    assert.equal(state.geometry.faces.length,count);
    assert.equal(state.layers.status,'solved');
  }
  const seq=new DiagramPlaybackSequence(project),preparations:number[]=[];
  let previous:DiagramFullAnimationEntry|undefined,restored=0;
  const report=(i:number,msg:string)=>{
    if(msg.includes('核对沉折前仍然贴合'))restored++;
    if(msg.includes('准备步骤与材料衔接'))preparations.push(i);
  };
  for(let i=0;i<25;i++)for(const progress of i===8?[0,.75]:[0]){
    const current=seq.prepare(i,0,report,progress);
    assert.equal(current.index,i);
    assert.ok(current.plan.animation.ranges.some(r=>r.fromAngle!==r.toAngle));
    if(previous)connected(previous,current);
    if(i===8){
      assert.equal(current.automaticSinkPhase,progress===0?0:1);
      assert.ok(current.plan.animation.dynamic!.endAngleError<.001);
    }
    previous=current;
  }
  assert.equal(restored,1);
  assert.equal(preparations.length,26);
  assert.equal(JSON.stringify(project),saved);
});

test('贴合纸层的操作前 CP 过期或对应候选不再存在时，不拿其他候选替代',()=>{
  const project=stackedSeries(),state=project.states[8];
  const result=computeFlatFold(state.doc,undefined,{flatCreases:'marks',solutionIndex:0});
  for(const stale of [true,false]){
    project.steps[8].pose={sourceDoc:state.doc,sourceStateId:state.id,sourceRevision:state.revision+(stale?1:0),result,layerSolutionIndex:stale?0:999999};
    const seq=new DiagramPlaybackSequence(project),saved=JSON.stringify(project);
    assert.throws(()=>seq.prepare(8,8),stale?/操作前 CP 已变化/:/前一步纸层尚未重新确认/);
    assert.equal(JSON.stringify(project),saved);
  }
});

test('已存终态的指定候选无效时不重复规划撑开轨迹，仍报告沉折原步号',()=>{
  const project=series(),state=project.states[9];
  const result=computeFlatFold(state.doc,undefined,{flatCreases:'marks',solutionIndex:0});
  assert.equal(result.layers.status,'solved');
  project.steps[9].pose={sourceDoc:state.doc,sourceStateId:state.id,sourceRevision:state.revision,result,layerSolutionIndex:999};
  const saved=JSON.stringify(project),seq=new DiagramPlaybackSequence(project),attempts:string[]=[];
  assert.throws(()=>seq.prepare(8,0,(i,text)=>{if(i===8&&text.includes('准备步骤与材料衔接'))attempts.push(text);}),
    (e:Error&{stepIndex:number})=>e.stepIndex===8&&/所选纸层顺序无法确认/.test(e.message));
  assert.deepEqual(attempts,[]);
  assert.equal(JSON.stringify(project),saved);
});

test('跳转沉折时前置步骤无效，故障仍定位在实际断点',()=>{
  const project=series();
  project.steps[4].afterId='missing';
  assert.throws(()=>new DiagramPlaybackSequence(project).prepare(8,0),(e:Error&{stepIndex:number})=>e.stepIndex===4);
});
