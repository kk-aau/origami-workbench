import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyCoTree,edgeKey,sourceKey} from '../../src/app/corigami/protocol';
import {inspirationExamples} from '../../src/app/corigami/inspirationIdeas';
import {
  addNode,deleteLeaf,direction,drawnLength,editNode,editSize,initialPlane,leafMeasurement,moveNode,
  oblique,place,project,rootedBranches,setDirection,setRoot,shiftPoint,splitBranch,
} from '../../src/app/corigami/tree';

const center=()=>addNode(emptyCoTree(),null,{x:0,y:0,z:0});
function fork(){
  let t=addNode(center(),0,{x:5,y:0,z:0},5,2);
  t=addNode(t,0,{x:0,y:3,z:1});
  t=addNode(t,0,{x:0,y:-3,z:-1});
  return addNode(t,1,{x:6,y:1,z:1});
}

test('从空白接三叉，改名不改源键，移动不改格长，重定根不改枝键',()=>{
  const t=fork(), keys=t.edges.map(edgeKey);
  assert.deepEqual(keys,['s0_1','s0_2','s0_3','s1_4']);
  const renamed=editNode(t,0,{name:'躯干'});
  assert.equal(t.nodes[0].name,'');
  assert.equal(renamed.nodes[0].name,'躯干');
  assert.equal(sourceKey(t,'pack'),sourceKey(renamed,'pack'));
  const moved=editNode(renamed,1,{x:9,z:2});
  assert.equal(moved.edges,t.edges);
  assert.equal(moved.nodes[1].z,2);
  assert.notEqual(sourceKey(renamed,'pack'),sourceKey(moved,'pack'));
  const rerooted=setRoot(moved,4);
  assert.deepEqual(rerooted.edges.map(edgeKey),keys);
  assert.deepEqual([...rootedBranches(rerooted).values()].map(b=>[b.from.id,b.to.id]),[[4,1],[1,0],[0,2],[0,3]]);
});

