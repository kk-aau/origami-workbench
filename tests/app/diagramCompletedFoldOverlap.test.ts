import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {defaultModelView} from '../../src/app/modelViewState';
import {normalizeDiagramCP} from '../../src/app/diagramCP';
import {createDiagramProject,adoptDiagramPose,exportDiagramProject,importDiagramProject,updateDiagramCP,updateDiagramFoldLink} from '../../src/app/diagramProject';
import {applyDiagramFoldSegments,diffDiagramFoldCP,mapDiagramFoldLines,intersectDiagramFoldSegments,type DiagramFoldLinkSettings} from '../../src/app/diagramFoldLink';
import {reconcileDiagramFoldAnnotations} from '../../src/app/diagramFoldTransactions';
import type {DiagramLineAnnotation} from '../../src/app/diagramAnnotations';
import {modelProjection} from '../../src/app/modelProjection';
import {distance} from '../../src/core/geometry';
import type {Doc} from '../../src/core/types';

const settings:DiagramFoldLinkSettings={enabled:true,layers:'all',selectedFaces:[]};
function projectFor(raw:Doc,config=settings,view=defaultModelView()){
  const doc=normalizeDiagramCP(raw).doc;let i=0;
  let project=createDiagramProject(doc,()=>`completed-overlap-${++i}`);const stepId=project.activeStepId;
  const result=computeFlatFold(doc);assert.equal(result.geometry.status,'ready',result.geometry.message);
  project=adoptDiagramPose(project,stepId,project.steps[0].beforeId,result,view);
  project=updateDiagramFoldLink(project,stepId,config);
  return {project,stepId};
}
function fixture(assignment:'M'|'V'='V',angle:number|null=assignment==='V'?180:-180){
  const raw=blankDoc('已折痕重合',100,100);
  raw.segments.push({id:'completed-hinge',a:[50,0],b:[50,100],assignment,angle});
  return projectFor(raw);
}
const line:DiagramLineAnnotation={id:'new-on-old-hinge',kind:'line',a:[50,20],b:[50,80],style:'valley',color:'#314b3c',width:.7};
const length=(s:{a:[number,number];b:[number,number]})=>distance(s.a,s.b);
const sameNumber=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('drawing in the direction of the upper bank skips a completed hinge shared by two faces',()=>{
  const {project,stepId}=fixture(),snapshot=structuredClone(project),step=project.steps[0];
  const sameDirection={...line,style:'mountain' as const};
  const mapped=mapDiagramFoldLines(step.pose!,[sameDirection],settings,project.states[0]);
  assert.deepEqual(mapped.segments,[]);
  assert.deepEqual(mapped.preview,[]);
  const next=reconcileDiagramFoldAnnotations(project,stepId,[sameDirection]);
  assert.deepEqual(next.states,project.states);
  assert.deepEqual(next.steps[0].pose,step.pose);
  assert.deepEqual(next.steps[0].foldLink?.generated,[]);
  assert.deepEqual(project,snapshot);
});

test('old creases with partial or unknown angles remain protected on both banks',()=>{
  for(const assignment of ['M','V'] as const)for(const angle of [assignment==='M'?-45:45,null]){
    const f=fixture(assignment,angle);
    for(const config of [{...settings,layers:'top' as const},{...settings,layers:'selected' as const,selectedFaces:[0]},{...settings,layers:'selected' as const,selectedFaces:[1]}]){
      const project=updateDiagramFoldLink(f.project,f.stepId,config),snapshot=structuredClone(project);
      for(const style of ['valley','mountain'] as const){
        const next=reconcileDiagramFoldAnnotations(project,f.stepId,[{...line,style}]);
        assert.deepEqual(next.states,project.states);
        assert.deepEqual(next.steps[0].pose,project.steps[0].pose);
        assert.deepEqual(next.steps[0].foldLink?.generated,[]);
        assert.deepEqual(project,snapshot);
      }
    }
  }
});

