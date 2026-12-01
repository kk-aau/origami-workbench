import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startDiagramProjectImport,exportDesktopDiagramFile,type DiagramProjectImportReply,type DiagramProjectImportInput,type DiagramProjectImportRequest} from '../../src/app/diagramProjectImportTask';
import {createDiagramProject,exportDiagramProject,importDiagramProject,adoptDiagramPose,type DiagramProject} from '../../src/app/diagramProject';
import {blankDoc} from '../../src/app/state';
import {artworkTransferChunks,type ArtworkTransferOperation} from '../../src/app/artworkImportTransfer';
import {createDiagramProjectSaveBlob,getDiagramProjectSaveBlob,originalDiagramFileNames} from '../../src/app/diagramProjectTransport';
import {normalizeDiagramProjectCP} from '../../src/app/diagramCP';
import {prepareExistingCreases} from '../../src/app/diagramProjectPreparation';
import {computeFlatFold} from '../../src/core/flatFold';
import {encodePreparedDiagramFile} from '../../src/app/diagramPreparedFile';
import {writeIndexedDiagram,readIndexedDiagram,INDEXED_DIAGRAM_MIME} from '../../src/app/diagramIndexedFile';

function harness(onPreview?:(preview:{stepId:string;svg:string})=>void){
  let terminated=0,sent:unknown;const posted:unknown[]=[];
  const worker={onmessage:null as ((event:{data:DiagramProjectImportReply})=>void)|null,onerror:null as ((event:{message:string})=>void)|null,onmessageerror:null as (()=>void)|null,
    postMessage(value:unknown){sent=value;posted.push(value);},terminate(){terminated++;}};
  const file=new File(['not parsed on the main thread'],'large.diagram.json'),progress:string[]=[];
  // Confirm that starting the task never reads the file on this thread.
  file.text=()=>{throw Error('main-thread read');};
  const task=startDiagramProjectImport(file,message=>progress.push(message),()=>worker as unknown as Worker,onPreview);
  return {file,worker,task,progress,posted,get sent(){return sent;},get terminated(){return terminated;}};
}

test('file saving returns immutable bytes without copying the whole JSON string into the UI',async()=>{
  const previous=globalThis.Worker,project=createDiagramProject(blankDoc('保存传输',100,100));
  const content=new Blob([exportDiagramProject(project)],{type:'application/json'}),progress:string[]=[];let terminated=0;
  class SaveWorker {
    onmessage:((event:{data:unknown})=>void)|null=null;
    postMessage(){queueMicrotask(()=>{this.onmessage?.({data:{type:'progress',message:'正在编码…'}});this.onmessage?.({data:{type:'diagram-file',blob:content}});});}
    terminate(){terminated++;}
  }
  globalThis.Worker=SaveWorker as unknown as typeof Worker;
  try{
    const result=await exportDesktopDiagramFile(project,undefined,message=>progress.push(message));
    assert.equal(result,content);assert.equal(importDiagramProject(await result.text()).name,project.name);
    assert.equal(terminated,1);assert.ok(progress.includes('正在编码…'));
  }finally{globalThis.Worker=previous;}
});
test('early preview remains display-only and queued previews are ignored after cancellation',async()=>{
  const previews:unknown[]=[],h=harness(preview=>previews.push(preview));let published=false;
  h.task.promise.then(()=>{published=true;},()=>{});
  const preview={type:'preview' as const,stepId:'current',svg:'<svg xmlns="http://www.w3.org/2000/svg"/>'};
  h.worker.onmessage!({data:preview});await Promise.resolve();
  assert.equal(previews.length,1);assert.equal(published,false);assert.equal(h.terminated,0);
  h.task.cancel();h.worker.onmessage!({data:preview});
  await assert.rejects(h.task.promise,{name:'AbortError'});assert.equal(previews.length,1);assert.equal(published,false);
});
function deliver(h:ReturnType<typeof harness>,project:DiagramProject){
  h.worker.onmessage!({data:{type:'diagram-begin',saveBlob:createDiagramProjectSaveBlob(project)}});let index=0;
  for(const operations of artworkTransferChunks(project))h.worker.onmessage!({data:{type:'diagram-chunk',index:index++,operations:structuredClone(operations)}});
  return ()=>h.worker.onmessage!({data:{type:'diagram-complete',chunks:index}});
}

