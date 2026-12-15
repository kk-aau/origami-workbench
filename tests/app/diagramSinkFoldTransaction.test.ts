import {test} from 'node:test';
import assert from 'node:assert/strict';
import {computeFlatFold} from '../../src/core/flatFold';
import {pointOnSegment} from '../../src/core/geometry';
import type {Doc,Point,Segment} from '../../src/core/types';
import {blankDoc} from '../../src/app/state';
import {normalizeDiagramCP} from '../../src/app/diagramCP';
import {adoptDiagramPose,appendDiagramStep,createDiagramProject,exportDiagramProject,importDiagramProject,updateDiagramCP,updateDiagramPoseView} from '../../src/app/diagramProject';
import {DiagramPlaybackSequence} from '../../src/app/diagramPlaybackSequence';
import {diagramTargetIssue} from '../../src/app/diagramPlaybackProgress';
import {defaultModelView} from '../../src/app/modelViewState';
import type {DiagramLineAnnotation} from '../../src/app/diagramAnnotations';
import {applyDiagramFoldSegments,diffDiagramFoldCP,subtractDiagramFoldSegments} from '../../src/app/diagramFoldLink';
import {adoptDiagramFoldCP,reconcileDiagramFoldAnnotations,refreshDiagramFoldDrawing,updateDiagramFoldDrawingFromCP} from '../../src/app/diagramFoldTransactions';

function fixture(){
  const raw=blankDoc('水雷基本形',100,100),corners:Point[]=[[0,0],[100,0],[100,100],[0,100]];
  corners.forEach((b,i)=>raw.segments.push({id:'corner'+i,a:[50,50],b,assignment:'M',angle:-180}));
  raw.segments.push({id:'horizontal',a:[0,50],b:[100,50],assignment:'V',angle:180});
  const before=normalizeDiagramCP(raw).doc,result=computeFlatFold(before);
  assert.equal(result.geometry.status,'ready');assert.equal(result.layers.status,'solved');
  let i=0,project=createDiagramProject(before,()=>`sink-tx-${++i}`);
  project=adoptDiagramPose(project,project.activeStepId,project.states[0].id,result);
  const config={enabled:true,layers:'selected' as const,selectedFaces:result.geometry.faces.map((_,face)=>face)};
  const guide:DiagramLineAnnotation={id:'sink-guide',kind:'line',style:'valley',color:'#293d35',width:.7,
    a:[25,25],b:[75,25],foldAction:'fold',sinkFold:true,foldFaces:config.selectedFaces};
  return {project,before,id:project.activeStepId,config,guide};
}
const at=(doc:Doc,p:Point)=>doc.segments.find(s=>pointOnSegment(p,s,1e-6));
function sameCP(a:Doc,b:Doc){
  assert.deepEqual(diffDiagramFoldCP(a,b),[]);assert.deepEqual(diffDiagramFoldCP(b,a),[]);
}

test('闭合沉折预览未抵达目标时，直接跳到后一步应指回沉折，保留原有预览且不重算',()=>{
  const {project,id,config,guide}=fixture();
  const sinkCreases=[{a:[0,50] as Point,b:[50,50] as Point},{a:[50,50] as Point,b:[100,50] as Point}];
  const edited=reconcileDiagramFoldAnnotations(project,id,[{...guide,sinkCreases}],config);
  const saved=exportDiagramProject(appendDiagramStep(edited)),loaded=importDiagramProject(saved);
  const before=JSON.stringify(loaded);
  const seq=new DiagramPlaybackSequence(loaded),log:string[]=[];
  const record=(i:number,message:string)=>log.push(i+' '+message);
  const preview=seq.prepare(0,0,record);
  const error=preview.plan.animation.dynamic!.endAngleError;
  assert.ok(error>1);
  assert.equal(diagramTargetIssue(1),undefined);
  assert.match(diagramTargetIssue(error)!,/终点最大偏差/);
  assert.ok(log.some(l=>l.includes('第 1 轮')));
  assert.ok(log.some(l=>l.includes('精调折叠终态')&&l.includes('100%')));
  assert.ok(log.some(l=>l.includes('校验折角和纸面变形')));
  const count=log.length;
  assert.throws(()=>seq.prepare(1,0,record),(e:Error&{stepIndex:number})=>
    e.stepIndex===0&&e.message===diagramTargetIssue(error));
  assert.equal(log.length,count);
  assert.equal(seq.prepare(0,0,record).plan,preview.plan);
  assert.equal(JSON.stringify(loaded),before);
});

