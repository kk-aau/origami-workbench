import test from 'node:test';
import assert from 'node:assert/strict';
import {exportArtworkProject,prepareArtworkProject} from '../../src/app/artworkProject';
import {decodeArtworkArchive,encodeArtworkArchive} from '../../src/app/artworkArchive';
import {newBaseDesign,parseBaseDesign,serializeBaseDesign} from '../../src/app/baseDesign';
import {blankCoDocument,toDesign} from '../../src/app/corigami/document';
import {meshLines} from '../../src/app/corigami/mesh';
import {sourceKey,operationKey,type CoDocument,type CoMesh} from '../../src/app/corigami/protocol';
import {designVariants,projectVariants,savedCPModelSources} from '../../src/app/cpModelSources';
import {cpModelFile} from '../../src/app/cpModelFiles';
import {projectFileKind} from '../../src/app/projectFileRouting';
import {emptyFoldedModelCollection} from '../../src/app/foldedModelCollection';
import {setPreferenceService} from '../../src/app/preferenceStorage';
import {blankDoc} from '../../src/app/state';
import {tessPreset} from '../../src/app/tessellation';

const signal=new AbortController().signal;
function diagonal(angle:number):CoMesh{
  const t=angle*Math.PI/180,c=(1+Math.cos(t))/2;
  return {
    grid:4,xy:[[0,0],[1,0],[1,1],[0,1]],xyz:[[0,1,0],[1,1,0],[1,0,0],[1-c,1-c,Math.sin(t)/Math.SQRT2]],
    edges:[[0,1],[1,2],[2,3],[3,0],[0,2]],assignments:['B','B','B','B',angle<0?'M':'V'],
    angles:[0,0,0,0,angle],faces:[[0,1,2],[0,2,3]],faceRegions:[0,0],
    regions:[{kind:'flap',sticks:['s0_3'],rects:[[0,0,4,4]]}],
  };
}
function solved():CoDocument{
  const d=blankCoDocument();
  d.tree={root:0,nextId:4,nodes:[{id:0,name:'根',x:0,y:0,z:0},{id:3,name:'枝',x:1.25,y:2,z:-0.5}],
    edges:[{n1:3,n2:0,length:4,width:1}]};
  d.paperWidth=210;
  d.operations=[{id:'op1',kind:'bend',target:'s0_3',at:0.5,angle:60,enabled:true}];
  d.solution={sourceKey:sourceKey(d.tree,d.strategy),operationKey:operationKey(d.operations),strategy:'pack',
    global:null,warnings:[],base:diagonal(-180),shaped:diagonal(-120)};
  const mesh=diagonal(90);
  d.manual={source:'shaped',lines:meshLines(mesh),mesh};
  return d;
}

test('COrigami 保存稿独立提供基形、整形与手改 CP，保留纸宽、山谷和折角',async()=>{
  const saved=serializeBaseDesign(toDesign(solved(),'双翼'));
  const variants=await designVariants(parseBaseDesign(saved),signal);
  assert.deepEqual(variants.map(v=>v.name),['双翼 · 基形','双翼 · 整形','双翼 · 手改稿']);
  assert.deepEqual(variants.map(v=>v.id),['corigami-base','corigami-shaped','corigami-manual']);
  assert.deepEqual(variants.map(v=>v.doc.segments.map(s=>s.angle)),[[0,0,0,0,-180],[0,0,0,0,-120],[0,0,0,0,90]]);
  assert.deepEqual(variants.map(v=>v.doc.segments.at(-1)?.assignment),['M','M','V']);
  for(const {doc,name} of variants){
    assert.equal(doc.name,name);
    assert.deepEqual(doc.paper,{width:210,height:210});
    assert.deepEqual(doc.segments.at(-1)?.b,[210,210]);
  }
  await assert.rejects(designVariants(parseBaseDesign(saved),AbortSignal.abort()),{name:'AbortError'});
});

test('缺骨架的外部姿态保留真实折角和独立名称',async()=>{
  const d=blankCoDocument(),base=diagonal(35);
  base.baseAngles=[0,0,0,0,-180];
  d.solution={sourceKey:sourceKey(d.tree,d.strategy),operationKey:operationKey([]),strategy:'import',global:null,warnings:[],base};
  const variants=await designVariants(toDesign(d,'外部图'),signal);
  assert.deepEqual(variants.map(v=>v.name),['外部图 · 导入姿态']);
  assert.equal(variants[0].doc.segments.at(-1)?.angle,35);
});