test('indexed import cancellation and duplicate replies never replace the current project',async()=>{
  const project=createDiagramProject(blankDoc('分块取消',100,100));
  const reply:DiagramProjectImportReply={type:'diagram-indexed',file:await writeIndexedDiagram(project),saveBlob:createDiagramProjectSaveBlob(project)};
  for(const cancel of [true,false]){
    const h=harness(),rejected=assert.rejects(h.task.promise,cancel?{name:'AbortError'}:/重复/);
    h.worker.onmessage!({data:reply});
    if(cancel)h.task.cancel();else h.worker.onmessage!({data:reply});
    await rejected;await new Promise(resolve=>setImmediate(resolve));assert.equal(h.terminated,1);
  }
  const h=harness();h.worker.onmessage!({data:{...reply,saveBlob:undefined}});
  assert.deepEqual(JSON.parse(JSON.stringify(await h.task.promise)),JSON.parse(JSON.stringify(project)));
});
test('passes only the file handle and reports preparation before delivering the project',async()=>{
  const h=harness(),project=createDiagramProject(blankDoc('新工程',100,100));
  assert.equal(h.sent,h.file);
  h.worker.onmessage!({data:{type:'progress',message:'正在整理折痕和步骤…'}});
  assert.deepEqual(h.progress,['正在整理折痕和步骤…']);assert.equal(h.terminated,0);
  const complete=deliver(h,project);assert.equal(h.terminated,0);complete();
  const received=await h.task.promise;assert.deepEqual(received,project);assert.equal(h.terminated,1);
  assert.notEqual(received,project);assert.ok(getDiagramProjectSaveBlob(received));assert.equal(getDiagramProjectSaveBlob(project),undefined);
  assert.equal(getDiagramProjectSaveBlob(structuredClone(received)),undefined);
  assert.ok(h.posted.slice(1).every(value=>(value as {type?:string}).type==='continue-diagram'));
});
test('cancel terminates synchronous work and ignores a queued result',async()=>{
  const h=harness(),rejected=assert.rejects(h.task.promise,{name:'AbortError'});
  h.task.cancel();h.task.cancel();
  deliver(h,createDiagramProject(blankDoc('旧结果',100,100)))();
  h.worker.onmessage!({data:{type:'progress',message:'旧进度'}});
  await rejected;assert.equal(h.terminated,1);assert.deepEqual(h.progress,[]);
});
test('invalid files and worker transport failures reject without a replacement project',async()=>{
  for(const kind of ['validation','thread','transport'] as const){
    const h=harness(),rejected=assert.rejects(h.task.promise);
    if(kind==='validation')h.worker.onmessage!({data:{type:'error',message:'折序工程不是有效 JSON。'}});
    else if(kind==='thread')h.worker.onerror!({message:'worker failed'});
    else h.worker.onmessageerror!();
    await rejected;assert.equal(h.terminated,1);
  }
});
test('a file dispatch failure releases the worker',async()=>{
  let terminated=0;
  const worker={postMessage(){throw Error('dispatch failed');},terminate(){terminated++;}};
  const task=startDiagramProjectImport(new File(['{}'],'bad.json'),undefined,()=>worker as unknown as Worker);
  await assert.rejects(task.promise,/dispatch failed/);assert.equal(terminated,1);
});

test('worker creation errors are returned through the unchanged promise API',async()=>{
  const task=startDiagramProjectImport(new File(['{}'],'failed.json'),undefined,()=>{throw Error('creation failed');});
  await assert.rejects(task.promise,/creation failed/);task.cancel();
});

test('a partially received project remains unpublished and cancellation ignores every queued chunk',async()=>{
  const h=harness(),project=createDiagramProject(blankDoc('完整准备',100,100));
  h.worker.onmessage!({data:{type:'diagram-begin',saveBlob:createDiagramProjectSaveBlob(project)}});
  h.worker.onmessage!({data:{type:'diagram-chunk',index:0,operations:[{kind:'object',path:[],count:7}]}});
  assert.equal(h.terminated,0);assert.equal(getDiagramProjectSaveBlob(project),undefined);
  h.task.cancel();await assert.rejects(h.task.promise,{name:'AbortError'});
  h.worker.onmessage!({data:{type:'diagram-complete',chunks:1}});assert.equal(h.terminated,1);
});