test('闭合沉折随步骤重开与重算保持选线、外圈换型和内部保护，删除恢复原 CP',()=>{
  const {project,before,id,config,guide}=fixture();
  const sinkCreases=[{a:[0,50] as Point,b:[50,50] as Point},{a:[50,50] as Point,b:[100,50] as Point}];
  let saved=reconcileDiagramFoldAnnotations(project,id,[{...guide,sinkCreases}],config);
  const target=saved.states[1].doc;
  assert.notEqual(at(target,[25,35])?.assignment,at(target,[25,65])?.assignment);
  assert.notEqual(at(target,[75,35])?.assignment,at(target,[75,65])?.assignment);
  assert.equal(at(target,[40,50])?.assignment,'V');
  assert.equal(at(target,[40,40])?.assignment,'V');
  for(const seam of sinkCreases){
    const old=before.segments.find(s=>pointOnSegment(seam.a,s)&&pointOnSegment(seam.b,s));
    assert.ok(old);
    const pieces=target.segments.filter(s=>pointOnSegment(s.a,old)&&pointOnSegment(s.b,old));
    assert.ok(pieces.every(s=>(s.b[0]-s.a[0])*(old.b[0]-old.a[0])>0));
    sameCP({...before,segments:pieces},{...before,segments:[old]});
  }
  saved=importDiagramProject(exportDiagramProject(saved));
  saved=updateDiagramFoldDrawingFromCP(saved,id);
  const stored=saved.steps[0].annotations!.find(a=>a.id===guide.id);
  assert.ok(stored?.kind==='line');
  assert.deepEqual(stored.sinkCreases,sinkCreases);
  saved=reconcileDiagramFoldAnnotations(saved,id,saved.steps[0].annotations!,saved.steps[0].foldLink);
  sameCP(saved.states[1].doc,target);
  const front=saved.steps[0].pose!.view??defaultModelView();
  const back=refreshDiagramFoldDrawing(updateDiagramPoseView(saved,id,{...front,side:'back'}),id,front);
  sameCP(reconcileDiagramFoldAnnotations(back,id,back.steps[0].annotations!,back.steps[0].foldLink).states[1].doc,target);
  sameCP(reconcileDiagramFoldAnnotations(saved,id,[]).states[1].doc,before);
});

test('六个所选纸面上的一笔形成沉口；重算、保存、重开和移动或删除不会重复反转',()=>{
  const {project,before,id,config,guide}=fixture();
  const local:Segment={id:'after-only',a:[35,44],b:[40,44],assignment:'V',angle:70};
  const manual=applyDiagramFoldSegments(before,[local]),start=updateDiagramCP(project,project.states[1].id,manual);
  let saved=reconcileDiagramFoldAnnotations(start,id,[guide],config);
  const target=saved.states[1].doc;
  assert.equal(at(target,[40,40])?.assignment,'V');assert.equal(at(target,[15,15])?.assignment,'M');
  assert.equal(at(target,[40,50])?.assignment,'M');assert.equal(at(target,[15,50])?.assignment,'V');
  assert.equal(at(target,[37,44])?.angle,-70);
  const authored=saved.steps[0].annotations!.find(a=>a.id===guide.id);
  assert.ok(authored?.kind==='line'&&authored.sinkAssignment);
  assert.equal(at(target,[40,25])?.assignment,authored.sinkAssignment);assert.equal(at(target,[40,75])?.assignment,authored.sinkAssignment);
  assert.deepEqual(project.states[0].doc,before);
  saved=importDiagramProject(exportDiagramProject(saved));
  saved=refreshDiagramFoldDrawing(saved,id);
  saved=updateDiagramFoldDrawingFromCP(saved,id);
  saved=adoptDiagramFoldCP(saved,id,saved.states[1].doc);
  const stored=saved.steps[0].annotations!.find(a=>a.id===guide.id);
  assert.ok(stored?.kind==='line'&&stored.sinkFold);
  saved=reconcileDiagramFoldAnnotations(saved,id,saved.steps[0].annotations!,saved.steps[0].foldLink);
  sameCP(saved.states[1].doc,target);
  const moved={...authored,a:[15,15] as Point,b:[85,15] as Point};
  saved=reconcileDiagramFoldAnnotations(saved,id,[moved]);
  assert.equal(at(saved.states[1].doc,[40,15])?.assignment,authored.sinkAssignment);assert.equal(at(saved.states[1].doc,[40,25]),undefined);
  saved=reconcileDiagramFoldAnnotations(saved,id,[]);
  sameCP(saved.states[1].doc,manual);
  assert.equal(saved.steps[0].foldLink?.generatedOriginals,undefined);
});