test('only the completed interval is skipped, while its unclosed continuation generates a new fold',()=>{
  const raw=blankDoc('已折与未折相邻区间',100,100);
  raw.segments.push({id:'completed',a:[50,0],b:[50,40],assignment:'V',angle:180},
    {id:'open',a:[50,40],b:[50,100],assignment:'V',angle:0});
  const config={...settings,layers:'selected' as const,selectedFaces:[0]},f=projectFor(raw,config),snapshot=structuredClone(f.project);
  const mapped=mapDiagramFoldLines(f.project.steps[0].pose!,[line],config,f.project.states[0]);
  assert.equal(mapped.segments.length,1);sameNumber(length(mapped.segments[0]),40);
  assert.ok(mapped.segments.every(s=>Math.min(s.a[1],s.b[1])>=40-1e-6));
  const prior=mapDiagramFoldLines(f.project.steps[0].pose!,[{...line,foldAction:'precrease'}],config,f.project.states[0]);
  const surviving=prior.preview.find(p=>Math.min(p.a[1],p.b[1])>=40-1e-6)!;
  assert.equal(mapped.preview.length,1);assert.deepEqual(mapped.preview[0].strokeSpan,surviving.strokeSpan);
  const next=reconcileDiagramFoldAnnotations(f.project,f.stepId,[line]);
  assert.deepEqual(next.states[0],f.project.states[0]);assert.deepEqual(next.steps[0].pose,f.project.steps[0].pose);
  // Normalization may merge the adjacent new, same-property continuation.
  // Compare the actual physical old coverage, rather than an editor split ID.
  const completed=f.project.states[1].doc.segments.find(s=>s.id==='completed')!;
  const retained=intersectDiagramFoldSegments(next.states[1].doc,next.states[1].doc.segments.filter(s=>s.assignment!=='B'),[completed]);
  const properties=({id:_id,...s}:typeof completed)=>s;
  assert.deepEqual(retained.map(properties),[properties(completed)]);
  assert.equal(next.steps[0].foldLink?.generated?.length,1);sameNumber(length(next.steps[0].foldLink!.generated![0]),40);
  assert.deepEqual(f.project,snapshot);
});

test('one stroke opens the top participating bank of a shared hinge and folds a separate third layer',()=>{
  const raw=blankDoc('三层同屏不同材料',100,100);
  raw.segments.push({id:'completed-left',a:[30,0],b:[30,100],assignment:'V',angle:180},
    {id:'completed-middle',a:[60,0],b:[60,100],assignment:'M',angle:-180});
  const f=projectFor(raw),stroke={...line,a:[30,20] as [number,number],b:[30,80] as [number,number]},snapshot=structuredClone(f.project);
  const mapped=mapDiagramFoldLines(f.project.steps[0].pose!,[stroke],settings,f.project.states[0]);
  const changed=mapped.segments.map(s=>[Math.round(s.a[0]),Math.round(s.b[0]),Math.round(length(s)),s.assignment,s.angle]).sort((a,b)=>Number(a[0])-Number(b[0]));
  assert.deepEqual(changed,[[30,30,60,'F',0],[90,90,60,'V',180]]);
  const next=reconcileDiagramFoldAnnotations(f.project,f.stepId,[stroke]);
  assert.deepEqual(next.states[1].doc.segments.find(s=>s.id==='completed-middle'),raw.segments.find(s=>s.id==='completed-middle'));
  assert.deepEqual(next.states[0],f.project.states[0]);assert.deepEqual(next.steps[0].pose,f.project.steps[0].pose);
  assert.deepEqual(f.project,snapshot);
});

test('the selected material bank and viewing side decide whether a 180-degree crease opens',()=>{
  for(const old of ['M','V'] as const)for(const side of ['front','back'] as const)for(const rotation of [0,37,90]){
    const raw=fixture(old).project.states[0].doc,view={...defaultModelView(),side,rotation};
    for(const face of [0,1]){
      const config={...settings,layers:'selected' as const,selectedFaces:[face]};
      const {project,stepId}=projectFor(raw,config,view),pose=project.steps[0].pose!;
      const p=modelProjection(pose.result.geometry.vertices,side==='back',rotation);
      const frontFacing=side==='front'?face===0:face===1;
      const valleyOpens=frontFacing?old==='M':old==='V';
      for(const style of ['valley','mountain'] as const){
        const stroke={...line,style,a:p.project(line.a),b:p.project(line.b)};
        const next=reconcileDiagramFoldAnnotations(project,stepId,[stroke]);
        assert.deepEqual(next.states[0],project.states[0]);assert.deepEqual(next.steps[0].pose,pose);
        if((style==='valley')===valleyOpens){
          const after=next.states[1].doc;
          const covers=after.segments.filter(s=>s.assignment!=='B').map(s=>
            [Math.round(Math.min(s.a[1],s.b[1])),Math.round(Math.max(s.a[1],s.b[1])),s.assignment,s.angle]
          ).sort((a,b)=>Number(a[0])-Number(b[0]));
          const oldAngle=old==='M'?-180:180;
          assert.deepEqual(covers,[[0,20,old,oldAngle],[20,80,'F',0],[80,100,old,oldAngle]]);
          assert.equal(next.steps[0].foldLink?.precreases?.length??0,0);
        }else assert.deepEqual(next.states,project.states);
      }
    }
  }
});

test('a new partial-angle or automatic stroke cannot open a 180-degree crease',()=>{
  const {project,stepId}=fixture();
  for(const foldAngle of [0,30,179,null]){
    const next=reconcileDiagramFoldAnnotations(project,stepId,[{...line,foldFaces:[0],style:'mountain',foldAngle}]);
    assert.deepEqual(next.states,project.states);
  }
});

