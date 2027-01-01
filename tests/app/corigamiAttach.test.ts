import assert from 'node:assert/strict';
import test from 'node:test';
import {parseBaseDesign,serializeBaseDesign,validateBaseDesign} from '../../src/app/baseDesign';
import {attachSkeleton} from '../../src/app/corigami/attach';
import {fromDesign,toDesign} from '../../src/app/corigami/document';
import {meshFold} from '../../src/app/corigami/mesh';
import {currentSolution,edgeKey,operationKey,sourceKey,type CoDocument} from '../../src/app/corigami/protocol';
import {exportAsset,readStudioAsset} from '../../src/app/corigami/transfer';

const skeleton={
  name:'三枝',root:'stem',children:[
    {name:'left',start:'L',end:'center',length:3,azimuth_angle:90,width:.5},
    {name:'stem',start:'center',end:'top',length:2,azimuth_angle:0,elevation_angle:35},
    {name:'right',start:'center',end:'R',length:2,azimuth_angle:90},
  ],
};

function pose(){
  const fold=meshFold({
    xy:[[0,1],[1,1],[1,0],[0,0]],xyz:[[0,0,0],[1,0,0],[1,1,0],[.5,.5,Math.SQRT1_2]],
    edges:[[0,1],[1,2],[2,3],[3,0],[0,2]],angles:[0,0,0,0,-90],assignments:['B','B','B','B','M'],
    baseAngles:[0,0,0,0,-180],shaping:[false,false,false,false,true],
    faces:[[0,1,2],[0,2,3]],faceRegions:[0,1],grid:4,regions:[
      {kind:'flap',sticks:['right','left'],rects:[[0,0,4,2]]},
      {kind:'river',sticks:['stem'],rects:[[0,2,3,2]]},
      {kind:'reserved',sticks:[],rects:[[3,2,1,2]]},
    ],
  },'双帧');
  return readStudioAsset(fold,'pose.fold').doc;
}

test('按原始枝名精确关联，共用区域保序，保留全部几何且不改动原件',()=>{
  const input=pose(),original=structuredClone(input),raw=structuredClone(skeleton);
  const doc=attachSkeleton(input,raw),solution=currentSolution(doc)!;
  assert.deepEqual(input,original);
  assert.deepEqual(raw,skeleton);
  const expected=structuredClone(original.solution!.base);
  expected.regions[0].sticks=['s1_3','s0_1'];
  expected.regions[1].sticks=['s1_2'];
  assert.deepEqual(solution.base,expected);
  assert.equal(doc.tree.root,1);
  assert.equal(solution.sourceKey,sourceKey(doc.tree,doc.strategy));
  assert.equal(solution.strategy,'import');
  assert.equal(solution.global,null);
  assert.equal(solution.state,undefined);
  assert.equal(solution.operationKey,operationKey([]));
  assert.deepEqual(doc.operations,[]);
  assert.match(solution.warnings.join(' '),/重新生成/);
  doc.tree.edges[0].length++;
  assert.equal(currentSolution(doc),undefined);
  solution.base.xyz[0][0]=42;
  assert.deepEqual(input,original);
});

function references(doc:CoDocument){
  const keys=new Map(doc.tree.edges.map(e=>[edgeKey(e),[doc.tree.nodes[e.n1].name,doc.tree.nodes[e.n2].name].sort()]));
  return doc.solution!.base.regions.map(r=>r.sticks.map(s=>keys.get(s)));
}

test('关联副本可存为完整工程，骨架和姿态分别导出再关联，首枝反向也保留对应关节',()=>{
  const linked=attachSkeleton(pose(),skeleton);
  const project=validateBaseDesign(toDesign(linked,'三枝'));
  const saved=fromDesign(parseBaseDesign(serializeBaseDesign(project)))!;
  assert.deepEqual(saved,linked);
  const get=(kind:'tree'|'model'|'flat')=>JSON.parse(exportAsset(kind,saved,'三枝','base').text);
  const model=readStudioAsset(get('model'),'pose.fold').doc;
  const result=attachSkeleton(model,get('tree'));
  validateBaseDesign(toDesign(result,'三枝'));
  assert.deepEqual(references(result),references(linked));
  assert.equal(result.tree.nodes[result.tree.root!].name,'center');
  assert.deepEqual(result.solution!.base.xyz,linked.solution!.base.xyz);
  assert.deepEqual(get('flat').edges_foldAngle,saved.solution!.base.angles);
});

test('拒绝多枝重名、区域重复、单边缺枝及大小写不一致，错误时保留原文档',()=>{
  const input=pose(),before=structuredClone(input);
  const raw=structuredClone(skeleton);
  raw.children[2].name='RIGHT';
  assert.throws(()=>attachSkeleton(input,raw),/缺少/);
  raw.children[2].name='left';
  assert.throws(()=>attachSkeleton(input,raw),/重名/);
  assert.deepEqual(input,before);
  input.solution!.base.regions[0].sticks.push('stem');
  assert.throws(()=>attachSkeleton(input,skeleton),/重复/);
  input.solution!.base.regions[0].sticks=['left'];
  assert.throws(()=>attachSkeleton(input,skeleton),/right/);
});

test('拒绝重复关联、手改、过期姿态及已有操作历史',()=>{
  const doc=pose();
  assert.throws(()=>attachSkeleton(attachSkeleton(doc,skeleton),skeleton),/再次关联/);
  assert.throws(()=>attachSkeleton({...doc,manual:{source:'base',lines:[]}},skeleton),/手改/);
  assert.throws(()=>attachSkeleton({...doc,strategy:'stack'},skeleton),/双帧/);
  assert.throws(()=>attachSkeleton({...doc,operations:[{id:'1',kind:'pose',target:'',at:0,angle:0,enabled:false}]},skeleton),/整形/);
});