test('整圈线型随用户改峰谷而切换，切换绘图正反面和重算保留物理线型',()=>{
  const {project,id,config,guide}=fixture();
  const folded=reconcileDiagramFoldAnnotations(project,id,[guide],config);
  const original=folded.steps[0].annotations!.find(a=>a.id===guide.id);
  assert.ok(original?.kind==='line'&&original.sinkAssignment);
  const reversed=reconcileDiagramFoldAnnotations(folded,id,[{...original,style:'mountain'}]);
  const assignment=original.sinkAssignment==='M'?'V':'M';
  for(const point of [[40,25],[40,75],[25,40],[75,60]] as Point[])assert.equal(at(reversed.states[1].doc,point)?.assignment,assignment);
  const front=reversed.steps[0].pose!.view??defaultModelView();
  const back=refreshDiagramFoldDrawing(updateDiagramPoseView(reversed,id,{...front,side:'back'}),id,front);
  const updated=reconcileDiagramFoldAnnotations(back,id,back.steps[0].annotations!,back.steps[0].foldLink);
  sameCP(updated.states[1].doc,reversed.states[1].doc);
});

test('未闭合的选面范围不提交半个沉折',()=>{
  const {project,config,id,guide}=fixture(),saved=JSON.stringify(project);
  assert.throws(()=>reconcileDiagramFoldAnnotations(project,id,[{...guide,foldFaces:[0]}],config),/闭合/);
  assert.equal(JSON.stringify(project),saved);
});

test('所选两层上的一笔能沿纸角沉折，重开、移动和删除保留材料边界及其余纸层',()=>{
  const {project,before,id,guide,config}=fixture();
  const selectedFaces=[0,1];
  const stroke:DiagramLineAnnotation={...guide,a:[25,0],b:[25,50],foldFaces:selectedFaces};
  let edited=reconcileDiagramFoldAnnotations(project,id,[stroke],{...config,selectedFaces});
  const after=edited.states[1].doc;
  const border=(doc:Doc)=>doc.segments.filter(s=>s.assignment==='B');
  const boundaryPoints:Point[]=[[12,0],[0,12],[63,0],[100,63],[63,100],[0,63]];
  const verifyPaper=(doc:Doc)=>{
    for(const point of boundaryPoints){
      assert.deepEqual(doc.segments.filter(s=>pointOnSegment(point,s,1e-6)).map(s=>s.assignment),['B']);
    }
    sameCP({...doc,segments:border(doc)},{...before,segments:border(before)});
  };
  verifyPaper(after);
  assert.equal(at(after,[10,10])?.assignment,'V');
  for(const p of [[40,40],[10,90],[90,10]] as Point[])assert.equal(at(after,p)?.assignment,'M');
  assert.equal(at(after,[15,50])?.assignment,'V');
  assert.equal(at(after,[25,15])?.assignment,at(after,[15,25])?.assignment);
  assert.ok(['M','V'].includes(at(after,[25,15])!.assignment));

  edited=importDiagramProject(exportDiagramProject(edited));
  edited=updateDiagramFoldDrawingFromCP(edited,id);
  const stored=edited.steps[0].annotations!.find(a=>a.id===guide.id);
  assert.ok(stored?.kind==='line'&&stored.sinkFold);
  assert.deepEqual(stored.foldFaces,selectedFaces);
  edited=reconcileDiagramFoldAnnotations(edited,id,edited.steps[0].annotations!,edited.steps[0].foldLink);
  sameCP(edited.states[1].doc,after);
  const moved:DiagramLineAnnotation={...stored,a:[35,0],b:[35,50]};
  edited=reconcileDiagramFoldAnnotations(edited,id,[moved]);
  assert.equal(at(edited.states[1].doc,[30,30])?.assignment,'V');
  assert.equal(at(edited.states[1].doc,[25,15]),undefined);
  verifyPaper(edited.states[1].doc);
  edited=reconcileDiagramFoldAnnotations(edited,id,[]);
  sameCP(edited.states[1].doc,before);
  verifyPaper(edited.states[1].doc);
});