test('F and zero-angle M/V routes remain available for an actual new fold',()=>{
  for(const assignment of ['F','M','V'] as const){
    const raw=blankDoc('展开旧折痕',100,100);raw.segments.push({id:'unfolded',a:[50,0],b:[50,100],assignment,angle:0});
    const config={...settings,layers:'selected' as const,selectedFaces:[0]},f=projectFor(raw,config),next=reconcileDiagramFoldAnnotations(f.project,f.stepId,[line]);
    const generated=next.steps[0].foldLink!.generated!;assert.ok(generated.length>0);
    sameNumber(generated.reduce((n,s)=>n+length(s),0),60);
    assert.ok(generated.every(s=>s.assignment==='M'||s.assignment==='V'));
    assert.deepEqual(next.states[0],f.project.states[0]);assert.deepEqual(next.steps[0].pose,f.project.steps[0].pose);
  }
});

test('genuinely incompatible new M/V instructions on the same material still reject atomically',()=>{
  const f=projectFor(blankDoc('新操作互斥',100,100)),snapshot=structuredClone(f.project);
  assert.throws(()=>reconcileDiagramFoldAnnotations(f.project,f.stepId,[line,{...line,id:'opposite',style:'mountain'}]),/冲突/);
  assert.deepEqual(f.project,snapshot);
});

test('explicit old-hinge press-and-return retains its prior semantics without altering the old fold',()=>{
  const f=fixture(),next=reconcileDiagramFoldAnnotations(f.project,f.stepId,[{...line,foldAction:'precrease'}]);
  assert.deepEqual(next.states,f.project.states);assert.deepEqual(next.steps[0].pose,f.project.steps[0].pose);
  assert.deepEqual(next.steps[0].foldLink!.generated,[]);
  const intents=next.steps[0].foldLink!.precreases!;assert.equal(intents.length,1);assert.equal(intents[0].assignment,'V');sameNumber(length(intents[0]),60);
});

test('deleting a saved opening restores only the hinge intervals the stroke owned',()=>{
  const f=fixture(),before=f.project.states[0],after=f.project.states[1];
  const manualMark={id:'hand-opened',assignment:'F' as const,angle:0,a:[50,20] as [number,number],b:[50,40] as [number,number]};
  const manual=applyDiagramFoldSegments(after.doc,[manualMark]);
  const edited=updateDiagramCP(f.project,after.id,manual);
  const opening={...line,foldFaces:[0],style:'mountain' as const};
  const applied=reconcileDiagramFoldAnnotations(edited,f.stepId,[opening]);
  const resultingMarks=applied.states[1].doc.segments.filter(s=>s.assignment==='F');
  sameNumber(resultingMarks.reduce((n,s)=>n+length(s),0),60);
  const saved=importDiagramProject(exportDiagramProject(applied));
  const deleted=reconcileDiagramFoldAnnotations(saved,f.stepId,[]);
  for(const [a,b] of [[manual,deleted.states[1].doc],[deleted.states[1].doc,manual]])assert.deepEqual(diffDiagramFoldCP(a,b),[]);
  assert.deepEqual(deleted.states[0],before);
});

test('saving, reopening, moving away and deleting preserve completed physical folds and support immutable undo snapshots',()=>{
  const f=fixture(),sameDirection={...line,foldFaces:[0]},original=exportDiagramProject(f.project),overlap=reconcileDiagramFoldAnnotations(f.project,f.stepId,[sameDirection]);
  const reopened=importDiagramProject(exportDiagramProject(overlap)),repeated=reconcileDiagramFoldAnnotations(reopened,f.stepId,reopened.steps[0].annotations!);
  assert.deepEqual(repeated.states,reopened.states);assert.deepEqual(repeated.steps[0].pose,reopened.steps[0].pose);
  const movedLine={...line,a:[10,30] as [number,number],b:[40,30] as [number,number]},moved=reconcileDiagramFoldAnnotations(repeated,f.stepId,[movedLine]);
  assert.ok(moved.steps[0].foldLink!.generated!.length>0);
  const old=f.project.states[0].doc.segments.filter(s=>s.assignment==='M'||s.assignment==='V');
  const retained=intersectDiagramFoldSegments(moved.states[1].doc,old,moved.states[1].doc.segments.filter(s=>s.assignment==='V'&&s.angle===180));
  sameNumber(retained.reduce((n,s)=>n+length(s),0),100);
  const returned=reconcileDiagramFoldAnnotations(moved,f.stepId,[sameDirection]),deleted=reconcileDiagramFoldAnnotations(returned,f.stepId,[]);
  const undo=importDiagramProject(original),redo=importDiagramProject(exportDiagramProject(returned));
  for(const next of [returned,deleted,undo,redo]){
    assert.deepEqual(next.states[0],f.project.states[0]);
    assert.deepEqual(next.steps[0].pose,reopened.steps[0].pose);
    assert.deepEqual(next.states[1].doc,f.project.states[1].doc);
  }
});
