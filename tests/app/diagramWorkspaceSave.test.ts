import assert from 'node:assert/strict';
import {test} from 'node:test';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,updateDiagramStep,type DiagramProject} from '../../src/app/diagramProject';
import {createDiagramLibrary} from '../../src/app/diagramLibrary';
import {runDiagramLibraryBackgroundSave} from '../../src/app/diagramLibraryBackgroundSave';
import {saveDiagramLibrarySnapshot,withDiagramCaptions,diagramHasUnsavedChanges,type DiagramSaveSession,type DiagramSaveReceipt} from '../../src/app/diagramWorkspaceSave';
import {saveDiagramFileSnapshot} from '../../src/app/diagramWorkspaceFileSave';
import {beginDiagramInsertion} from '../../src/app/diagramInsertion';
import {writeIndexedDiagram,readIndexedDiagram} from '../../src/app/diagramIndexedFile';

function gate(){
  let release!:()=>void;
  const ready=new Promise<void>(resolve=>{release=resolve;});
  return {ready,release};
}
function fixture(){
  const data=new Map<string,string>();
  const store={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>data.set(key,value)};
  const wait=gate(),initial=createDiagramProject(blankDoc('文档库',100,100));
  const state:ReturnType<DiagramSaveSession['read']>={id:null,project:initial,saved:null,checkpoint:initial,pending:null,conflict:null};
  let generation=1,writes=0;
  const receipts:DiagramSaveReceipt[]=[];
  const library=createDiagramLibrary(store,{backgroundSave:async request=>{
    if(++writes===1)await wait.ready;
    return runDiagramLibraryBackgroundSave(request,store);
  }});
  const session:DiagramSaveSession={library,isCurrent:()=>generation===1,read:()=>state,accept:receipt=>{
    receipts.push(receipt);state.id=receipt.id;state.checkpoint=receipt.snapshot;
    if(receipt.renamed)state.project=receipt.renamed;
  }};
  return {initial,state,session,library,wait,receipts,switchDrawing(){generation++;},reopen:()=>createDiagramLibrary(store),get writes(){return writes;}};
}
const title=(project:DiagramProject,text:string)=>updateDiagramStep(project,project.activeStepId,{title:text});

test('手动保存只确认发起时的快照，新的标题仍为未保存，原生关闭依据绑定文件判断',async()=>{
  const f=fixture();
  const saving=saveDiagramLibrarySnapshot(f.session,{kind:'saved'});
  assert.equal(f.receipts.length,0);
  assert.ok(f.library.hasPendingSave());
  f.state.pending={stepId:f.initial.activeStepId,title:'  后续标题  '};
  f.wait.release();
  const result=await saving;
  assert.equal(result.status,'saved');
  assert.equal(result.receipt.unchanged,false);
  const current=withDiagramCaptions(f.state.project,f.state.pending),saved=result.receipt.snapshot;
  assert.equal(saved,f.initial);
  assert.equal(f.reopen().load(result.receipt.id,'saved').steps[0].title,f.initial.steps[0].title);
  assert.equal(current.steps[0].title,'后续标题');
  assert.equal(diagramHasUnsavedChanges(current,saved,false),true);
  assert.equal(diagramHasUnsavedChanges(current,current,true),true);
  assert.equal(diagramHasUnsavedChanges(current,current,false,'bound',saved),true);
  assert.equal(diagramHasUnsavedChanges(current,null,true,'bound',current),false);
  f.state.saved=saved;f.state.pending=null;
  assert.equal((await saveDiagramLibrarySnapshot(f.session,{kind:'saved'})).status,'unchanged');
  assert.equal(f.writes,1);
});

test('离开前暂存和空闲暂存都会补写保存期间编辑的标题，首次保存复用同一文档 ID',async()=>{
  for(const idle of [true,false]){
    const f=fixture();
    const saving=saveDiagramLibrarySnapshot(f.session,{kind:'draft',idle,snapshot:idle?f.initial:undefined});
    f.state.pending={stepId:f.initial.activeStepId,title:'尚未失焦',description:'第二次写入'};
    f.wait.release();
    const result=await saving;
    assert.equal(result.status,'saved');
    assert.equal(f.receipts.length,2);
    const id=f.receipts[0].id;
    assert.equal(f.receipts[1].id,id);
    const reopened=f.reopen().load(id);
    assert.equal(reopened.steps[0].title,'尚未失焦');
    assert.equal(reopened.steps[0].description,'第二次写入');
    assert.equal(f.reopen().read().documents.length,1);
  }
});

test('首个回执尚未返回又请求保存，不会创建两份绘图',async()=>{
  const f=fixture();
  const first=saveDiagramLibrarySnapshot(f.session,{kind:'draft',snapshot:f.initial});
  f.state.project=title(f.initial,'手动保存');
  const second=saveDiagramLibrarySnapshot(f.session,{kind:'saved'});
  f.wait.release();
  assert.equal((await first).status,'saved');
  const result=await second;
  assert.equal(result.status,'saved');
  assert.equal(f.receipts[0].id,result.receipt.id);
  assert.equal(f.reopen().read().documents.length,1);
  assert.equal(f.reopen().load(result.receipt.id,'saved').steps[0].title,'手动保存');
});