test('删根叶后保留相邻节点，删空再画也不复用 ID',()=>{
  const t=setRoot(fork(),4);
  assert.throws(()=>deleteLeaf(t,0),/#0/);
  const next=deleteLeaf(t,4);
  assert.equal(next.root,1);
  assert.deepEqual(next.edges.map(edgeKey),['s0_1','s0_2','s0_3']);
  const empty=[1,2,3,0].reduce(deleteLeaf,next);
  assert.deepEqual(empty,{nodes:[],edges:[],root:null,nextId:5});
  assert.equal(addNode(empty,null,{x:1,y:1,z:1}).root,5);
});

test('反向分割奇数格长保留三维方向、宽度和下游身份',()=>{
  const t=setRoot(editNode(fork(),1,{z:5}),4);
  const split=splitBranch(t,'s0_1');
  assert.deepEqual(split.nodes.at(-1),{id:5,x:3,y:0,z:3,name:''});
  assert.deepEqual(split.edges.slice(0,2),[{n1:1,n2:5,length:2,width:2},{n1:5,n2:0,length:3,width:2}]);
  assert.equal(split.edges.at(-1),t.edges.at(-1));
  assert.equal(rootedBranches(split).has('s0_1'),false);
  assert.throws(()=>editSize(split,'s0_1','width',2),/s0_1/);
  const short=editSize(editSize(split,'s1_5','length',1),'s1_5','width',3);
  assert.deepEqual(short.edges[0],{n1:1,n2:5,length:1,width:3});
  assert.throws(()=>splitBranch(short,'s1_5'),/2/);
});

test('改变方向时按根到叶移动，Y 朝下，方位零度朝屏前，子枝方向不变',()=>{
  const t=fork(), moved=setDirection(t,'s0_1',0,30);
  const end=moved.nodes[1], child=moved.nodes[4];
  assert.ok(Math.abs(end.x)<1e-12&&Math.abs(end.z-5*Math.cos(Math.PI/6))<1e-12&&Math.abs(end.y+2.5)<1e-12);
  assert.deepEqual([child.x-end.x,child.y-end.y,child.z-end.z],[1,1,1]);
  assert.deepEqual([moved.nodes[2],moved.nodes[3]],[t.nodes[2],t.nodes[3]]);
  const angles=direction(rootedBranches(moved).get('s0_1')!);
  assert.equal(angles.azimuth,0);
  assert.ok(Math.abs(angles.elevation-30)<1e-12);
  assert.equal(moved.edges,t.edges);
  const vertical=setDirection(t,'s0_1',0,-90);
  assert.deepEqual(vertical.nodes[1],{id:1,x:0,y:5,z:0,name:''});
  assert.equal(setDirection(vertical,'s0_1',60,-90),vertical);
});

test('保护已有拓扑，拒绝无效引用、零长度方向、无效坐标和非整数格',()=>{
  const t=fork();
  assert.throws(()=>addNode(t,null,{x:0,y:0,z:0}));
  assert.throws(()=>addNode(t,5,{x:4,y:3,z:2}));
  assert.throws(()=>addNode({...t,nextId:4},0,{x:4,y:3,z:2}));
  assert.throws(()=>setRoot(t,6));
  assert.throws(()=>editNode(t,1,{x:0}),/#1.*#0/);
  assert.throws(()=>editNode(t,1,{z:Infinity}));
  assert.throws(()=>setDirection(t,'s0_1',0,120));
  assert.equal(editSize(t,'s0_1','width',.25).edges[0].width,.25);
  assert.throws(()=>editSize(t,'s0_1','length',.5));
  for(const v of [0,-1,1.5,NaN,Infinity]){
    assert.throws(()=>editSize(t,'s0_1','width',v));
    assert.throws(()=>editSize(t,'s0_1','length',v));
  }
  assert.deepEqual(t,fork());
});

test('新增枝长保留默认 3 格，固定值或按 XYZ 距离取整，最短 1 格',()=>{
  const t=center(), parent=t.nodes[0], end={x:3,y:0,z:4};
  const auto={length:8,byDistance:true};
  assert.equal(addNode(t,0,end).edges[0].length,3);
  assert.equal(drawnLength({...auto,byDistance:false},parent,end),8);
  assert.equal(drawnLength(auto,parent,end),5);
  assert.equal(drawnLength(auto,parent,{x:0,y:0,z:2.5}),3);
  assert.equal(drawnLength(auto,parent,{x:0,y:-.35,z:.1}),1);
});

test('按图长拖动只更新唯一末端骨枝，枝键、宽度和其他分支均保留',()=>{
  const t=editSize(fork(),'s0_2','width',.5);
  const end={x:4,y:3,z:12}, moved=moveNode(t,2,end,true);
  assert.equal(leafMeasurement(t,2,end)?.length,13);
  assert.deepEqual(moved.edges[1],{n1:0,n2:2,length:13,width:.5});
  assert.deepEqual(moved.nodes[2],{id:2,name:'',...end});
  assert.deepEqual(moved.edges.map(edgeKey),t.edges.map(edgeKey));
  for(const i of [0,2,3])assert.equal(moved.edges[i],t.edges[i]);
  assert.equal(t.edges[1].length,3);
  assert.equal(moveNode(t,0,end,true).edges,t.edges);
  assert.equal(moveNode(t,1,end,true).edges,t.edges);
  assert.equal(moveNode(t,2,end,false).edges,t.edges);
  assert.equal(moveNode(t,2,t.nodes[2],true),t);
  assert.equal(moveNode(center(),0,end,true).edges.length,0);
  assert.throws(()=>moveNode(t,2,{x:0,y:0,z:0},true),/重合/);
});

test('平面示例默认正面，真实小猫默认斜视分开 8 点，视角独立于文档',()=>{
  const examples=inspirationExamples(), cat=examples.find(e=>e.name==='小猫')!.tree;
  assert.equal(initialPlane(emptyCoTree()),'XY');
  assert.equal(initialPlane(examples.find(e=>e.name==='三叉')!.tree),'XY');
  const before=structuredClone(cat), plane=initialPlane(cat);
  assert.equal(typeof plane,'object');
  const visible=(p:typeof plane)=>new Set(cat.nodes.map(n=>{
    const {x,y}=project(n,p);
    return [x.toFixed(4),y.toFixed(4)].join(',');
  })).size;
  assert.ok(visible('XY')<8);
  assert.equal(visible(plane),8);
  assert.deepEqual(cat,before);
});

test('斜视逆变换保持父点深度，水平和垂直移动各自仅影响对应世界轴',()=>{
  const p={x:-3.5,y:2.7,z:4.9};
  for(const angle of [-180,-80,0,35,162]){
    const plane=oblique(angle), projected=project(p,plane);
    const clicked={x:projected.x+4,y:projected.y-1.4};
    const placed=place(clicked,plane,p);
    assert.equal(placed.z,p.z);
    assert.ok(Math.hypot(placed.x-.5,placed.y-1.3)<1e-12);
    assert.deepEqual(shiftPoint(p,plane,4,0),{...p,x:.5});
    assert.deepEqual(shiftPoint(p,plane,0,1),{...p,y:3.7});
    assert.deepEqual(shiftPoint(p,plane,0,0),p);
  }
  assert.deepEqual(shiftPoint(p,'XZ',0,1),{...p,z:5.9});
  assert.deepEqual(shiftPoint(p,'ZY',1,0),{...p,z:5.9});
});
