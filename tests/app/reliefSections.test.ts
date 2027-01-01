import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sectionConstraints,type SectionGraph} from '../../src/app/reliefLetterPattern/sections';
import {sectionConflict} from '../../src/app/reliefLetterPattern/sectionConflict';
import {rotatedDrawing} from '../../src/app/reliefLetterPattern/rotatedDrawing';
import {generateRelief} from '../../src/app/reliefFold';
import {readReliefGrid} from '../../src/app/reliefGrid';
import {solveNumberLayerSat} from '../../src/core/numberLayerSat';

type V=[number,number,number];
function mesh(vertices:V[],faces:number[][]){
  const graph:SectionGraph={faces_vertices:faces,faces_edges:[],edges_vertices:[],edges_foldAngle:[]};
  const indices=new Map<string,number>();
  graph.faces_edges=faces.map(f=>f.map((a,i)=>{
    const b=f[(i+1)%f.length],key=[Math.min(a,b),Math.max(a,b)].join();
    const old=indices.get(key);
    if(old!==undefined){graph.edges_foldAngle[old]=90;return old;}
    const id=graph.edges_vertices.push([a,b])-1;
    indices.set(key,id);
    graph.edges_foldAngle.push(0);
    return id;
  }));
  return {vertices,graph};
}

function walls(swap:boolean){
  const vertices:V[]=[],faces:number[][]=[];
  for(const sign of [1,-1]){
    const i=vertices.length;
    const row=(y:number,z:number)=>vertices.push([0,y,z],[4,y,z]);
    row(sign,2);row(0,2);row(0,0);row(swap?-sign:sign,0);
    for(let k=i;k<i+6;k+=2)faces.push([k,k+1,k+3,k+2]);
  }
  const m=mesh(vertices,faces);
  return sectionConstraints(m.vertices,m.graph);
}

test('双壁上下口互换方向会强制相反的同面次序，改动平折符号也无法解除',()=>{
  const bad=walls(true);
  const conflict=sectionConflict(bad,true);
  assert.ok(conflict);
  assert.deepEqual(conflict.point.slice(0,2),[2,0]);
  assert.equal(conflict.roots.length,2);
  const [a,b]=conflict.roots;
  assert.equal(a.kind,'mixed');
  assert.equal(b.kind,'mixed');
  assert.equal(a.clauses[0][0],-b.clauses[0][0]);
  assert.deepEqual(bad.pairs[Math.abs(a.clauses[0][0])-1],[1,4]);
  assert.deepEqual(new Set(conflict.roots.map(r=>r.segment[0][2])),new Set([0,2]));
  assert.equal(sectionConflict(walls(false)),undefined);
});

test('两片底纸各有一道离开底板的折口，不能同时穿过另一片并互居其上',()=>{
  const m=mesh([
    [1,0,0],[6,0,0],[6,8,0],[1,8,0],[1,0,1],[1,8,1],
    [0,0,0],[5,0,0],[5,8,0],[0,8,0],[5,0,1],[5,8,1],
  ],[[0,1,2,3],[0,3,5,4],[6,7,8,9],[8,7,10,11]]);
  const data=sectionConstraints(m.vertices,m.graph),bad=sectionConflict(data);
  assert.ok(bad);
  assert.equal(bad.proof.length,2);
  assert.deepEqual(new Set(bad.roots.map(r=>r.segment[0][0])),new Set([1,5]));
  assert.equal(solveNumberLayerSat(data.pairs.length,data.rules.flatMap(r=>r.clauses)),'unsat');
});

test('共面折回与侧壁方向相反时报告两条根约束，反号后恢复一致',()=>{
  const m=mesh([
    [0,0,0],[2,0,0],[2,1,0],[0,1,0],[3,0,0],[3,1,0],[2,0,1],[2,1,1],
  ],[[0,1,2,3],[0,3,5,4],[2,1,6,7]]);
  const hinge=m.graph.faces_edges[0][3];
  m.graph.edges_foldAngle[hinge]=180;
  const bad=sectionConstraints(m.vertices,m.graph);
  const conflict=sectionConflict(bad);
  assert.ok(conflict);
  assert.deepEqual(new Set(conflict.roots.map(r=>r.kind)),new Set(['hinge','mixed']));
  assert.deepEqual(conflict.point,[2,.5,0]);
  assert.equal(sectionConflict(bad,true),undefined);
  m.graph.edges_foldAngle[hinge]=-180;
  assert.equal(sectionConflict(sectionConstraints(m.vertices,m.graph)),undefined);
});

test('凹口只计真实接触区间，分片保留原边和展平连接，不向图中写入辅助折线',()=>{
  const m=mesh([
    [0,0,0],[8,0,0],[8,8,0],[6,8,0],[6,2,0],[2,2,0],[2,8,0],[0,8,0],
    [-1,5,0],[9,5,0],[9,6,0],[-1,6,0],[-1,5,1],[9,5,1],
  ],[[0,1,2,3,4,5,6,7],[8,9,10,11],[9,8,12,13]]);
  const original=structuredClone(m.graph);
  const {graph,owners,rules}=sectionConstraints(m.vertices,m.graph);
  assert.deepEqual(m.graph,original);
  assert.deepEqual(graph.edges_vertices.slice(0,original.edges_vertices.length),original.edges_vertices);
  assert.ok(graph.edges_vertices.length>original.edges_vertices.length);
  assert.ok(graph.edges_foldAngle.slice(original.edges_vertices.length).every(a=>a===0));
  assert.ok(owners.slice(3).every(owner=>owner===0));
  const edge=original.faces_edges[1][0];
  const parts=rules.filter(r=>r.kind==='mixed'&&r.edges.includes(edge)&&r.faces.some(i=>owners[i]===0));
  let length=0;
  for(const {segment:[a,b]} of parts){
    assert.ok(Math.max(a[0],b[0])<=2||Math.min(a[0],b[0])>=6);
    length+=Math.abs(b[0]-a[0]);
  }
  assert.ok(Math.abs(length-4)<1e-5);
});

test('斜矩形与单立方的原始山谷通过截面必要条件',()=>{
  const tilted=rotatedDrawing([[[[1,4],[4,0],[8,3],[5,7]]]],12,'low');
  const cube=generateRelief({grid:readReliefGrid([[1]]),paperWidth:300,forceTerrain:false}).verified;
  for(const {vertices,graph} of [cube,{vertices:tilted.vertices,graph:tilted.g.graph}]){
    const result=sectionConstraints(vertices,graph);
    assert.ok(result.rules.some(r=>r.kind==='hinge'));
    assert.equal(sectionConflict(result),undefined);
    assert.ok(solveNumberLayerSat(result.pairs.length,result.rules.flatMap(r=>r.clauses)) instanceof Int8Array);
  }
});
