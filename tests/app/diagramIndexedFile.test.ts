import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,adoptDiagramPose,appendDiagramStep,addDiagramBranch,validateDiagramProject,selectDiagramStep,updateDiagramStep} from '../../src/app/diagramProject';
import {computeFlatFold} from '../../src/core/flatFold';
import {readIndexedDiagram,writeIndexedDiagram,isIndexedDiagramFile,reusableIndexedArchive,registerIndexedLayerRefresh,retainIndexedRecord} from '../../src/app/diagramIndexedFile';
import {encodePreparedDiagramFile,prepareDiagramFileContent} from '../../src/app/diagramPreparedFile';

function example(){
  const doc=blankDoc('分块工程',100,100);doc.segments.push({id:'v',a:[50,0],b:[50,100],assignment:'V',angle:180});
  doc.metadata=JSON.parse('{"__proto__":{"literal":true},"note":"'+('保留😀'.repeat(300))+'"}');
  let project=createDiagramProject(doc);project=adoptDiagramPose(project,project.activeStepId,project.states[0].id,computeFlatFold(doc));
  project=appendDiagramStep(project);project=addDiagramBranch(project,project.steps[0].id);return project;
}
test('切步不解压分块文档，替换过的 CP 必须重新检查纸张和相邻引用',async()=>{
  const {project,stats}=await readIndexedDiagram(await writeIndexedDiagram(example()));
  const step=project.steps[0],next=selectDiagramStep(project,step.id);
  assert.equal(stats().decoded,0);
  const tail=next.states.at(-1)!;
  const changed=blankDoc('尺寸异常',100,100);changed.paper.height=Infinity;
  tail.doc=changed;
  assert.throws(()=>selectDiagramStep(next,step.id),/纸张宽高/);
  assert.throws(()=>updateDiagramStep(next,step.id,{title:'不应写入'}),/纸张宽高/);
  assert.equal(stats().decoded,0);
  tail.doc=blankDoc('尺寸正确',100,100);
  assert.throws(()=>selectDiagramStep({...next,states:next.states.map(s=>s===tail?{...s,id:'bad'}:s)},step.id),/绑定/);
  assert.equal(selectDiagramStep(next,step.id),next);
});

test('indexed roundtrip is lossless and opens directory without decompressing geometry',async()=>{
  const original=example(),before=JSON.stringify(original),file=await writeIndexedDiagram(original,{version:1,groups:[]});
  assert.equal(await isIndexedDiagramFile(file),true);assert.equal(await isIndexedDiagramFile(new Blob([before])),false);
  const loaded=await readIndexedDiagram(file);assert.equal(loaded.stats().decoded,0);
  assert.equal(loaded.project.steps[0].id,original.steps[0].id);assert.equal(loaded.stats().decoded,0);
  assert.deepEqual(loaded.project.steps[0].pose,JSON.parse(JSON.stringify(original.steps[0].pose)));assert.equal(loaded.stats().decoded,1);
  assert.deepEqual(JSON.parse(await loaded.jsonBlob().text()),JSON.parse(before));
  assert.deepEqual(JSON.parse(JSON.stringify(loaded.project)),JSON.parse(before));
  assert.deepEqual(loaded.archive(),{version:1,groups:[]});assert.equal(JSON.stringify(original),before);
  assert.equal(({} as any).literal,undefined);validateDiagramProject(loaded.project);
});
test('unchanged compressed fields survive repack without expansion; edits preserve originals',async()=>{
  const original=example(),loaded=await readIndexedDiagram(await writeIndexedDiagram(original));
  const repacked=await writeIndexedDiagram({...loaded.project,name:'改名'});assert.equal(loaded.stats().decoded,0);
  const next=await readIndexedDiagram(repacked);assert.equal(next.project.name,'改名');assert.deepEqual(next.project.steps[0].pose,JSON.parse(JSON.stringify(original.steps[0].pose)));
  const oldText=JSON.stringify(loaded.project);
  const step={...loaded.project.steps[0],title:'新说明'};
  step.pose=structuredClone(step.pose);step.pose!.view!.rotation=42;
  const changed={...loaded.project,steps:[step,...loaded.project.steps.slice(1)]};
  const opened=await readIndexedDiagram(await writeIndexedDiagram(changed));
  assert.equal(opened.project.steps[0].title,'新说明');assert.equal(opened.project.steps[0].pose!.view!.rotation,42);
  assert.equal(JSON.stringify(loaded.project),oldText);
});

