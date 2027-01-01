import test from 'node:test';
import assert from 'node:assert/strict';
import {importDocument} from '../../src/core/formats';
import {parseBaseDesign,serializeBaseDesign} from '../../src/app/baseDesign';
import {prepareDesignTransfer} from '../../src/app/diagramEditorCP';
import {buildInput,decodeSolution} from '../../src/app/corigami/client';
import {fromDesign,toDesign,blankCoDocument} from '../../src/app/corigami/document';
import {branchLabels,describeBranches,relatedSticks,repairHint} from '../../src/app/corigami/feedback';
import {meshDoc,meshFold,readMesh} from '../../src/app/corigami/mesh';
import {createOperation} from '../../src/app/corigami/recipe';
import {checkSource,exportAsset,readStudioAsset,studioCP} from '../../src/app/corigami/transfer';
import {edgeKey,sourceKey,sameIndexedMesh,type CoMesh} from '../../src/app/corigami/protocol';
import {inspirationExamples} from '../../src/app/corigami/inspirationIdeas';

function square():CoMesh{
  return {grid:4,xy:[[0,0],[1,0],[1,1],[0,1]],xyz:[[0,1,0],[1,1,0],[1,0,0],[1,1,0]],
    edges:[[0,1],[1,2],[2,3],[3,0],[0,2]],assignments:['B','B','B','B','V'],
    angles:[0,0,0,0,180],faces:[[0,1,2],[0,2,3]],faceRegions:[0,0],
    regions:[{kind:'flap',sticks:['s0_1'],rects:[[0,0,4,4]]}]};
}
test('工程重开只允许重排对象属性，不允许移动折线、替换分区、调换面号或丢角',()=>{
  const x=square();
  const copy=JSON.parse(JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
    Object.fromEntries(Object.entries(v).reverse()):v)) as CoMesh;
  assert.equal(sameIndexedMesh(x,copy),true);
  copy.faces.reverse();
  assert.equal(sameIndexedMesh(x,copy),false);
  copy.faces.reverse();
  copy.regions[0].sticks[0]='s1_2';
  assert.equal(sameIndexedMesh(x,copy),false);
  copy.regions[0].sticks[0]='s0_1';
  copy.angles[4]--;
  assert.equal(sameIndexedMesh(x,copy),false);
  copy.angles[4]++;
  copy.xy[0][0]+=1e-12;
  assert.equal(sameIndexedMesh(x,copy),false);
});
test('设计送到编辑保留独立面交点，不让近邻顶点拖偏原来的纸边',()=>{
  const p=square();
  p.xy.push([.5,1e-9]);p.xyz.push([.5,1-1e-9,0]);
  p.faces=[[0,1,4],[1,2,4],[2,3,4],[3,0,4]];
  p.faceRegions=[0,0,0,0];
  p.edges=[[0,1],[1,2],[2,3],[3,0],[0,4],[1,4],[2,4],[3,4]];
  p.assignments=['B','B','B','B','F','F','F','F'];p.angles=p.edges.map(()=>0);
  const doc=meshDoc(readMesh(meshFold(p,'近邻点')),400,'近邻点');
  const out=prepareDesignTransfer(doc,true);
  assert.deepEqual(out.segments,doc.segments);
  assert.notEqual(out.segments[0].a,doc.segments[0].a);
  assert.equal(out.segments.length,8);
  assert.equal(out.segments[0].b[1],0);
  assert.throws(()=>prepareDesignTransfer({...doc,paper:{width:NaN,height:1}},true));
});
test('导入姿态缺少基形角时不出示基形证书，二维、三维和工程各自可重开',()=>{
  const pose=square();pose.angles[4]=90;pose.xyz[3]=[.5,.5,-Math.SQRT1_2];
  const {doc}=readStudioAsset(meshFold(pose,'纸面'), 'pose.fold');
  assert.equal(checkSource(doc),undefined);
  assert(!doc.tree.nodes.length);
  assert.equal(doc.solution?.global,null);
  const co=fromDesign(parseBaseDesign(serializeBaseDesign(toDesign(doc,'纸面'))))!;
  const asset=exportAsset('flat',co,'纸面','base');
  const cp=importDocument(asset.text,'fold').doc;
  assert.equal(cp.paper.width,400);
  assert.equal(cp.segments[4].angle,90);
  const model=exportAsset('model',co,'纸面','base');
  assert.deepEqual(readMesh(JSON.parse(model.text)),co.solution?.base);
  assert.equal(checkSource({...co,solution:{...co.solution!,base:{...pose,baseAngles:[0,0,0,0,0]}}}),undefined);
  assert.throws(()=>exportAsset('tree',co,'纸面','base'));
  assert.throws(()=>readStudioAsset(JSON.parse(asset.text),'flat.fold'));
});
test('更改骨枝后不输出旧 CP；故障稿不回退到基形，停用的丢失引用保留原序号',()=>{
  const tree=inspirationExamples()[0].tree;
  const d={...blankCoDocument(),tree};
  const input=buildInput(d,[],false);
  const solution=decodeSolution(input,{base:meshFold(square(),'纸面'),strategy:'stack',global:null,warnings:[]});
  const doc={...d,solution};
  assert.ok(studioCP(doc,'测试','base'));
  assert.equal(studioCP({...doc,tree:{...tree,root:tree.edges[0].n2}},'测试','base'),null);
  assert.equal(studioCP({...doc,manual:{source:'base',lines:[],issue:'闭合失败'}},'测试','manual'),null);
  const lost={...createOperation('bend','s1_2'),enabled:false};
  const op=createOperation('bend',edgeKey(tree.edges[0]),[lost]);
  assert.equal(buildInput(doc,[lost,op],true).operations.length,2);
  assert.throws(()=>buildInput(doc,[lost,{...op,target:'s1_2'}],true),/第 2 项/);
  assert.notEqual(sourceKey(tree,'auto'),sourceKey(tree,'stack'));
  assert.throws(()=>decodeSolution({...input,operations:[op]},
    {base:meshFold(square(),'纸面'),strategy:'stack',global:true,warnings:[]}),/整形/);
});
test('折角失败保留真实枝名、原纸落点以及可执行的调整提示',()=>{
  const tree=inspirationExamples().find(item=>item.name==='小猫')!.tree;
  const labels=branchLabels(tree);
  const text='整形第 2 步（弯折 s0_5）失败，simple_fold failed: Crease pattern fails 3D Belcastro-Hull vertex foldability after shaping at (0.0700, 0.6156).';
  const human=describeBranches(repairHint(text),labels);
  assert.match(human,/左后腿/);assert.match(human,/0.6156/);assert.match(human,/移动折点/);
  assert.deepEqual(relatedSticks(text+' s0_5 s1_99',labels),['s0_5']);
  assert.equal(repairHint('请先画出分叉。'),'请先画出分叉。');
});
