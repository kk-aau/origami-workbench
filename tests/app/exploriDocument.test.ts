import assert from 'node:assert/strict';
import test from 'node:test';
import {newBaseDesign} from '../../src/app/baseDesign';
import {blankCoDocument,toDesign} from '../../src/app/corigami/document';
import {
  layoutTree22,newDesign22,readDesign22,validateCandidate22,writeDesign22,writeTree22,
} from '../../src/app/explori/document';
import type {Branch22,Candidate22,Crease22,Sketch22} from '../../src/app/explori/protocol';
import {branches22} from '../../src/app/explori/sketch';
import {spectrum} from '../../src/app/explori/spectral';

const read=(value:unknown)=>readDesign22(JSON.stringify(value));
function candidate():Candidate22 {
  return {
    id:'85f99cd4006ddc7ca4f9',n:5,symmetry:'diag',tree:[[0,1,.5],[0,2,1],[3,0,1]],
    cp:[[1,.5,0,0,0],[1,1,0,.5,0],[1,1-Number.EPSILON,0,1,1],[1,1,1,0,1],[1,0,1,0,0],
      [0,.5,0,.5,.5],[2,.5,.5,1,1],[3,0,1,.5,.5],[4,.5,.5,0,0]],
    tiles:[[0,0,1,1]],
  };
}
function assertLengths(tree:Sketch22,expected:Branch22[]){
  const nodes=new Map(tree.nodes.map(n=>[n.id,n]));
  assert.deepEqual(tree.edges,expected.map(([u,v,sourceLength])=>({u,v,sourceLength})));
  for(const [u,v,length] of expected){
    const a=nodes.get(u)!,b=nodes.get(v)!;
    assert.ok(Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-length*60)<1e-9);
  }
}

test('单根稿、查询配置、候选和山谷副本往返，绝不恢复文件自报的验证结果',()=>{
  const design=newDesign22();
  assert.deepEqual(design.tree,{nodes:[{id:0,x:400,y:280}],edges:[],nextId:1});
  assert.equal(design.paperWidth,300);
  assert.deepEqual(design.query,{
    groups:['2-diag','2-book','2-none','3-diag','3-book','3-none','4-diag','4-book','4-none'],
    limit:8,pool:50,
  });
  assert.deepEqual(readDesign22(writeDesign22(design)),design);
  design.query={groups:['5-diag'],limit:100,pool:1000};
  design.tree.nextId=9;
  design.choice=candidate();
  design.assigned=design.choice.cp.map(([t,...xy]):Crease22=>[t===1||t===4?t:t===2?3:2,...xy]);
  const forged={...design,layers:'solved',choice:{...design.choice,solved:true,quality:'excellent'}};
  assert.deepEqual(read(forged),design);
  assert.deepEqual(readDesign22(writeDesign22(forged)),design);
  assert.equal(newDesign22().query.groups.length,9);
  assert.throws(()=>read({...design,choice:undefined}));
  assert.throws(()=>read({...design,assigned:design.assigned!.slice(1)}));
  for(const [index,field,val] of [[0,0,2],[8,0,2],[5,0,0],[6,0,4],[6,1,.4999999999999999]]){
    const copy=structuredClone(design);
    copy.assigned![index][field]=val;
    assert.throws(()=>read(copy));
  }
});

test('原站树兼容稀疏编号和 BOM，用坐标重算长度，导出不污染草稿顺序',()=>{
  const nodes=[{id:17,x:-30,y:40},{id:0,x:6,y:-8},{id:1,x:6.000001,y:-8}];
  const tree=readDesign22('\uFEFF'+JSON.stringify({nodes,edges:[{u:17,v:0,length:3},{u:0,v:1}]})).tree;
  assert.equal(tree.nextId,18);
  assert.deepEqual(JSON.parse(writeTree22(tree)),{
    nodes:[nodes[1],nodes[2],nodes[0]],edges:[{u:17,v:0,length:1},{u:0,v:1,length:1e-5}],
  });
  assert.deepEqual(tree.nodes,nodes);
  assert.deepEqual(readDesign22(writeTree22(newDesign22().tree)),newDesign22());
});