test('caption edits retain compressed fields through a spread; a pose edit encodes only that block',async()=>{
  const original=example(),loaded=await readIndexedDiagram(await writeIndexedDiagram(original));
  let stats:{encoded:number;reused:number}|undefined;
  const changed={...loaded.project,steps:[{...loaded.project.steps[0],title:'只改标题'},...loaded.project.steps.slice(1)]};
  const first=await writeIndexedDiagram(changed,undefined,value=>{stats=value;});
  assert.equal(stats!.encoded,0,'spreading a step must not recompress its unchanged pose');
  assert.ok(stats!.reused>0);
  const read=await readIndexedDiagram(first);assert.equal(read.project.steps[0].title,'只改标题');
  const pose=structuredClone(changed.steps[0].pose!);pose.view!.rotation=42;
  const edited={...changed,steps:[{...changed.steps[0],pose},...changed.steps.slice(1)]};
  const second=await writeIndexedDiagram(edited,undefined,value=>{stats=value;});
  assert.equal(stats!.encoded,1);
  assert.equal((await readIndexedDiagram(second)).project.steps[0].pose!.view!.rotation,42);
  assert.deepEqual(loaded.project.steps[0].pose,JSON.parse(JSON.stringify(original.steps[0].pose)));
});
test('portable reuse is runtime-only and invalidates on geometry, topology, captions or settings edits',async()=>{
  const {ready,archive}=prepareDiagramFileContent(example()),file=await writeIndexedDiagram(ready,archive??{version:1,groups:[]});
  const external=await readIndexedDiagram(file);assert.equal(reusableIndexedArchive(external.project),undefined);
  const {project}=await readIndexedDiagram(file,true);assert.ok(reusableIndexedArchive(project));
  assert.ok(reusableIndexedArchive({...project,name:'新名字',activeStepId:project.steps[0].id}));
  assert.equal(reusableIndexedArchive({...project,steps:[{...project.steps[0],title:'变更'},...project.steps.slice(1)]}),undefined);
  assert.equal(reusableIndexedArchive({...project,basicSettings:{...project.basicSettings,title:'变化'} as any}),undefined);
  assert.equal(reusableIndexedArchive({...project,states:[...project.states].reverse()}),undefined);
  const first=project.steps[0];first.pose=structuredClone(first.pose);assert.equal(reusableIndexedArchive(project),undefined);
});