test('COrigami 骨架过期或未生成禁止回退到方格计算，整形过期与手改失败仅保留独立有效图',async()=>{
  const d=solved();
  const read=()=>designVariants(toDesign(d,'测试'),signal);
  d.manual={source:'shaped',lines:d.manual!.lines,issue:'闭合失败'};
  assert.deepEqual((await read()).map(v=>v.id),['corigami-base','corigami-shaped']);
  delete d.manual;
  d.operations[0].enabled=false;
  assert.deepEqual((await read()).map(v=>v.id),['corigami-base']);
  d.tree.nodes[1].z=1;
  await assert.rejects(read(),/重新生成/);
  await assert.rejects(designVariants(toDesign(blankCoDocument(),'空白'),signal),/重新生成/);
});

test('COrigami 读取时拒绝错误的手改来源、旧角度网格和损坏索引',async()=>{
  const stale=solved(),mismatch=solved(),broken=solved();
  stale.operations[0].angle=80;
  mismatch.manual!.lines[4].angle=15;
  broken.solution!.base.edges[0][0]=999;
  for(const d of [stale,mismatch,broken])await assert.rejects(designVariants(toDesign(d,'损坏稿'),signal));
});

test('COrigami 设计 JSON 经插入模型文件入口读取，不发往传统基础形求解器',async()=>{
  const worker=globalThis.Worker;
  class FileRouter {
    onmessage!:(event:{data:unknown})=>void;
    terminate(){}
    async postMessage(file:File){this.onmessage({data:{kind:projectFileKind(file.name,JSON.parse(await file.text()))}});}
  }
  try{
    globalThis.Worker=FileRouter as unknown as typeof Worker;
    const read=(d:CoDocument)=>cpModelFile(new File([serializeBaseDesign(toDesign(d,'立体骨架'))],'骨架.design.json'),signal);
    assert.deepEqual((await read(solved())).map(v=>v.id),['corigami-base','corigami-shaped','corigami-manual']);
    await assert.rejects(read(blankCoDocument()),/重新生成/);
  }finally{globalThis.Worker=worker;}
});

test('COrigami 设计库从保存快照读取，保留未保存草稿并跳过损坏快照',async()=>{
  const project=toDesign(blankCoDocument(),'未保存改动');
  const saved=serializeBaseDesign(toDesign(solved(),'已保存'));
  const broken=JSON.parse(saved);
  broken.corigami.solution.base.edges[0][0]=99;
  const entries=[saved,null,JSON.stringify(broken)].map((saved,i)=>({id:String(i),revision:'a',updated:'2027-01-01',project,saved}));
  setPreferenceService({getItem(){return JSON.stringify({version:1,entries});},setItem(){assert.fail();}});
  try{
    const {items,notice}=await savedCPModelSources().find(s=>s.id==='design')!.list(signal);
    assert.deepEqual(items.map(item=>item.name),['已保存']);
    assert.match(items[0].detail!,/COrigami/);
    assert.match(notice!,/1 条保存记录无法读取/);
    entries[0].revision='b';
    assert.deepEqual((await items[0].load(signal)).map(v=>v.doc.segments.at(-1)?.angle),[-180,-120,90]);
    entries[0].saved=serializeBaseDesign(project);
    await assert.rejects(items[0].load(signal),/刷新后重选/);
  }finally{setPreferenceService(undefined);}
});

test('完整作品重开后可选内嵌立体骨架 CP，空白或旧方格工程不影响原编辑稿',()=>{
  const editor=blankDoc('编辑稿',125,125);
  const read=(design:ReturnType<typeof newBaseDesign>)=>{
    const text=exportArtworkProject({editor,models:emptyFoldedModelCollection(),diagram:null,simulation:null,
      construction:{tessellation:tessPreset('ring'),curve:null},design});
    const restored=decodeArtworkArchive(encodeArtworkArchive(text));
    assert.deepEqual(restored,JSON.parse(text));
    return projectVariants({kind:'artwork',project:prepareArtworkProject(JSON.stringify(restored))});
  };
  const variants=read(toDesign(solved(),'双翼'));
  assert.deepEqual(variants.map(v=>v.id),['editor','corigami-base','corigami-shaped','corigami-manual']);
  assert.deepEqual(variants.map(v=>v.doc.paper.width),[125,210,210,210]);
  for(const design of [toDesign(blankCoDocument(),'空白'),newBaseDesign('box'),newBaseDesign('tree')]){
    assert.deepEqual(read(design).map(v=>v.doc),[editor]);
  }
});