test('拒绝错误格式、坏坐标、重复边、回路、断开和无效参数，不静默截断',()=>{
  const design=newDesign22(),tree=layoutTree22([[1,2,1],[2,3,2],[3,4,3]]);
  const {nodes,edges}=tree;
  assert.throws(()=>readDesign22('{'));
  for(const value of [
    {...tree,format:'other'}, {...design,version:2}, {...design,paperWidth:0}, {...design,tree:{...tree,nextId:4}},
    {nodes:[],edges:[]},{nodes:[...nodes,nodes[0]],edges},{nodes,edges:edges.slice(1)},
    {nodes,edges:[...edges.slice(1),{u:2,v:4}]},{nodes,edges:[...edges.slice(1),{u:3,v:2}]},
    {nodes,edges:[...edges.slice(1),{u:1,v:9}]},{nodes,edges:[...edges.slice(1),{u:1,v:1}]},
    {nodes,edges:[...edges.slice(1),{...edges[0],length:-2}]},
    {nodes:nodes.map(n=>({...n,x:null})),edges},{nodes:nodes.map(n=>({...n,x:0,y:0})),edges},
  ])assert.throws(()=>read(value));
  assert.throws(()=>readDesign22('{"nodes":[{"id":0,"x":1e500,"y":0}],"edges":[]}'));
  for(const patch of [{groups:['6-book']},{groups:['2-book','2-book']},{limit:0},{pool:1.5},{limit:101},{pool:1001}]){
    assert.throws(()=>read({...design,query:{...design.query,...patch}}));
  }
  design.query={groups:[],limit:1,pool:1};
  assert.deepEqual(read(design),design);
  design.tree.nodes[0].x=NaN;
  assert.throws(()=>writeDesign22(design));
});

test('候选树须连通，四边以分段无缝覆盖，线型、坐标和编号均须合法',()=>{
  const c=candidate();
  validateCandidate22(c);
  for(const patch of [
    {id:' '},{id:'../x'},{n:6},{symmetry:'toString'},{tree:[]},{tree:[[0,1,0]]},{tree:[[0,1,1],[2,3,1]]},
    {tree:[[0,1,1],[1,2,1],[2,0,1]]},{tree:[[0,1,Infinity]]},{tree:[[0,1,1],[1,0,1]]},
    {tree:[[0,Number.MAX_SAFE_INTEGER,1]]},{tree:[[0,1,Number.MAX_VALUE]]},
    {tiles:[[0,0,NaN,1]]},{tiles:[[0,0,0,0]]},{cp:c.cp.slice(1)},
    ...[[1,.4,0,0,0],[1,.6,0,0,0],[1,0,.5,.5,0]].map(segment=>({cp:[segment,...c.cp.slice(1)]})),
    ...[[0,.1,.1,.1,.1],[1,0,0,1,1],[5,0,0,1,1],[2,0,0,1.01,1],[0,0,0,0,1]].map(segment=>({cp:[...c.cp,segment]})),
  ])assert.throws(()=>validateCandidate22({...c,...patch}));
});

test('原站与新旧工坊文件都在替换前拦截不可编辑坐标，允许仍能分辨最小编辑量的大坐标',()=>{
  const design=newDesign22();
  for(const x of [1e308,-1e308,Number.MAX_VALUE]){
    const sketch={nodes:[{id:7,x,y:50}],edges:[],nextId:8};
    assert.throws(()=>read(sketch),/坐标/);
    assert.throws(()=>read({...design,tree:sketch}),/坐标/);
    const nodes=[{id:7,x:0,y:x},{id:6,x:60,y:x}];
    for(const edge of [{u:7,v:6},{u:7,v:6,sourceLength:1}]){
      assert.throws(()=>read({...design,tree:{nodes,edges:[edge],nextId:8}}),/坐标/);
    }
  }
  assert.throws(()=>read({nodes:[{id:1,x:0,y:0},{id:2,x:1e-310,y:0}],edges:[{u:1,v:2}]}),/精度/);
  assert.throws(()=>layoutTree22([[0,1,1e60]]),/坐标/);
  const tree={nodes:[{id:7,x:1e12,y:-1e12},{id:6,x:1e12+60,y:-1e12}],edges:[{u:7,v:6}],nextId:8};
  assert.deepEqual(read(tree).tree,tree);
  assert.deepEqual(readDesign22(writeDesign22({...design,tree})).tree,tree);
});