test('duplicate, skipped, truncated, malformed and whole-project shortcut messages reject before publishing',async()=>{
  const project=createDiagramProject(blankDoc('旧工程',100,100)),begin:DiagramProjectImportReply={type:'diagram-begin',saveBlob:createDiagramProjectSaveBlob(project)};
  const incomplete:ArtworkTransferOperation[]=[{kind:'object',path:[],count:1}];
  const cases:unknown[][]=[
    [{type:'result',project}],
    [{type:'diagram-begin',saveBlob:{size:10,type:'application/json'}}],
    [begin,begin],
    [{type:'diagram-chunk',index:0,operations:incomplete}],
    [begin,{type:'diagram-chunk',index:1,operations:incomplete}],
    [begin,{type:'diagram-chunk',index:0,operations:incomplete},{type:'diagram-complete',chunks:1}],
    [begin,{type:'diagram-complete',chunks:0}],
    [begin,{type:'diagram-chunk',index:0,operations:[{kind:'set',path:[],value:{format:'zhezhi-diagram',version:1}}]},{type:'diagram-complete',chunks:1}],
    [begin,{type:'diagram-chunk',index:0,operations:[{kind:'set',path:[],value:project}]},{type:'diagram-complete',chunks:2}],
    [begin,{type:'diagram-chunk',index:0,operations:[{kind:'array',path:[],length:2},{kind:'items',path:[],offset:1,values:[1]}]}],
  ];
  for(const replies of cases){
    const h=harness(),rejected=assert.rejects(h.task.promise);
    for(const data of replies)h.worker.onmessage!({data:data as DiagramProjectImportReply});
    await rejected;assert.equal(h.terminated,1);
  }
});

test('an ACK dispatch failure rejects and releases a partially prepared import',async()=>{
  const h=harness(),project=createDiagramProject(blankDoc('确认失败',100,100));
  h.worker.postMessage=()=>{throw Error('ACK failed');};
  h.worker.onmessage!({data:{type:'diagram-begin',saveBlob:createDiagramProjectSaveBlob(project)}});
  await assert.rejects(h.task.promise,/ACK failed/);assert.equal(h.terminated,1);
});