test('restored snapshot copying remains distinct from prepared computation and invalidates after an edit',async()=>{
  const file=await writeIndexedDiagram(example());
  const ordinary=await readIndexedDiagram(file);assert.equal(reusableIndexedArchive(ordinary.project),undefined);
  const {project}=await readIndexedDiagram(file,false,true,true);
  assert.deepEqual(reusableIndexedArchive(project),{archive:undefined,prepared:false});
  assert.equal(reusableIndexedArchive({...project,steps:[{...project.steps[0],title:'实际修改'},...project.steps.slice(1)]}),undefined);
  const pose=structuredClone(project.steps[0].pose!);pose.result.geometry.vertices[0][0]+=1;
  assert.equal(reusableIndexedArchive({...project,steps:[{...project.steps[0],pose},...project.steps.slice(1)]}),undefined);
  assert.equal(reusableIndexedArchive({...project,basicSettings:{...project.basicSettings,title:'基本信息修改'} as any}),undefined);
});
test('legacy preparation of indexed data preserves complete portable output',async()=>{
  const original=example(),expected=await encodePreparedDiagramFile(original);
  const {project}=await readIndexedDiagram(await writeIndexedDiagram(original));
  const actual=JSON.parse((await encodePreparedDiagramFile(project,undefined,true)).text),baseline=JSON.parse(expected.text);
  // Root key ordering changes in the indexed directory, so its byte digest is
  // different; all authored content, geometry and portable records must match.
  delete actual.spatialContactSolutions.canvas.digest;delete baseline.spatialContactSolutions.canvas.digest;
  assert.deepEqual(actual,baseline);
});
test('derived layer refresh is frozen; bulk rendering owns unfrozen data without changing source blocks',async()=>{
  const {ready,archive}=prepareDiagramFileContent(example());
  const {project}=await readIndexedDiagram(await writeIndexedDiagram(ready,archive??{version:1,groups:[]}),true);
  const old=project.steps[0],pose=old.pose!;
  assert.throws(()=>{pose.view!.rotation=17;},TypeError,'editing must replace an immutable pose, never silently alter a compressed block');
  const updated={...old,pose:{...pose,result:{...pose.result,layers:structuredClone(pose.result.layers)}}};
  registerIndexedLayerRefresh(old,updated);
  assert.ok(reusableIndexedArchive({...project,steps:[updated,...project.steps.slice(1)]}));
  assert.throws(()=>{updated.title='不能原地改';},TypeError);
  assert.equal(reusableIndexedArchive({...project,steps:[{...updated,title:'真正编辑'},...project.steps.slice(1)]}),undefined);
  const pinned=retainIndexedRecord(old);assert.notEqual(pinned,old);assert.notEqual(pinned.pose,old.pose);assert.deepEqual(pinned.pose,old.pose);
  assert.equal(Object.isFrozen(pinned.pose!.result.geometry.vertices[0]),false);assert.equal(Object.isFrozen(old.pose!.result.geometry.vertices[0]),true);
});
test('truncated directory, payload and invalid references fail instead of publishing partial content',async()=>{
  const file=await writeIndexedDiagram(example()),bytes=new Uint8Array(await file.arrayBuffer());
  await assert.rejects(readIndexedDiagram(new Blob([bytes.slice(0,20)])));
  await assert.rejects(readIndexedDiagram(new Blob([bytes.slice(0,-1)])),/范围|长度/);
  const length=new DataView(bytes.buffer).getUint32(12,true),index=JSON.parse(new TextDecoder().decode(bytes.slice(16,16+length)));
  index.steps[0].large.pose=999999;const encoded=new TextEncoder().encode(JSON.stringify(index)),head=bytes.slice(0,16);new DataView(head.buffer).setUint32(12,encoded.length,true);
  await assert.rejects(readIndexedDiagram(new Blob([head,encoded,bytes.slice(16+length)])),/引用/);
});

test('corrupt gzip checksum and forged inflated length reject before geometry is published',async()=>{
  const bytes=new Uint8Array(await (await writeIndexedDiagram(example())).arrayBuffer());
  const size=new DataView(bytes.buffer).getUint32(12,true),start=16+size;
  const directory=JSON.parse(new TextDecoder().decode(bytes.subarray(16,start)));
  const index=directory.steps[0].large.pose,chunk=directory.chunks[index];
  const damaged=bytes.slice();damaged[start+chunk.offset+chunk.size-8]^=1;
  const corrupted=await readIndexedDiagram(new Blob([damaged]));
  assert.throws(()=>corrupted.project.steps[0].pose,/完整性/);
  // A huge declared size must not cause a huge preallocation. Even with a
  // matching forged gzip trailer, the tiny actual payload fails validation.
  chunk.raw=0x7fffffff;
  const payload=bytes.slice(start);new DataView(payload.buffer).setUint32(chunk.offset+chunk.size-4,chunk.raw,true);
  const encoded=new TextEncoder().encode(JSON.stringify(directory)),head=bytes.slice(0,16);new DataView(head.buffer).setUint32(12,encoded.length,true);
  const forged=await readIndexedDiagram(new Blob([head,encoded,payload]));
  assert.throws(()=>forged.project.steps[0].pose,/完整性/);
});

test('library serialization forwards checked compressed JSON without constructing geometry objects',async()=>{
  const original=example(),read=await readIndexedDiagram(await writeIndexedDiagram(original),false,false);
  const before=read.stats().decoded;
  assert.deepEqual(JSON.parse(read.jsonText()),JSON.parse(JSON.stringify(original)));
  assert.equal(read.stats().decoded,before,'encoding must not visit any geometry getters');
  assert.equal(await read.jsonBlob().text(),read.jsonText());
});
