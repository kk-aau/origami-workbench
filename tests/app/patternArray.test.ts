import test from 'node:test';
import assert from 'node:assert/strict';
import {arrayMesh,detachMesh,inferLattice,validateMesh} from '../../src/app/pattern/array';
import {blankPattern,type PatternDocument,type XY} from '../../src/app/pattern/model';
import {spiralMesh} from '../../src/app/pattern/spiral';
import {polygonArea} from '../../src/core/polygonArea';

function sketch(vertices:XY[]=[[0,0],[1,0],[1,1],[0,1]],faces=[vertices.map((_,i)=>i)]){
 const doc=blankPattern();
 doc.points=vertices.map(([x,y],i)=>({id:'p'+i,x,y}));
 doc.faces=faces.map((ring,i)=>({id:'f'+i,points:ring.map(k=>'p'+k)}));
 return doc;
}
const coords=(doc:PatternDocument)=>Object.fromEntries(doc.points.map(p=>[p.id,[Number(p.x),Number(p.y)] as XY]));
const build=(doc:PatternDocument)=>arrayMesh(doc,coords(doc),Number);

test('空白和未成面草稿无需计算阵列参数，缺点和零边不补齐',()=>{
 const d=sketch([],[]);
 d.array.kind='grid';
 assert.deepEqual(arrayMesh(d,{},()=>{throw Error()}),{vertices:[],faces:[],faceIds:[],sourceIds:[]});
 assert.throws(()=>validateMesh(build(d)),/面/);
 const bad=sketch();
 bad.points.pop();
 assert.throws(()=>build(bad),/p3/);
 assert.throws(()=>build(sketch([[0,0],[0,0],[1,1]])),/零|重合/);
});

test('斜格 2×2 保留共享顶点和面来源，改行列不改变既有实例 ID',()=>{
 const d=sketch([[0,0],[1,0],[1.25,1],[.25,1]]);
 const grid=inferLattice(d,coords(d));
 assert.deepEqual(grid,{ux:1,uy:0,vx:.25,vy:1});
 d.array={...d.array,kind:'grid',...grid,columns:'n'};
 const mesh=arrayMesh(d,coords(d),x=>x==='n'?2:Number(x));
 validateMesh(mesh);
 assert.equal(mesh.vertices.length,9);
 assert.deepEqual(mesh.sourceIds,['f0','f0','f0','f0']);
 assert.deepEqual(mesh.faceIds,['f0@grid:0:0','f0@grid:1:0','f0@grid:0:1','f0@grid:1:1']);
 assert.ok(mesh.faces.every(r=>r.includes(2)));
 assert.deepEqual(mesh.vertices[2],[1.25,1]);
 d.array.columns=3;
 assert.ok(mesh.faceIds.every(id=>build(d).faceIds.includes(id)));
 d.array.vx=0;
 assert.throws(()=>build(d),/重叠|接缝|交叉/);
});

test('由完整外环和边上分点推导周期，拒绝非平行四边形、未对应的接缝和中空母网',()=>{
 const d=sketch([[0,0],[1,0],[2,0],[2,1],[1,1],[0,1]],[[0,1,4,5],[1,2,3,4]]);
 assert.deepEqual(inferLattice(d,coords(d)),{ux:2,uy:0,vx:0,vy:1});
 d.points[4].x=.9;
 assert.throws(()=>inferLattice(d,coords(d)),/手动/);
 const triangle=sketch([[0,0],[1,0],[1,1]]);
 assert.throws(()=>inferLattice(triangle,coords(triangle)),/手动/);
 const annulus=sketch([[0,0],[3,0],[3,3],[0,3],[1,1],[2,1],[2,2],[1,2]],
  [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]);
 assert.throws(()=>validateMesh(build(annulus)),/孔洞/);
});

test('旋转与交替镜像保持方向、共边和指定旋转中心，递推应用逐步倍率',()=>{
 const d=sketch([[2,3],[2,4],[3,3]]);
 d.array={...d.array,kind:'radial',cx:2,cy:3,count:4,turn:90};
 for(const mirror of [false,true]){
  d.array.mirror=mirror;
  const m=build(d);
  validateMesh(m);
  assert.equal(m.vertices.length,5);
  assert.ok(m.faces.every(r=>polygonArea(r.map(i=>m.vertices[i]))>0));
 }
 d.array={...d.array,kind:'spiral',mirror:false,scale:.5,count:3};
 const m=build({...d,points:d.points.map(p=>({...p,x:Number(p.x)+2}))});
 assert.deepEqual(m.faceIds,['f0@spiral:0','f0@spiral:1','f0@spiral:2']);
 assert.deepEqual(m.faces.map(r=>m.vertices[r[0]]),[[4,3],[2,4],[1.5,3]]);
 assert.throws(()=>validateMesh(m),/连通|接缝/);
 d.array.scale=0;
 assert.throws(()=>build(d),/缩放|倍率/);
});

test('格阵交替镜像反转面组位置，首单元与镜面边保持对应',()=>{
 const d=sketch([[0,0],[1,0],[1,1],[0,1]],[[0,1,2],[2,3,0]]);
 d.array={...d.array,kind:'grid',mirror:true};
 const m=build(d);
 validateMesh(m);
 assert.equal(m.vertices.length,9);
 assert.deepEqual(m.vertices[m.faces[2][0]],[2,0]);
 assert.equal(m.faces[0].filter(i=>m.faces[2].includes(i)).length,2);
});