test('actual file and stored-document Workers restore saved models and metadata without rewriting their views',async()=>{
  const doc=blankDoc('完整折序',100,100);doc.segments.push({id:'fold',a:[50,0],b:[50,100],assignment:'V',angle:180});
  doc.metadata=JSON.parse('{"__proto__":{"data":true},"nested":{"encoded":"'+('保留😀'.repeat(30000))+'"}}');
  let project=createDiagramProject(doc);project=adoptDiagramPose(project,project.activeStepId,project.states[0].id,computeFlatFold(doc));
  project.steps[0].pose!.view!.rotation=37;project.steps[0].pose!.view!.side='back';
  const text=exportDiagramProject(project),expected=JSON.parse(text);
  const scope=globalThis as any,oldSelf=scope.self,oldMessage=scope.onmessage,oldPost=scope.postMessage;
  scope.self=scope;
  try{
    await import('../../src/workers/diagramProjectImport.worker');
    const handle=scope.onmessage as (event:{data:DiagramProjectImportRequest})=>Promise<void>;
    for(const mode of ['file','stored'] as const){
      const delivered:DiagramProjectImportReply[]=[],worker={onmessage:null as ((event:{data:DiagramProjectImportReply})=>void)|null,onerror:null as ((event:{message:string})=>void)|null,onmessageerror:null,terminated:0,acks:0,
        postMessage(data:DiagramProjectImportRequest){if('type' in data&&data.type==='continue-diagram')this.acks++;queueMicrotask(()=>{void handle({data}).catch(error=>this.onerror?.({message:String(error)}));});},terminate(){this.terminated++;}};
      scope.postMessage=(reply:DiagramProjectImportReply)=>{const data=structuredClone(reply);delivered.push(data);queueMicrotask(()=>worker.onmessage?.({data}));};
      const input:DiagramProjectImportInput=mode==='file'?new File([text],'complete.diagram.json'):{storedText:JSON.stringify({format:'zhezhi-diagram-library-document',version:1,project:JSON.parse(text),thumbnail:null})};
      const task=startDiagramProjectImport(input,undefined,()=>worker as unknown as Worker),received=await task.promise;
      assert.deepEqual(received,mode==='file'?{...expected,name:'complete'}:expected);
      assert.equal(originalDiagramFileNames.get(received),mode==='file'?expected.name:undefined);
      assert.equal(worker.terminated,1);
      const chunks=delivered.filter(reply=>reply.type==='diagram-chunk');assert.ok(chunks.length>2);
      assert.equal(worker.acks,chunks.length+1);assert.equal(delivered.some(reply=>(reply as {type:string}).type==='result'),false);
      assert.deepEqual(JSON.parse(await getDiagramProjectSaveBlob(received)!.text()),JSON.parse(JSON.stringify(received)));
      assert.equal(({} as {data?:boolean}).data,undefined);assert.equal(Object.hasOwn(received.states[0].doc.metadata!,'__proto__'),true);
      assert.equal(received.steps[0].pose!.view!.rotation,37);assert.equal(received.steps[0].pose!.view!.side,'back');
    }
    for(const storedText of ['{bad',JSON.stringify({format:'zhezhi-diagram-library-document',version:1,project:JSON.parse(text),thumbnail:'x'.repeat(120001)})]){
      const replies:DiagramProjectImportReply[]=[];scope.postMessage=(reply:DiagramProjectImportReply)=>replies.push(reply);
      await handle({data:{storedText}});assert.equal(replies.at(-1)?.type,'error');assert.equal(replies.some(reply=>reply.type==='diagram-begin'),false);
    }
    const invalid=JSON.parse(text);invalid.states.at(-1).doc.paper.width=-1;
    const invalidReplies:DiagramProjectImportReply[]=[];scope.postMessage=(reply:DiagramProjectImportReply)=>invalidReplies.push(reply);
    await handle({data:new File([JSON.stringify(invalid)],'invalid.diagram.json')});
    assert.equal(invalidReplies.at(-1)?.type,'error');assert.equal(invalidReplies.some(reply=>reply.type==='diagram-begin'),false,'late invalid CP still fails before any replacement data');
    const held:DiagramProjectImportReply[]=[];scope.postMessage=(reply:DiagramProjectImportReply)=>held.push(reply);
    const pending=handle({data:new File([text],'ack.diagram.json')}),turn=()=>new Promise<void>(resolve=>setImmediate(resolve));
    await turn();assert.equal(held.at(-1)?.type,'diagram-begin');assert.equal(held.filter(reply=>reply.type==='diagram-chunk').length,0);
    await turn();assert.equal(held.filter(reply=>reply.type==='diagram-chunk').length,0,'Worker cannot send geometry before the header ACK');
    await handle({data:{type:'continue-diagram'}});await turn();
    assert.equal(held.filter(reply=>reply.type==='diagram-chunk').length,1);
    await turn();assert.equal(held.filter(reply=>reply.type==='diagram-chunk').length,1,'only one bounded geometry batch can be queued');
    while(held.at(-1)?.type!=='diagram-complete'){await handle({data:{type:'continue-diagram'}});await turn();}
    await pending;
    const encoded=await encodePreparedDiagramFile(project),exportReplies:any[]=[];
    scope.postMessage=(reply:unknown)=>exportReplies.push(reply);
    await handle({data:{type:'export-diagram-file',project:structuredClone(project)}});
    const file=exportReplies.at(-1);assert.equal(file.type,'diagram-file');assert.ok(file.blob instanceof Blob);assert.equal('text' in file,false);
    assert.equal(await file.blob.text(),encoded.text,'Blob transfer preserves every byte of the complete portable encoding');
    exportReplies.length=0;
    await handle({data:{type:'export-diagram-file',project:structuredClone(project),indexed:true}});
    const binary=exportReplies.at(-1);assert.equal(binary.blob.type,INDEXED_DIAGRAM_MIME);
    const opened=await readIndexedDiagram(binary.blob),portable=JSON.parse(encoded.text);
    delete portable.spatialContactSolutions;
    assert.deepEqual(JSON.parse(JSON.stringify(opened.project)),portable);
    // No native receipt exists in this Worker test. A foreign binary must run
    // the ordinary validator and cannot trust a field from the container.
    const replies:DiagramProjectImportReply[]=[],worker={onmessage:null as ((event:{data:DiagramProjectImportReply})=>void)|null,postMessage(data:DiagramProjectImportRequest){queueMicrotask(()=>void handle({data}));},terminate(){}};
    scope.postMessage=(data:DiagramProjectImportReply)=>{replies.push(data);queueMicrotask(()=>worker.onmessage?.({data}));};
    const task=startDiagramProjectImport(new File([binary.blob],'binary.zds'),undefined,()=>worker as unknown as Worker);
    const imported=await task.promise;
    assert.equal(imported.name,'binary');assert.equal(imported.steps[0].pose!.view!.rotation,37);
    const completed=replies.find(r=>r.type==='diagram-complete'||r.type==='diagram-indexed');
    assert.ok(completed&&'timings' in completed&&completed.timings?.some(t=>t.stage==='校验并恢复分块图示'));
    assert.equal(completed.timings?.some(t=>t.stage==='解析 JSON'),false,'foreign indexed input is validated without a second full geometry bank');
    assert.equal(completed.timings?.some(t=>t.stage==='恢复姿态和纸层'),false);
  }finally{scope.self=oldSelf;scope.onmessage=oldMessage;scope.postMessage=oldPost;}
});
