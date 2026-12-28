import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {savedCPModelSources,stepVariants} from '../../src/app/cpModelSources';
import {setPreferenceService} from '../../src/app/preferenceStorage';
import {newPrecreaseProject} from '../../src/app/precrease';
import {newBaseDesign} from '../../src/app/baseDesign';
import {HydrangeaLibrary,type UnitInput} from '../../src/app/hydrangeaLibrary';
import type {Doc} from '../../src/core/types';
import {createDiagramLibrary} from '../../src/app/diagramLibrary';
import {addDiagramBranch,appendDiagramStep,createDiagramProject} from '../../src/app/diagramProject';
import {projectFileKind} from '../../src/app/projectFileRouting';
import {blankDoc} from '../../src/app/state';
import {buildFold} from '../../src/core/geometry';
import {computeFlatFold} from '../../src/core/flatFold';
import {exportModelSnapshot} from '../../src/core/modelSnapshot';
import {emptyFoldedModelCollection,foldedModelCollectionReducer} from '../../src/app/foldedModelCollection';
import {exportModelCollection} from '../../src/app/modelCollectionFile';
import {cpModelFile} from '../../src/app/cpModelFiles';
import {blankPattern} from '../../src/app/pattern/model';
import {tessPreset} from '../../src/app/tessellation';
import {encodeCPComponents} from '../../src/app/cpComponentLibrary';
import {artworkTransferChunks} from '../../src/app/artworkImportTransfer';

const doc:Doc={name:'输入稿',paper:{width:100,height:100},segments:[{id:'a',assignment:'M',angle:-180,a:[0,0],b:[100,100]}]};
const signal=new AbortController().signal;
const source=(id:string)=>savedCPModelSources().find(s=>s.id===id)!;
test.afterEach(()=>setPreferenceService(undefined));

test('磁盘版工程没有 API 修订号，按真实导入 Worker 校验 v1 折痕与 v2 完整作品',async()=>{
  const previous=globalThis.Worker,previousMessage=globalThis.onmessage,previousPost=globalThis.postMessage;
  try{
    await import('../../src/workers/projectImport.worker');
    class LocalWorker {
      onmessage!:(event:{data:unknown})=>void;
      terminate(){}
      async postMessage(input:unknown){
        if(input instanceof File){
          try{this.onmessage({data:{kind:projectFileKind(input.name,JSON.parse(await input.text()))}});}
          catch(error){this.onmessage({data:{error:String(error)}});}
          return;
        }
        globalThis.postMessage=(data:unknown)=>this.onmessage({data:structuredClone(data)});
        const deliver:(event:MessageEvent)=>void=globalThis.onmessage!;
        deliver(new MessageEvent('message',{data:input}));
      }
    }
    globalThis.Worker=LocalWorker as unknown as typeof Worker;
    const read=(value:unknown)=>cpModelFile(new File([JSON.stringify(value)],'document.json'),signal);
    const first={format:'zhezhi-project',version:1,id:crypto.randomUUID(),updated:new Date().toISOString(),doc:blankDoc('原稿',100,100)};
    assert.equal((await read(first))[0].doc.name,'原稿');
    const artwork={format:'zhezhi-artwork',version:1,models:null,diagram:createDiagramProject(doc),simulation:null,construction:{tessellation:tessPreset('ring'),curve:null}};
    const second={...first,version:2,workspaceMode:'sim',artwork};
    assert.deepEqual((await read(second)).map(v=>v.doc.name),['原稿','输入稿','输入稿']);
    await assert.rejects(read({...second,workspaceMode:'unknown'}));
    await assert.rejects(read({...second,artwork:{...artwork,editor:doc}}));
    await assert.rejects(read({...second,artwork:{...artwork,models:{bad:true}}}));
    await assert.rejects(read({...first,version:3}));
    await assert.rejects(read({...first,doc:{...doc,segments:[{},{}]}}));
    await assert.rejects(read({...first,id:'invalid'}));
  }finally{
    globalThis.Worker=previous;globalThis.onmessage=previousMessage;globalThis.postMessage=previousPost;
  }
});

