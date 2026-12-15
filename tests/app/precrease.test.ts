import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {newPrecreaseProject,precreaseRequest,precreaseInputKey,precreaseIsCurrent,validatePrecreaseResult,validatePrecreaseProject,precreaseSpans,precreasePoint,precreaseDependencies,selectedPrecreaseWitness,precreaseStepKey} from '../../src/app/precrease';
import {precreaseToDiagram} from '../../src/app/precreaseDiagram';
import {reviewPrecreaseResult,preservePrecreaseOriginal} from '../../src/app/precreaseReplan';
import {PrecreaseLibrary} from '../../src/app/precreaseLibrary';
import {exportDiagramProject,importDiagramProject} from '../../src/app/diagramProject';
import {projectFileKind,projectFileWorkspace} from '../../src/app/projectFileRouting';
import {documentWorkspaceCommand,artworkDocumentStatus} from '../../src/app/documentRuntime';
import type {Doc,Assignment} from '../../src/core/types';

function fixture(name:string){
 const {request,result}=JSON.parse(readFileSync(new URL('../fixtures/precrease/'+name+'.json',import.meta.url),'utf8'));
 const source:Doc={name:'规划回归 '+name,paper:{width:200,height:200},segments:request.colors.map((color:number,i:number)=>({id:'source-'+i,a:request.segments.slice(i*4,i*4+2),b:request.segments.slice(i*4+2,i*4+4),assignment:({0:'B',1:'M',2:'V',3:'A'}[color]??'U') as Assignment,angle:color===1?-180:color===2?180:0}))};
 const project=newPrecreaseProject(source);
 project.options={referenceRank:request.referenceRank,approximate:request.approximate,landmarksFirst:request.landmarksFirst,grid:request.grid};
 assert.deepEqual(precreaseRequest(source,project.options),request);
 project.result={inputKey:precreaseInputKey(source,project.options),data:validatePrecreaseResult(result)};
 return validatePrecreaseProject(project);
}
test('native plans survive JSON and keep original certificates, point identities and alternative methods',()=>{
 for(const name of ['quarters','auxiliary','grid','rotated','two-sheets']){
  const project=fixture(name),restored=validatePrecreaseProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(restored,JSON.parse(JSON.stringify(project)));assert.equal(precreaseIsCurrent(restored),true);
  assert.ok(restored.result!.data.sheets.every(s=>s.sequence?.status==='complete'));
 }
});
test('conversion preserves an N+1 CP chain, all marks stay flat, and original CP is untouched',()=>{
 const plan=fixture('quarters'),original=JSON.stringify(plan),sheet=plan.result!.data.sheets[0];
 plan.edits[precreaseStepKey(sheet.id,sheet.sequence!.steps[1].id)]={title:'定位第二条折痕',notes:'对齐后轻压，随后展开。'};
 const diagram=precreaseToDiagram(plan,sheet.id),reopened=importDiagramProject(exportDiagramProject(diagram));
 assert.equal(diagram.states.length,diagram.steps.length+1);
 for(const [i,step] of diagram.steps.entries()){
  assert.equal(step.beforeId,diagram.states[i].id);assert.equal(step.afterId,diagram.states[i+1].id);
  assert.ok(diagram.states[i+1].doc.segments.filter(s=>s.assignment!=='B').every(s=>s.assignment==='F'&&s.angle===0));
  assert.ok(step.annotations!.every(s=>s.kind==='line'&&s.foldAction==='precrease'));
  assert.ok(step.foldLink!.precreases!.every(s=>Math.abs(s.angle!)===180));
 }
 assert.equal(reopened.steps[1].title,'定位第二条折痕');assert.match(reopened.steps[1].description,/轻压/);
 assert.deepEqual(reopened.states[0].doc.metadata!.precreaseSource,JSON.parse(JSON.stringify(plan)));
 assert.deepEqual(plan.source,JSON.parse(original).source);
 assert.ok(reopened.states.slice(1).every(s=>!s.doc.metadata?.precreaseSource),'do not repeat the entire source plan in every boundary');
});
test('auxiliary pinches use their actual short spans rather than the whole folding axis',()=>{
 const plan=fixture('auxiliary'),sheet=plan.result!.data.sheets[0],sequence=sheet.sequence!,aux=sequence.steps.find(s=>s.kind==='aux')!;
 assert.equal(aux.extent.kind,'pinches');const spans=precreaseSpans(aux);
 assert.ok(spans.length>0);assert.ok(spans.every(s=>Math.hypot(s.span[1][0]-s.span[0][0],s.span[1][1]-s.span[0][1])<.2));
 const diagram=precreaseToDiagram(plan,sheet.id),index=sequence.steps.indexOf(aux);
 assert.equal(diagram.steps[index].foldLink!.precreases!.length,spans.length);
 assert.ok(sequence.steps.some(s=>precreaseDependencies(sequence,s,selectedPrecreaseWitness(plan,sheet,s)).includes(aux.id)));
});
test('grid steps convert every grid line and two sheets stay separate',()=>{
 const grid=fixture('grid'),sheet=grid.result!.data.sheets[0],diagram=precreaseToDiagram(grid,sheet.id);
 assert.equal(sheet.sequence!.steps.length,2);assert.equal(diagram.steps.flatMap(s=>s.foldLink!.precreases!).length,6);
 const multi=fixture('two-sheets');const a=precreaseToDiagram(multi,0),b=precreaseToDiagram(multi,1);
 assert.ok(a.states.at(-1)!.doc.segments.every(s=>s.a[0]<=100&&s.b[0]<=100));
 assert.ok(b.states.at(-1)!.doc.segments.every(s=>s.a[0]>=150&&s.b[0]>=150));
});
test('rotated sheet unit geometry maps back to millimetres without rotating or mirroring the CP',()=>{
 const plan=fixture('rotated'),sheet=plan.result!.data.sheets[0],span=sheet.sequence!.steps[0].segment;
 const points=span.map(p=>precreasePoint(sheet,p));assert.ok(points.every(p=>Math.abs(p[1]-100)<1e-9));
 assert.deepEqual(points.map(p=>Math.round(p[0])).sort((a,b)=>a-b),[0,200]);
});
test('changed inputs cannot publish an obsolete diagram and malformed geometry is rejected',()=>{
 const plan=fixture('quarters');plan.options.approximate=true;assert.equal(precreaseIsCurrent(plan),false);assert.throws(()=>precreaseToDiagram(plan,0),/重新规划/);
 const broken=fixture('quarters');(broken.result!.data.sheets[0].sequence!.steps[0].segment[0] as any)[0]=Infinity;assert.throws(()=>validatePrecreaseProject(broken),/几何无效/);
 const badWay=fixture('quarters');badWay.edits['0:1']={way:999};assert.throws(()=>validatePrecreaseProject(badWay),/折法/);
});
test('replanning preserves verified edits and follows a reordered candidate, including after file roundtrip',()=>{
 const old=fixture('quarters');
 old.edits={'0:1':{notes:'对齐两端',title:'第一折',way:1},'0:2':{way:1},'0:3':{way:1}};
 const data=structuredClone(old.result!.data);
 data.sheets[0].sequence!.steps[0].ways!.reverse();
 old.options.referenceRank=4;
 const before=JSON.stringify(old),review=reviewPrecreaseResult(old,data);
 assert.deepEqual(review.conflicts,[]);
 assert.equal(review.next.edits['0:1'].way,2);
 assert.equal(review.next.edits['0:2'].way,1);
 assert.equal(review.next.edits['0:3'].way,1);
 const reopened=validatePrecreaseProject(JSON.parse(JSON.stringify(review.next)));
 assert.ok(precreaseIsCurrent(reopened));assert.equal(JSON.stringify(old),before);
 assert.equal(precreaseToDiagram(reopened,0).steps[0].title,'第一折');
 assert.match(precreaseToDiagram(reopened,0).steps[0].description,/对齐两端/);
 assert.throws(()=>precreaseToDiagram(old,0),/重新规划/);
});
test('same numbers do not identify changed geometry, dependencies, methods or a symmetric partner',()=>{
 const old=fixture('quarters');
 old.edits={'0:1':{title:'轻压'},'0:2':{way:1,notes:'两侧一致'},'0:3':{way:1}};
 for(const change of ['move','reference','way','duplicate','frame','source','order'] as const){
  const plan=structuredClone(old),data=structuredClone(plan.result!.data),s=data.sheets[0].sequence!;
  if(change==='move')s.steps[2].segment[0][0]+=.000001;
  if(change==='reference')s.points[0].p[0]+=.01;
  if(change==='way')s.steps[2].ways![1].witness.root++;
  if(change==='duplicate')s.steps[2].ways!.push(structuredClone(s.steps[2].ways![1]));
  if(change==='frame')data.sheets[0].frame!.origin[0]+=1;
  if(change==='source')plan.result!.inputKey='无法校验';
  if(change==='order')s.steps.reverse();
  const review=reviewPrecreaseResult(plan,data);
  assert.equal(review.next.edits['0:2'],undefined,change);
  assert.equal(review.next.edits['0:3'],undefined,change);
  const unchangedFirst=['move','way','duplicate'].includes(change);
  assert.equal(review.next.edits['0:1']?.title,unchangedFirst?'轻压':undefined,change);
  assert.equal(review.conflicts.length,unchangedFirst?2:3,change);
  assert.deepEqual(review.source.edits,old.edits);
 }
});
test('changed sheets keep their original settings and annotations in a separate recoverable plan',async()=>{
 const old=fixture('two-sheets'),data=structuredClone(old.result!.data);
 old.edits={'0:1':{title:'第一张'},'1:1':{notes:'第二张'}};
 old.options.grid=!old.options.grid;
 data.sheets.pop();
 const review=reviewPrecreaseResult(old,data);
 assert.deepEqual(review.next.edits,{'0:1':{title:'第一张'}});
 assert.deepEqual(review.conflicts.map(v=>v.key),['1:1']);
 const before=JSON.stringify(old);
 await assert.rejects(preservePrecreaseOriginal(review,{write:async()=>{throw Error('磁盘空间不足');}}),/磁盘空间不足/);
 assert.equal(JSON.stringify(old),before);
 let text:string|null=null;
 const storage={getItem:()=>text,setItem:()=>{},compareAndSet:(_key:string,expected:string|null,next:string)=>{if(expected!==text)return false;text=next;return true;}};
 const library=new PrecreaseLibrary(storage);
 await library.write(old);
 const backup=await preservePrecreaseOriginal(review,library);
 await library.write(review.next);
 const reopened=new PrecreaseLibrary(storage);
 assert.notEqual(backup.id,old.id);
 const restored=await reopened.read(backup.id);
 assert.ok(precreaseIsCurrent(restored));
 assert.deepEqual(restored.edits,old.edits);
 assert.match(precreaseToDiagram(restored,1).steps[0].description,/第二张/);
 assert.deepEqual((await reopened.read(old.id)).edits,review.next.edits);
});
test('new plan format routes into its workspace and native close status includes its unsaved work',()=>{
 assert.equal(projectFileKind('any.json',{format:'zhezhi-precrease'}),'precrease');assert.equal(projectFileWorkspace('precrease'),'precrease');assert.equal(documentWorkspaceCommand('workspace:precrease'),'precrease');
 const status=artworkDocumentStatus({name:'旧CP',workspace:'precrease',creaseDirty:false,modelDirty:false,simulationDirty:false,constructionDirty:false,busy:false,saving:false,ready:true,precrease:{name:'预折方案',dirty:true,busy:true,present:true}});
 assert.equal(status.title,'预折方案');assert.equal(status.dirty,true);assert.equal(status.busy,true);
});