test('交叉、T 接、重复面与内含面均不可生成，凹面保留',()=>{
 const bad=(p:XY[],f?:number[][])=>assert.throws(()=>build(sketch(p,f)),/交叉|重叠|接缝|面积|退化/);
 bad([[0,0],[1,1],[0,1],[1,0]]);
 bad([[0,0],[1,0],[1,1],[0,1]],[[0,1,2],[2,1,0]]);
 const outer:XY[]=[[0,0],[2,0],[2,2],[0,2]];
 for(const extra of [[[1,0],[1,-1],[2,-1]],[[.5,.5],[1,.5],[1,1]],[[1,-1],[1,1],[3,1]]] as XY[][])
  bad([...outer,...extra],[[0,1,2,3],[4,5,6]]);
 bad(outer,[[0,1,2,3],[0,2,3]]);
 validateMesh(build(sketch([[0,0],[2,0],[1,.5],[2,1],[0,1]])));
});

test('分离与仅点接触可预览、可解关联，严格生成拒绝；超限与失败保留原稿',()=>{
 const d=sketch();
 d.array={...d.array,kind:'grid',rows:1,ux:2};
 for(const [ux,uy] of [[2,0],[1,1]]){
  Object.assign(d.array,{ux,uy});
  const mesh=build(d);
  assert.equal(detachMesh(d,mesh).faces.length,2);
  assert.throws(()=>validateMesh(mesh),/连通|接缝|非流形/);
 }
 for(const columns of [0,1.2,193,Infinity]){
  d.array.columns=columns;
  const original=structuredClone(d);
  assert.throws(()=>build(d),/正整数|192|有限/);
  assert.deepEqual(d,original);
 }
});

test('解关联支持阵列与真实螺旋母网，继承来源覆盖且实例优先，快照独立可撤销',()=>{
 for(const source of ['sketch','spiral'] as const){
  const d=sketch();
  d.source=source;
  d.array.kind='grid';
  const m=source==='sketch'?build(d):spiralMesh(d.spiral,Number).mesh;
  const settings={width:.15,tilt:45,offset:0,assignment:'M' as const};
  d.fold.overrides={[m.sourceIds[0]]:settings,[m.faceIds[1]]:{...settings,width:.3}};
  const original=structuredClone(d);
  const next=detachMesh(d,m);
  assert.equal(next.source,'sketch');
  assert.equal(next.array.kind,'single');
  assert.equal(next.edges.length,m.vertices.length+m.faces.length-1);
  assert.equal(next.fold.overrides[next.faces[0].id].width,.15);
  assert.equal(next.fold.overrides[next.faces[1].id].width,.3);
  assert.equal(next.fold.overrides[next.faces[2].id].width,.15);
  const reloaded=build(next);
  validateMesh(reloaded);
  assert.deepEqual(reloaded.vertices,m.vertices);
  assert.deepEqual(reloaded.faces,m.faces);
  next.points[0].x=10;
  next.fold.overrides[next.faces[0].id].width=1;
  assert.deepEqual(d,original);
  assert.equal(next.fold.overrides[next.faces[2].id].width,.15);
 }
});

test('大格阵完整保留，独立草图超限时不截断、不修改原稿',()=>{
 const d=sketch();
 d.array={...d.array,kind:'grid',columns:16,rows:12};
 const original=structuredClone(d),mesh=build(d);
 assert.equal(mesh.vertices.length,17*13);
 assert.equal(mesh.faces.length,192);
 assert.equal(mesh.faceIds.at(-1),'f0@grid:15:11');
 validateMesh(mesh);
 assert.throws(()=>detachMesh(d,mesh),/96/);
 assert.deepEqual(d,original);
 d.array.columns=17;
 assert.throws(()=>build(d),/192/);
});

test('同顶点内嵌弦、同向折返和退化格矢不能绕过验证，非连续接缝不可强行合并',()=>{
 const hex:XY[]=[[0,0],[1,0],[2,1],[1,2],[0,2],[-1,1]];
 assert.throws(()=>build(sketch(hex,[[0,1,2,3,4,5],[0,2,4]])),/重叠/);
 assert.throws(()=>build(sketch([[0,0],[2,0],[1,0],[1,1],[0,1]])),/接缝|交叉/);
 const d=sketch();
 d.array={...d.array,kind:'grid',vx:2,vy:0};
 assert.throws(()=>build(d),/共线/);
 d.array={...d.array,rows:1,ux:1.000001};
 const m=build(d);
 assert.equal(m.vertices.length,8);
 assert.throws(()=>validateMesh(m),/连通/);
});

test('远离原点的顺时针斜格和有负分量的周期不丢失首点，改向后仅生成单元',()=>{
 const d=sketch([[1e8,1e8],[1e8-.25,1e8+1],[1e8+.75,1e8+1],[1e8+1,1e8]]);
 const lattice=inferLattice(d,coords(d));
 assert.deepEqual(lattice,{ux:1,uy:0,vx:-.25,vy:1});
 d.array={...d.array,kind:'grid',...lattice};
 const mesh=build(d);
 assert.deepEqual(mesh.vertices[mesh.faces[0][0]],[1e8,1e8]);
 validateMesh(mesh);
 d.array.kind='single';
 const m=arrayMesh(d,coords(d),()=>{throw Error()});
 assert.deepEqual(m.faceIds,['f0']);
 assert.deepEqual(m.sourceIds,['f0']);
 assert.deepEqual(m.faces,[[0,3,2,1]]);
});