test('元件库备份直接取图保留分类，不写入本机库',async()=>{
  setPreferenceService({getItem(){assert.fail();},setItem(){assert.fail();}});
  const item={id:'a',name:'折花',category:'局部',revision:1,updated:new Date().toISOString(),doc};
  const backup=encodeCPComponents([item]);
  const [variant]=await cpModelFile(new File([backup],'元件.json'),signal);
  assert.equal(variant.name,'局部 · 折花');
  assert.equal(variant.doc.name,'折花');
  assert.equal(variant.doc.segments[0].assignment,'M');
});

// Exercise the real chunk receivers without a browser or any user data.
class ImportWorker {
  onmessage!:(event:{data:unknown})=>void;
  terminate(){}
  postMessage(input:{type?:string;storedText?:string}){
    if(input.type?.startsWith('continue-'))return;
    const kind=input.storedText?'diagram':'artwork';
    const value=input.storedText?JSON.parse(input.storedText).project:{
      preparation:{editorSignature:'fixture'},project:{editor:doc,models:{entries:[
        {id:'model1',name:'模型一',source:{doc:{...doc,name:'模型原稿'}}}
      ]}}
    };
    this.onmessage({data:kind==='diagram'?{type:'diagram-begin',saveBlob:new Blob(['{}'],{type:'application/json'})}:
      {type:'artwork-begin',savedArtwork:{revision:'r1',draft:false,upgraded:false,workspaceMode:'sim'}}});
    let index=0;
    for(const operations of artworkTransferChunks(value))this.onmessage({data:{type:kind+'-chunk',index:index++,operations:structuredClone(operations)}});
    this.onmessage({data:{type:kind+'-complete',chunks:index}});
  }
}

test('仅在选择工程后读取保存版，模型源稿与编辑稿独立',async t=>{
  const requests:string[]=[];
  t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    assert.equal(init.method,'GET');requests.push(url);
    return Response.json({projects:[{id:'one',name:'工程一',segments:1,workspaceMode:'sim'}]});
  });
  const {items}=await source('projects').list(signal);
  assert.deepEqual(requests,['/api/projects']);
  const previous=globalThis.Worker;
  try{
    globalThis.Worker=ImportWorker as unknown as typeof Worker;
    const variants=await items[0].load(signal);
    assert.deepEqual(variants.map(v=>v.doc.name),['输入稿','模型原稿']);
    assert.equal(requests[1],'/api/projects/one?draft=0');
  }finally{globalThis.Worker=previous;}
});

test('折序显示初始及步骤后状态，绕过较新草稿，不更新打开记录',async()=>{
  const records=new Map<string,string>();
  const getItem=(key:string)=>records.get(key)??null;
  const library=createDiagramLibrary({getItem,setItem(key,value){records.set(key,value);}});
  const project=createDiagramProject(doc);
  project.steps[0].title='对折';
  project.states[1].doc.name='已保存的步骤';
  const entry=library.save(project,{kind:'saved'});
  project.states[1].doc.name='未保存';
  library.save(project,{id:entry.id,kind:'draft'});
  library.save(project,{kind:'draft'});
  setPreferenceService({getItem,setItem(){assert.fail();}});
  const {items}=await source('diagram').list(signal);
  assert.equal(items.length,1);
  const previous=globalThis.Worker;
  try{
    globalThis.Worker=ImportWorker as unknown as typeof Worker;
    const variants=await items[0].load(signal);
    assert.deepEqual(variants.map(v=>v.doc.name),['输入稿','已保存的步骤']);
    assert.match(variants[1].name,/第 1 步后.*对折/);
  }finally{globalThis.Worker=previous;}
});