test('同组笔画明确经过纸边时保留指定的沉折侧，即使该侧更大',()=>{
  const before=blankDoc('沉折的材料侧',100,100);
  let project=createDiagramProject(before);
  const id=project.activeStepId;
  project=adoptDiagramPose(project,id,project.states[0].id,computeFlatFold(before));
  const after=applyDiagramFoldSegments(before,[
    {id:'left',a:[3,50],b:[16,50],assignment:'M',angle:-65},
    {id:'right',a:[30,50],b:[85,50],assignment:'M',angle:-35},
  ]);
  project=updateDiagramCP(project,project.states[1].id,after);
  const rim:Point[]=[[20,0],[100,0],[100,100],[20,100]];
  const strokes=rim.map((a,i):DiagramLineAnnotation=>({id:'sink-'+i,kind:'line',a,b:rim[(i+1)%rim.length],
    style:'valley',color:'#293d35',width:.7,foldAction:'fold',sinkFold:true,sinkGroup:'right-side',foldFaces:[0]}));
  const edited=reconcileDiagramFoldAnnotations(project,id,strokes,{enabled:true,layers:'selected',selectedFaces:[0]});
  const result=edited.states[1].doc;
  assert.equal(at(result,[10,50])?.angle,-65);
  assert.equal(at(result,[50,50])?.angle,35);
  assert.equal(at(result,[20,30])?.assignment,'V');
  for(const point of [[50,0],[100,25],[83,100]] as Point[]){
    assert.deepEqual(result.segments.filter(s=>pointOnSegment(point,s,1e-6)).map(s=>s.assignment),['B']);
  }
  sameCP(reconcileDiagramFoldAnnotations(edited,id,[]).states[1].doc,after);
});

test('直接修改沉口以外的 CP 后仍能单独删除沉折；改写沉口时清除原操作记录',()=>{
  const {project,config,id,guide,before}=fixture();
  const folded=reconcileDiagramFoldAnnotations(project,id,[guide],config);
  const external:Segment={id:'elsewhere',a:[6,13],b:[10,13],assignment:'M',angle:-30};
  const adopted=adoptDiagramFoldCP(folded,id,applyDiagramFoldSegments(folded.states[1].doc,[external]));
  assert.ok(adopted.steps[0].annotations!.some(a=>a.kind==='line'&&a.sinkFold));
  const deleted=reconcileDiagramFoldAnnotations(adopted,id,adopted.steps[0].annotations!.filter(a=>a.kind!=='line'||!a.sinkFold));
  sameCP(deleted.states[1].doc,applyDiagramFoldSegments(before,[external]));
  const rim=folded.states[1].doc.segments.filter(s=>pointOnSegment([40,25],s,1e-6));
  const rewritten=adoptDiagramFoldCP(folded,id,subtractDiagramFoldSegments(folded.states[1].doc,rim));
  assert.ok(!rewritten.steps[0].annotations!.some(a=>a.kind==='line'&&a.sinkFold));
  assert.equal(rewritten.steps[0].foldLink?.generatedOriginals,undefined);
  const imported=updateDiagramCP(folded,folded.states[1].id,rewritten.states[1].doc);
  const refreshed=updateDiagramFoldDrawingFromCP(imported,id);
  assert.ok(!refreshed.steps[0].annotations!.some(a=>a.kind==='line'&&a.sinkFold));
  assert.equal(refreshed.steps[0].foldLink?.generatedOriginals,undefined);
  assert.deepEqual(refreshed.states,imported.states);
});
