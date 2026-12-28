import assert from 'node:assert/strict';
import test from 'node:test';
import {decodeArtworkArchive,encodeArtworkArchive} from '../../src/app/artworkArchive';
import {prepareArtworkImport} from '../../src/app/artworkImportPreparation';
import {artworkTransferChunks,createArtworkTransferReceiver} from '../../src/app/artworkImportTransfer';
import {exportArtworkProject,prepareArtworkProject,type ArtworkProject} from '../../src/app/artworkProject';
import {createArtworkRecoveryStore} from '../../src/app/artworkRecovery';
import {artworkSerializationInput,createArtworkSerializer} from '../../src/app/artworkSerialization';
import {newBaseDesign} from '../../src/app/baseDesign';
import {emptyFoldedModelCollection} from '../../src/app/foldedModelCollection';
import {blankPattern} from '../../src/app/pattern/model';
import {projectFileKind,projectFileWorkspace} from '../../src/app/projectFileRouting';
import {identifyProjectFile} from '../../src/app/projectFileRoutingTask';
import {blankDoc} from '../../src/app/state';
import {tessPreset} from '../../src/app/tessellation';

function skewGrid(){
  const doc=blankPattern();
  doc.name='斜格';
  doc.variables=[{name:'span',value:1,min:0.5,max:2}];
  doc.points=[{id:'p1',x:0,y:0,locked:true},{id:'p2',x:'span',y:0},
    {id:'p3',x:'span+0.25',y:1},{id:'p4',x:0.25,y:1}];
  doc.edges=[{id:'e1',kind:'segment',a:'p1',b:'p2'}];
  doc.faces=[{id:'f1',points:['p1','p2','p3','p4']}];
  doc.constraints=[{id:'c1',kind:'distance',points:['p1','p2'],value:'span'}];
  doc.layout={'v:span':[18,35]};
  doc.array={...doc.array,kind:'grid',ux:'span',vx:0.25};
  return doc;
}

function artwork():ArtworkProject{
  return {editor:blankDoc('独立折痕',180,120),models:emptyFoldedModelCollection(),diagram:null,simulation:null,
    construction:{tessellation:tessPreset('ring'),curve:null,pattern:skewGrid()}};
}

test('独立源稿按根格式和版本识别，嵌入的源稿不改变作品和折痕路由',async()=>{
  const pattern=skewGrid();
  assert.equal(projectFileKind('设计.PATTERN.JSON'),'pattern');
  assert.equal(projectFileWorkspace(projectFileKind('改名.json',pattern)),'tess');
  assert.throws(()=>projectFileKind('设计.pattern.json',{...pattern,version:2}),/版本/);
  assert.throws(()=>projectFileKind('设计.pattern.json',{pattern}));
  assert.equal(projectFileKind('设计.pattern.json',{...blankDoc(),metadata:{pattern}}),'crease');
  assert.equal(projectFileKind('完整作品.json',JSON.parse(exportArtworkProject(artwork()))),'artwork');

  // Exercise the actual Worker classifier and its client-side reply whitelist.
  const globals=globalThis as any;
  const previous={self:globals.self,Worker:globals.Worker,postMessage:globals.postMessage,onmessage:globals.onmessage};
  try{
    globals.self=globals;
    await import('../../src/workers/projectFileRouting.worker');
    globals.Worker=class {
      onmessage?:(event:{data:unknown})=>void;
      postMessage(file:File){
        globals.postMessage=(data:unknown)=>this.onmessage?.({data});
        void globals.onmessage({data:file});
      }
      terminate(){}
    };
    assert.equal(await identifyProjectFile(new File(['\uFEFF',JSON.stringify(pattern)],'改名.json')),'pattern');
    await assert.rejects(identifyProjectFile(new File([JSON.stringify({...pattern,version:2})],'设计.pattern.json')),/版本/);
  }finally{Object.assign(globals,previous);}
});

test('完整 JSON 和 ORIW 的两版作品独立保留镶嵌、旧构造、折痕和节点布局',()=>{
  const serialize=createArtworkSerializer();
  for(const design of [undefined,newBaseDesign('tree')]){
    const project={...artwork(),design};
    const text=serialize(artworkSerializationInput(project));
    const raw=JSON.parse(text);
    assert.equal(raw.version,design?2:1);
    assert.deepEqual(raw.construction.pattern,skewGrid());
    const prepared=prepareArtworkImport(decodeArtworkArchive(encodeArtworkArchive(text)));
    const receiver=createArtworkTransferReceiver();
    for(const chunk of artworkTransferChunks(prepared))receiver.receive(structuredClone(chunk));
    const {project:restored}=receiver.finish() as typeof prepared;
    assert.deepEqual(restored,prepareArtworkProject(text));
    assert.deepEqual(restored.construction,project.construction);
    assert.deepEqual(restored.editor,project.editor);
    assert.deepEqual(restored.design,design);
    restored.construction.pattern!.variables[0].value=2;
    assert.equal(project.construction.pattern!.variables[0].value,1);

    delete project.construction.pattern;
    const legacy=serialize(artworkSerializationInput(project));
    assert.deepEqual(Object.keys(JSON.parse(legacy).construction).sort(),['curve','tessellation']);
    const old=prepareArtworkImport(decodeArtworkArchive(encodeArtworkArchive(legacy))).project;
    assert.deepEqual(old.construction,project.construction);
    assert.equal(Object.hasOwn(old.construction,'pattern'),false);
  }
});

test('恢复副本重新验证编辑源，损坏内容不能降级成仅含旧构造的作品',async()=>{
  const source=artwork(),text=exportArtworkProject(source);
  const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const summary={id,name:source.editor.name,updated:'2026-12-26T00:00:00.000Z',revision:'a'.repeat(64),
    bytes:Buffer.byteLength(text),models:0,steps:0,simulation:false};
  const load=(text:string)=>createArtworkRecoveryStore({request:async()=>({summary,text})}).load(id);
  const restored=await load(text);
  assert.deepEqual(restored.project.construction.pattern,skewGrid());
  const broken=skewGrid();
  broken.faces[0].points[2]='missing';
  for(const pattern of [null,{...skewGrid(),version:2},{...skewGrid(),solved:true},broken]){
    const raw=JSON.parse(text);
    raw.construction.pattern=pattern;
    const damaged=JSON.stringify(raw);
    await assert.rejects(load(damaged));
    assert.throws(()=>prepareArtworkImport(decodeArtworkArchive(encodeArtworkArchive(damaged))));
  }
  source.construction.pattern=broken;
  assert.throws(()=>exportArtworkProject(source));
  assert.deepEqual(restored.project.construction.pattern,skewGrid());
});