test('七类保存来源按需读取，预折仅取输入图，取消后不再读取',async()=>{
  const plan=newPrecreaseProject(doc);
  const raw=JSON.stringify({version:1,entries:[{project:plan,revision:1,updated:'2026-12-01'}]});
  let reads=0;
  setPreferenceService({getItem(key){reads++;assert.equal(key,'zhezhi.precrease-library.v1');return raw;},setItem(){assert.fail();}});
  assert.equal(new Set(savedCPModelSources().map(s=>s.id)).size,7);
  const cancelled=AbortSignal.abort();
  await assert.rejects(source('precrease').list(cancelled),{name:'AbortError'});
  assert.equal(reads,0);
  const {items}=await source('precrease').list(signal);
  assert.equal(items.length,1);
  await assert.rejects(items[0].load(cancelled),{name:'AbortError'});
  assert.equal(reads,1);
  assert.deepEqual((await items[0].load(signal))[0].doc,doc);
});

test('紫阳花单元继承上级分类，作品仅从自身快照读取子单元',async()=>{
  const records=new Map<string,string>();
  const store={async getItemAsync(key:string){return records.get(key)??null;},
    async compareAndSetAsync(key:string,previous:string|null,next:string){assert.equal(records.get(key)??null,previous);records.set(key,next);return true;}};
  const units=new HydrangeaLibrary(store),works=new HydrangeaLibrary(store,'work');
  const base:UnitInput={cp:doc,name:'花瓣',depth:1,family:'花',notes:'',side:'both'};
  await units.createCategory('春季');
  const [root]=await units.save({...base,category:'春季'});
  await units.save({...base,name:'花心',parentId:root.id,depth:2,relation:'expand'});
  await works.save({...base,name:'整花',work:{author:'作者',units:[root]}});
  const backup=new File([[...records.values()].find(text=>text.includes('zhezhi.hydrangea-works'))!],'作品备份.json');
  const imported=await cpModelFile(backup,signal);
  assert.deepEqual(imported.map(v=>v.doc.name),['整花','花瓣']);
  setPreferenceService({getItem(key){return records.get(key)??null;},setItem(){assert.fail();}});
  const {items}=await source('hydrangea-unit').list(signal);
  assert.match(items.find(item=>item.name==='花心')!.detail!,/春季.*2 层.*花瓣.*结构扩充/);
  const [work]=(await source('hydrangea-work').list(signal)).items;
  records.clear();
  const variants=await work.load(signal);
  assert.equal(variants.length,2);
  assert.deepEqual(variants[1].doc,root.cp);
});

test('折序分支和重复使用同一附图时，全部 CP 变体都有不同标识',()=>{
  const two=appendDiagramStep(createDiagramProject(doc));
  const fork=addDiagramBranch(two,two.steps[0].id);
  const figure=createDiagramProject(doc);
  fork.steps[0].processFigures=[figure,structuredClone(figure)];
  const variants=stepVariants(fork);
  assert.equal(variants.length,8);
  assert.equal(new Set(variants.map(v=>v.id)).size,8);
  assert.equal(new Set(variants.map(v=>v.name)).size,8);
});

