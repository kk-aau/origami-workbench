import assert from 'node:assert/strict';
import test from 'node:test';
import type {Sketch22} from '../../src/app/explori/protocol';
import {branches22,grow22,move22,prune22,resize22,split22} from '../../src/app/explori/sketch';

const root:Sketch22={nodes:[{id:0,x:0,y:0}],edges:[],nextId:5};
const a=grow22(root,0,[60,0]);
const fork=grow22(grow22(a,5,[120,0]),5,[60,60]);

test('检索权重取原图欧氏长度，端点编号按节点顺序压实',()=>{
 assert.deepEqual(branches22(root),[]);
 assert.deepEqual(branches22(fork),[[0,1,1],[1,2,1],[1,3,1]]);
 const nodes=[fork.nodes[2],fork.nodes[1],fork.nodes[3],fork.nodes[0]];
 assert.deepEqual(branches22({...fork,nodes}),[[3,1,1],[1,0,1],[1,2,1]]);
 assert.deepEqual(branches22(move22(a,5,[90,-120])),[[0,1,2.5]]);
 assert.deepEqual(branches22(move22(a,5,[1e-7,0])),[[0,1,1e-5]]);
 assert.deepEqual(a.nodes[1],{id:5,x:60,y:0});
 assert.equal(move22(a,5,[60,0]),a);
});

test('只能删叶，删除不复用编号，允许保留任意单个节点',()=>{
 assert.throws(()=>prune22(root,0),/最后/);
 assert.throws(()=>prune22(fork,5),/叶节点/);
 const shortened=prune22(fork,6);
 assert.deepEqual(branches22(shortened),[[0,1,1],[1,2,1]]);
 assert.equal(grow22(shortened,5,[60,-60]).nodes.at(-1)?.id,8);
 assert.deepEqual(prune22(a,0),{nodes:[a.nodes[1]],edges:[],nextId:6});
});

test('树枝平分保留两端 ID 和原长度，可沿中点长出新的侧枝',()=>{
 const split=split22(fork,{u:0,v:5});
 assert.deepEqual(split.nodes.at(-1),{id:8,x:30,y:0});
 assert.deepEqual(branches22(split),[[0,4,.5],[4,1,.5],[1,2,1],[1,3,1]]);
 assert.deepEqual(grow22(split,8,[30,-90]).edges.at(-1),{u:8,v:9});
 assert.deepEqual(fork.edges[0],{u:0,v:5});
});

test('修改枝长仅平移远端子树，反向输入边时仍固定首节点',()=>{
 for(const edge of [{u:0,v:5},{u:5,v:0}]){
  const original={...fork,edges:[edge,...fork.edges.slice(1)]};
  const changed=resize22(original,edge,2.5);
  assert.deepEqual(changed.nodes.map(n=>[n.x,n.y]),[[0,0],[150,0],[210,0],[150,60]]);
  assert.deepEqual(branches22(changed).map(e=>e[2]),[2.5,1,1]);
  assert.equal(resize22(changed,edge,2.5),changed);
 }
 const diagonal=move22(a,5,[30,40]);
 assert.deepEqual(resize22(diagonal,a.edges[0],5).nodes[1],{id:5,x:180,y:240});
});

test('拒绝零长编辑、无效坐标、失效选择和不合法编号',()=>{
 assert.throws(()=>grow22(a,5,[60,0]),/重合/);
 assert.throws(()=>move22(a,0,[60,0]),/重合/);
 assert.throws(()=>move22(root,0,[0,NaN]),/坐标/);
 assert.throws(()=>grow22(a,4,[10,0]),/不存在/);
 assert.throws(()=>split22(a,{u:0,v:4}),/不存在/);
 for(const n of [0,-1,Infinity,NaN,1e-6])assert.throws(()=>resize22(a,a.edges[0],n),/枝长/);
 assert.throws(()=>grow22({...root,nextId:0},0,[60,0]),/编号/);
 assert.throws(()=>grow22({...root,nextId:Number.MAX_SAFE_INTEGER},0,[60,0]),/编号/);
});

test('检索前识别断开、环路、重复、丢失端点和数值溢出',()=>{
 assert.throws(()=>branches22({...root,nodes:[]}),/节点/);
 assert.throws(()=>branches22({...a,nodes:[a.nodes[0],a.nodes[0]]}),/编号/);
 assert.throws(()=>branches22({...a,edges:[]}),/连成/);
 assert.throws(()=>branches22({...a,edges:[{u:0,v:88}]}),/端点/);
 assert.throws(()=>branches22({...a,edges:[a.edges[0],{u:5,v:0}]}),/环路/);
 assert.throws(()=>branches22({...fork,edges:[...fork.edges.slice(0,2),{u:6,v:0}]}),/环路/);
 assert.throws(()=>branches22({...a,nodes:[{id:0,x:-1e308,y:0},{id:5,x:1e308,y:0}]}),/数值/);
});

test('精确枝长只随关联编辑更新，平移子树、添枝和删叶不污染原始权重',()=>{
 const exact=1+Number.EPSILON;
 const tree:Sketch22={...fork,edges:fork.edges.map(e=>({...e,sourceLength:exact}))};
 const lengths=(s:Sketch22)=>branches22(s).map(e=>e[2]);
 assert.deepEqual(lengths(tree),[exact,exact,exact]);
 assert.equal(move22(tree,5,[60,0]),tree);
 const moved=move22(tree,6,[120,60]);
 assert.deepEqual(moved.edges.map(e=>e.sourceLength),[exact,undefined,exact]);
 assert.deepEqual(lengths(moved),[exact,Math.hypot(60,60)/60,exact]);
 const mid=move22(tree,5,[60,10]);
 assert.deepEqual(mid.edges,fork.edges);
 const changed=resize22(tree,{u:0,v:5},.123456789);
 assert.deepEqual(lengths(changed),[.123456789,exact,exact]);
 assert.equal(resize22(changed,{u:0,v:5},.123456789),changed);
 assert.deepEqual(lengths(split22(tree,{u:0,v:5})),[exact/2,exact/2,exact,exact]);
 assert.deepEqual(lengths(prune22(grow22(tree,5,[17,65]),8)),[exact,exact,exact]);
 for(const sourceLength of [1.00000001,0,Infinity,NaN]){
  assert.throws(()=>branches22({...a,edges:[{...a.edges[0],sourceLength}]}),/长度/);
 }
});

test('极端坐标的加枝、拖点及调长失败不修改原树',()=>{
 const before=structuredClone(a);
 assert.throws(()=>move22(root,0,[1e308,10]),/坐标/);
 assert.throws(()=>grow22(a,0,[10,-1e308]),/坐标/);
 assert.throws(()=>resize22(a,a.edges[0],1e60),/坐标/);
 assert.deepEqual(a,before);
});