test('布局按每枝名义长度展开，保留编号和边序，长链不依赖递归或节点数量预算',()=>{
  const branches:Branch22[]=[[40,2,1],[2,4,.8],[40,5,1],[5,3,.3],[40,8,.75],[5,9,.2],[5,11,.3]];
  const sketch=layoutTree22(branches);
  assertLengths(sketch,branches);
  assert.equal(sketch.nextId,41);
  assert.equal(new Set(sketch.nodes.map(n=>n.x+','+n.y)).size,8);
  assert.deepEqual(layoutTree22(branches),sketch);
  const chain=Array.from({length:15000},(_,i):Branch22=>[i,i+1,1]);
  const large=layoutTree22(chain);
  assertLengths(large,chain);
  assert.deepEqual(readDesign22(writeDesign22({...newDesign22(),tree:large})).tree,large);
  assert.throws(()=>layoutTree22([[0,1,Number.MAX_VALUE]]));
});

test('传统树形、方格和立体骨架均采用名义枝长，不以示意图距离或应变替代',()=>{
  for(const kind of ['tree','box'] as const){
    const source=newBaseDesign(kind);
    if(source.kind==='tree'){
      source.model.edges[0].strain=.4;
      assertLengths(read(source).tree,source.model.edges.map(({nodes:[a,b],length})=>[a,b,length]));
    }else{
      assertLengths(read(source).tree,source.model.design.tree.edges.map(({n1,n2,length})=>[n1,n2,length]));
    }
  }
  const co=blankCoDocument();
  co.tree={root:3,nextId:80,nodes:[{id:3,x:0,y:0,z:0,name:''},{id:25,x:9,y:2,z:2,name:''}],
    edges:[{n1:3,n2:25,length:1.25,width:1}]};
  const design=read(toDesign(co,'骨架'));
  assertLengths(design.tree,[[3,25,1.25]]);
  assert.equal(design.paperWidth,co.paperWidth);
  assert.equal(design.tree.nextId,80);
  assert.equal(design.choice,undefined);
});

test('45789cf3a8ae91cbe293 原树和工坊重开后的频谱逐值相同，原站文件仍按坐标写出',()=>{
  const branches:Branch22[]=[[0,2,.2],[1,2,.2],[2,5,.1],[3,5,.1],[4,5,.1],[5,6,.1],[5,7,.1],
    [5,8,.1],[5,9,.30000000000000004],[5,12,.30000000000000004],[8,10,.2],[8,11,.2]];
  const tree=layoutTree22(branches);
  const reopened=readDesign22(writeDesign22({...newDesign22(),tree})).tree;
  for(const sketch of [tree,reopened]){
    assert.deepEqual(branches22(sketch),branches);
    assert.deepEqual(spectrum(branches22(sketch)),spectrum(branches));
  }
  const upstream=JSON.parse(writeTree22(tree));
  const drawn=branches22(read(upstream).tree);
  assert.notDeepEqual(drawn,branches);
  assert.deepEqual(upstream.edges,drawn.map(([u,v,length])=>({u,v,length})));
  upstream.edges[0].sourceLength=999;
  assert.deepEqual(branches22(read(upstream).tree),drawn);
  for(const sourceLength of [null,'0.2',0,-1,.200000001,999]){
    assert.throws(()=>read({...newDesign22(),tree:{...tree,edges:[{...tree.edges[0],sourceLength},...tree.edges.slice(1)]}}));
  }
});