test('文件只取通过存档校验的方案 CP，拒绝缺纸边的方案与取消的读取',async()=>{
  const cp={...doc,schemaVersion:2,segments:[...doc.segments,{id:'b',assignment:'B',a:[0,0],b:[0,100],angle:null}]};
  const item={format:'zhezhi-pattern-solution',version:1,id:crypto.randomUUID(),name:'花形',source:blankPattern(),
    mesh:{vertices:[[0,0],[1,0],[0,1]],faces:[[0,1,2]]},front:[],cp};
  const file=new File([JSON.stringify(item)],'花形.json');
  assert.deepEqual((await cpModelFile(file,signal))[0].doc,cp);
  // Rust's serde_json preserves the original number representation in
  // Record.item. A JS round trip would change 100.0 into 100.
  const text=JSON.stringify(item).replace('"width":100','"width":100.0');
  const updated=new Date().toISOString();
  const revision=createHash('sha256').update('['+text+',"'+updated+'",false,0]').digest('hex');
  const stored='{"item":'+text+',"updated":"'+updated+'","archived":false,"generation":0,"revision":"'+revision+'"}';
  const read=(value:string)=>cpModelFile(new File([value],'花形.solution.json'),signal);
  assert.deepEqual((await read(stored))[0].doc,cp);
  await assert.rejects(read(stored.replace('"generation":0','"generation":1')),/校验/);
  await assert.rejects(read(stored.replace('"archived":false','"archived":0')));
  const summary={id:item.id,name:item.name,method:item.source.fold.method,updated,archived:false,revision,faces:1,segments:cp.segments.length};
  assert.deepEqual((await read(JSON.stringify({summary,item})))[0].doc,cp);
  await assert.rejects(read(JSON.stringify({summary:{...summary,segments:42},item})),/摘要/);
  await assert.rejects(cpModelFile(new File([JSON.stringify({...item,cp:doc})],'坏方案.json'),signal),/纸边/);
  await assert.rejects(cpModelFile(file,AbortSignal.abort()),{name:'AbortError'});
});

test('单模型和模型集从真实导出数据取各自源 CP，损坏模型不能降级为编辑稿',async()=>{
  const editor=blankDoc('编辑稿',250,250),sourceDoc=blankDoc('模型源稿',120,120);
  const result=computeFlatFold(sourceDoc);
  const models=foldedModelCollectionReducer(emptyFoldedModelCollection(),{type:'add',id:'1',name:'折起模型',
    source:{doc:sourceDoc,graph:buildFold(sourceDoc).graph},result});
  const single=exportModelSnapshot(sourceDoc,result),collection=exportModelCollection(editor,models);
  const read=(text:string)=>cpModelFile(new File([text],'模型.json'),signal);
  const previous=globalThis.Worker;
  class RouteWorker {
    onmessage!:(event:{data:unknown})=>void;
    terminate(){}
    async postMessage(file:File){this.onmessage({data:{kind:projectFileKind(file.name,JSON.parse(await file.text()))}});}
  }
  try{
    globalThis.Worker=RouteWorker as unknown as typeof Worker;
    assert.deepEqual((await read(single)).map(v=>v.doc),[sourceDoc]);
    assert.deepEqual((await read(collection)).map(v=>v.doc),[editor,sourceDoc]);
    const invalid=JSON.parse(collection);
    invalid.models[0].snapshot.model.basis.edges[0]=[999,998];
    await assert.rejects(read(JSON.stringify(invalid)),/拓扑/);
  }finally{globalThis.Worker=previous;}
});

test('基础形列出保存版，跳过纯草稿和损坏快照，未选择时不计算',async()=>{
  const project=newBaseDesign('tree');
  const entries=[JSON.stringify({...project,name:'已保存'}),null,'{'].map((saved,i)=>({
    id:String(i),revision:'a',updated:'2026-12-01',project:{...project,name:'草稿'},saved
  }));
  setPreferenceService({getItem(){return JSON.stringify({version:1,entries});},setItem(){assert.fail();}});
  const {items,notice}=await source('design').list(signal);
  assert.deepEqual(items.map(item=>item.name),['已保存']);
  assert.match(notice!,/1 条保存记录无法读取/);
});

test('等待库读取期间取消会丢弃回包，损坏的记录单独报错',async()=>{
  const controller=new AbortController();
  setPreferenceService({getItem(){return '{';},setItem(){assert.fail();},async getItemAsync(){controller.abort();return null;}});
  await assert.rejects(source('precrease').list(controller.signal),{name:'AbortError'});
  setPreferenceService({getItem(){return '{';},setItem(){assert.fail();}});
  await assert.rejects(source('precrease').list(signal),SyntaxError);
});
