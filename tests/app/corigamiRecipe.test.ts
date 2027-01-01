import test from 'node:test';
import assert from 'node:assert/strict';
import {changeStep,createOperation,draftFor,operationError,planOperation,selectedStick,shapingTools,withPose} from '../../src/app/corigami/recipe';
import {operationKey,type CoMesh,type CoTree,type CoTool} from '../../src/app/corigami/protocol';

const tree:CoTree={
  nodes:[0,1,2].map(id=>({id,name:'同名',x:id,y:0,z:0})),root:0,nextId:3,
  edges:[{n1:1,n2:0,length:2,width:1},{n1:2,n2:0,length:2,width:1}],
};
const mesh:CoMesh={
  xy:[[0,0],[1,0],[1,1],[0,1]],xyz:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],
  edges:[[0,1],[1,2],[2,3],[3,0],[0,2]],angles:[0,0,0,0,-90],assignments:['B','B','B','B','M'],
  faces:[[0,1,2],[0,2,3]],faceRegions:[0,1],grid:4,regions:[
    {kind:'flap',sticks:['s0_1'],rects:[]},{kind:'river',sticks:['s0_2'],rects:[]},
    {kind:'flap',sticks:['s0_1','s0_2'],rects:[]},{kind:'reserved',sticks:['s0_1'],rects:[]},
  ],
};

test('单枝、叶节点、面和纸边通过稳定枝键选中同一部位',()=>{
  for(const selection of [{stick:'s0_1'},{node:1},{region:0},{face:0},{edge:0}]){
    assert.equal(selectedStick(tree,selection,mesh),'s0_1');
  }
  assert.equal(selectedStick(tree,{edge:3},mesh),'s0_2');
  assert.equal(selectedStick(tree,{edge:4},{...mesh,faceRegions:[1,1]}),'s0_2');
  assert.equal(selectedStick(tree,{face:1},mesh),'s0_2');
});

test('共享折痕、多枝区域、保留区和失效引用均不自动改投相邻骨枝',()=>{
  for(const selection of [{node:0},{region:2},{region:3},{edge:4},{edge:8},{face:6},{stick:'s0_4',face:0}]){
    assert.equal(selectedStick(tree,selection,mesh),undefined);
  }
  assert.equal(selectedStick({...tree,edges:tree.edges.slice(1)},{face:0},mesh),undefined);
  assert.equal(selectedStick(tree,{face:0}),undefined);
});

test('自动姿态只能是首个启用项，可停用、恢复、删除并保留其他操作',()=>{
  const bend=createOperation('bend','s0_1');
  const narrow=createOperation('narrow','s0_2',[bend]);
  const ops=withPose([bend,narrow]);
  const before=structuredClone(ops);
  assert.equal(ops[0].target,'');
  assert.equal(new Set(ops.map(op=>op.id)).size,3);
  assert.deepEqual(withPose(ops),ops);
  assert.equal(changeStep(ops,1,'up'),null);
  assert.equal(changeStep(ops,0,'down'),null);
  const off=changeStep(ops,0,'toggle')!;
  assert.equal(operationKey(off),operationKey([bend,narrow]));
  const moved=changeStep(off,0,'down')!;
  assert.equal(changeStep(moved,1,'toggle'),null);
  assert.deepEqual(withPose(moved),ops);
  assert.deepEqual(changeStep(ops,0,'delete'),[bend,narrow]);
  assert.deepEqual(changeStep(ops,2,'up'),[ops[0],narrow,bend]);
  assert.notEqual(operationKey(changeStep(ops,2,'up')!),operationKey(ops));
  assert.deepEqual(ops,before);
});

test('删除后新增的步骤键不能与留存的键冲突，停用项不参与计算',()=>{
  const first=createOperation('bend','s0_1');
  const second=createOperation('reverse','s0_2',[first]);
  const next=createOperation('curve','s0_1',[second]);
  assert.notEqual(next.id,second.id);
  assert.equal(operationKey(changeStep([second],0,'toggle')!),operationKey([]));
  assert.equal(changeStep([second],0,'up'),null);
  assert.equal(changeStep([second],0,'down'),null);
});

test('参数校验与各个算子的位置和角度边界一致',()=>{
  for(const kind of Object.keys(shapingTools) as CoTool[]){
    const op=createOperation(kind,'s0_1');
    assert.equal(operationError(op),'');
    if(kind==='pose')continue;
    const inclusive=kind==='curve'||kind==='pleat';
    assert.equal(!!operationError({...op,at:0}),kind==='crimp');
    assert.equal(!!operationError({...op,at:1}),!inclusive);
    assert.equal(!!operationError({...op,angle:-180}),!inclusive);
    assert.equal(operationError({...op,angle:-179.8}),'');
    assert.ok(operationError({...op,angle:0}));
    assert.ok(operationError({...op,at:NaN}));
    assert.ok(operationError({...op,angle:Infinity}));
  }
});

test('多次预览都从已提交的操作栈计算，首次接受后按稳定编号继续改同一步',()=>{
  const base=withPose([]);
  const original=structuredClone(base);
  const draft=draftFor('bend');
  const a=planOperation(base,'s0_1',{...draft,position:'35'});
  const b=planOperation(base,'s0_1',{...draft,position:'73'});
  assert.ok(a.operations&&b.operations&&a.op&&b.op);
  assert.deepEqual(base,original);
  assert.equal(a.op.id,b.op.id);
  assert.equal(b.operations.length,2);
  assert.equal(a.op.at,0.35);
  assert.equal(b.op.at,0.73);
  const committed=structuredClone(b.operations);
  const c=planOperation(committed,'s0_1',{...draftFor('bend',b.op),angle:'-67.5'},b.op.id);
  assert.ok(c.operations&&c.changed);
  assert.equal(c.operations.length,2);
  assert.deepEqual(c.operations[1],{...b.op,angle:-67.5});
  assert.deepEqual(committed,b.operations);
  const extra=planOperation(c.operations,'s0_2',draft);
  assert.equal(extra.operations?.length,3);
  assert.notEqual(extra.op?.id,c.op?.id);
});

test('已删除步骤、无目标、空输入、零角度和非法分段均不产生预览或提交候选',()=>{
  const draft=draftFor('curve');
  for(const invalid of [{...draft,angle:''},{...draft,angle:'0'},{...draft,position:'2.5'},{...draft,position:''}]){
    assert.equal(planOperation([],'s0_1',invalid).operations,undefined);
  }
  assert.equal(planOperation([],'',draft).operations,undefined);
  assert.equal(planOperation([],'s0_1',draft,'removed').operations,undefined);
  const pose=createOperation('pose');
  assert.equal(planOperation([pose],'s0_1',draft,pose.id).operations,undefined);
});

test('仅改角度保留原始深度和停用状态，重新排序后仍定位原步骤',()=>{
  const op={...createOperation('curve','s0_2'),at:0.47,enabled:false};
  const bend=createOperation('bend','s0_1',[op]);
  const draft=draftFor('curve',op);
  assert.equal(planOperation([op,bend],op.target,draft,op.id).changed,false);
  const edited=planOperation([bend,op],op.target,{...draft,angle:'-42'},op.id);
  assert.deepEqual(edited.operations,[bend,{...op,angle:-42}]);
  const segments=planOperation([op,bend],op.target,{...draft,position:'5'},op.id);
  assert.equal(segments.op?.at,1);
});