test('保存中换工程，旧成功或失败都不得成为当前绘图的回执，等待旧 ID 的请求停止',async()=>{
  for(const fail of [false,true]){
    const f=fixture();
    if(fail)f.session.library={...f.library,saveAsync:async()=>{await f.wait.ready;throw Error('旧文件失败');}};
    const first=saveDiagramLibrarySnapshot(f.session,{kind:'saved'});
    const second=saveDiagramLibrarySnapshot(f.session,{kind:'draft'});
    f.switchDrawing();f.wait.release();
    assert.equal((await first).status,'obsolete');
    assert.equal((await second).status,'obsolete');
    assert.equal(f.receipts.length,0);
    assert.equal(f.writes,fail?0:1);
  }
});

test('其他窗口抢先保存产生真实冲突，原版本保留，另存副本保留等待期间的新修改',async()=>{
  const f=fixture();
  const entry=f.library.save(f.initial,{kind:'saved'});
  f.state.id=entry.id;f.state.project=title(f.library.load(entry.id),'我的版本');
  const other=f.reopen(),theirs=title(other.load(entry.id),'对方版本');
  const saving=saveDiagramLibrarySnapshot(f.session,{kind:'saved'});
  other.save(theirs,{kind:'saved',id:entry.id});
  f.wait.release();
  const conflict=await saving;
  assert.equal(conflict.status,'failed');
  assert.equal(conflict.conflict,true);
  assert.equal(f.receipts.length,0);
  f.state.conflict='并发修改';
  assert.equal((await saveDiagramLibrarySnapshot(f.session,{kind:'saved'})).status,'blocked');
  const copyGate=gate(),start=gate();
  f.session.library={...f.library,saveAsync:async(...args)=>{start.release();await copyGate.ready;return f.library.saveAsync(...args);}};
  const copy=saveDiagramLibrarySnapshot(f.session,{kind:'copy'});
  await start.ready;f.state.project=title(f.state.project,'继续修改');copyGate.release();
  const result=await copy;
  assert.equal(result.status,'saved');
  assert.notEqual(result.receipt.id,entry.id);
  assert.equal(f.state.project.steps[0].title,'继续修改');
  assert.equal(f.state.project.name,'文档库（副本）');
  assert.equal(result.receipt.unchanged,false);
  assert.equal(f.reopen().load(entry.id,'saved').steps[0].title,'对方版本');
  assert.equal(f.reopen().load(result.receipt.id,'saved').steps[0].title,'我的版本');
});

function fileSession(){
  const snapshot=createDiagramProject(blankDoc('原始工程',100,100));
  return {isCurrent:()=>true,snapshot,diskSnapshot:null,source:null,
    prepare:(value:DiagramProject)=>writeIndexedDiagram(value),progress:()=>{},writeProgress:()=>{}};
}
type Writer=NonNullable<Parameters<typeof saveDiagramFileSnapshot>[2]>;
const noWrite:Writer={saveProjectFile:async()=>assert.fail('不应写回原文件'),saveNamedDiagram:async()=>assert.fail('不应另存')};

test('文件另存以宿主确认后的名称和字节为准，原文件未改时走校验，插入草稿导出不重绑',async()=>{
  const session=fileSession();
  const writer:Writer={...noWrite,saveNamedDiagram:async(_,encode)=>{
    await encode('副本.zds');
    return {status:'saved',path:'D:/副本.zds',binding:'new'};
  }};
  const saved=await saveDiagramFileSnapshot(session,'save-as',writer);
  assert.equal(saved.status,'saved');
  assert.equal(saved.binding,'new');
  assert.equal((await readIndexedDiagram(saved.source)).project.name,'副本');
  assert.equal(session.snapshot.name,'原始工程');
  const bound={...session,snapshot:saved.snapshot,diskSnapshot:saved.snapshot,binding:saved.binding,source:saved.source};
  const result=await saveDiagramFileSnapshot({...bound,verify:async binding=>{assert.equal(binding,'new');return saved.path;}},'save',noWrite);
  assert.deepEqual(result,{status:'verified',path:saved.path});
  const draft=beginDiagramInsertion(saved.snapshot,saved.snapshot.activeStepId);
  const exported=await saveDiagramFileSnapshot({...bound,snapshot:draft},'insertion-draft',writer);
  assert.deepEqual(exported,{status:'exported',path:saved.path});
});

test('取消、浏览器下载、真实写入失败和回执前切换都不发布文件绑定',async()=>{
  const session=fileSession();
  for(const status of ['cancelled','browser'] as const){
    const result=await saveDiagramFileSnapshot(session,'save-as',{...noWrite,saveNamedDiagram:async()=>({status})});
    assert.deepEqual(result,{status});
  }
  const bound={...session,binding:'原始工程'};
  await assert.rejects(saveDiagramFileSnapshot(bound,'save',{...noWrite,saveProjectFile:async()=>{throw Error('磁盘写入失败');}}),/磁盘写入失败/);
  let current=true;
  const result=await saveDiagramFileSnapshot({...bound,isCurrent:()=>current},'save',{...noWrite,saveProjectFile:async(_,name,binding)=>{
    assert.equal(binding,bound.binding);current=false;
    return {status:'saved',path:name,binding};
  }});
  assert.equal(result.status,'obsolete');
});
