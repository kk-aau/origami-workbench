import test from 'node:test';
import assert from 'node:assert/strict';
import {createUnit,createGrid,fromCP,transformSketch,type TransformSpec} from '../../src/app/pattern/operations';
import {solveSketch} from '../../src/app/pattern/constraints';
import {arrayMesh,validateMesh} from '../../src/app/pattern/array';
import {encodePattern,decodePattern} from '../../src/app/pattern/document';
import {openHistory,commitHistory,travelHistory} from '../../src/app/pattern/history';
import {validateFaces} from '../../src/app/pattern/topology';
import {polygonArea} from '../../src/core/polygonArea';
import type {Doc} from '../../src/core/types';
import type {PatternDocument,XY} from '../../src/app/pattern/model';

function apply(doc:PatternDocument,options:Partial<TransformSpec>,selection:string[]=[]){
 return transformSketch({doc,selection,coords:solveSketch(doc).coords},
  {offset:[0,0],center:[0,0],scale:1,turn:0,copy:false,...options});
}
function positions(doc:PatternDocument){
 const coords=solveSketch(doc).coords;
 return doc.points.map(p=>coords[p.id]);
}

test('正多边形与方格可直接作为母网，共用格点和格边',()=>{
 for(const n of [3,4,5,6,24]){
  const doc=createUnit(n),vertices=positions(doc);
  assert.equal(doc.edges.length,n);
  assert.equal(doc.faces[0].points.length,n);
  assert.ok(polygonArea(vertices)>0);
  validateFaces(doc,solveSketch(doc).coords);
 }
 const d=createGrid(2,2);
 assert.deepEqual([d.points.length,d.edges.length,d.faces.length],[9,12,4]);
 assert.ok(d.faces.every(f=>f.points.includes(d.points[4].id)));
 assert.deepEqual(positions(d)[4],[.5,.5]);
 validateFaces(d,solveSketch(d).coords);
 for(const bad of [2,25,3.5,NaN])assert.throws(()=>createUnit(bad));
 for(const bad of [0,-2,1.5,32,Infinity])assert.throws(()=>createGrid(2,bad));
});

function source():Doc{
 const ring:XY[]=[[10,20],[210,20],[210,120],[10,120]];
 return {name:'矩形',paper:{width:220,height:140},segments:[
  ...ring.map((a,i)=>({id:'b'+i,a,b:ring[(i+1)%4],assignment:'B' as const,angle:null})),
  {id:'d',a:ring[0],b:ring[2],assignment:'M',angle:-180},
  {id:'x',a:ring[1],b:ring[3],assignment:'V',angle:180},
  {id:'aux',a:[30,0],b:[30,140],assignment:'A',angle:null}
 ]};
}
test('提取 CP 只保留真实分面，完整保留纵横比、交点和共享边',async()=>{
 const cp=source(),snapshot=structuredClone(cp),doc=await fromCP(cp);
 assert.deepEqual(cp,snapshot);
 assert.deepEqual([doc.points.length,doc.edges.length,doc.faces.length],[5,8,4]);
 const points=positions(doc);
 assert.ok(points.some(([x,y])=>x===.5&&y===.25));
 assert.ok(points.some(([x,y])=>x===1&&y===.5));
 assert.ok(doc.edges.every(e=>!('assignment' in e)));
});

test('空白、重合、悬边与孔洞 CP 都要拒绝，不补洞或截边',async()=>{
 const cp=source();
 await assert.rejects(fromCP({...cp,segments:[cp.segments.at(-1)!]}),/没有/);
 await assert.rejects(fromCP({...cp,segments:[...cp.segments,{...cp.segments[0],id:'extra'}]}),/重复|重合/);
 await assert.rejects(fromCP({...cp,segments:[...cp.segments,{id:'open',a:[10,20],b:[50,80],assignment:'V',angle:180}]}),/悬边|无法|不完整/);
 const outline=cp.segments.slice(0,4);
 const holes=outline.map(({a,b,...s})=>({...s,id:'h'+s.id,a:[a[0]/2+50,a[1]/2+40] as XY,b:[b[0]/2+50,b[1]/2+40] as XY}));
 await assert.rejects(fromCP({...cp,segments:[...outline,...holes]}),/孔洞|带孔/);
});

test('先沿任意轴镜像，再绕中心缩放旋转，最后平移，保留面向与格矢',()=>{
 const d=createUnit(4);
 d.array.kind='grid';
 const before=structuredClone(d);
 const {doc}=apply(d,{axis:[[0,0],[1,1]],center:[1,1],scale:2,turn:90,offset:[2,3]});
 const coords=solveSketch(doc).coords;
 const expected=[[5,2],[3,2],[3,4],[5,4]];
 positions(doc).forEach(([x,y],i)=>assert.ok(Math.hypot(x-expected[i][0],y-expected[i][1])<1e-12));
 assert.ok(polygonArea(doc.faces[0].points.map(id=>coords[id]))>0);
 assert.ok(Math.abs(Number(doc.array.ux)+2)<1e-12&&Math.abs(Number(doc.array.vy)-2)<1e-12);
 assert.deepEqual(d,before);
});

test('局部移动按共享点去重，已有约束不能带动未选中点',()=>{
 const d=createGrid(2,1),[a,b]=d.points;
 d.constraints=[{id:'dist',kind:'distance',points:[a.id,b.id],value:.5}];
 const before=structuredClone(d);
 const moved=apply(d,{offset:[0,.2]},[d.edges[0].id,b.id]).doc;
 assert.deepEqual(positions(moved).slice(0,3),[[0,.2],[.5,.2],[1,0]]);
 assert.deepEqual(d,before);
 assert.throws(()=>apply(d,{offset:[.1,0]},[a.id]),/约束/);
 assert.throws(()=>apply(d,{scale:2}),/约束/);
 assert.deepEqual(d,before);
});

test('镜像复制共用一条接缝，复制面覆盖，原图点公式、锁定与约束保留',()=>{
 const d=createUnit(4),[a,b]=d.points,f=d.faces[0];
 a.x='0';b.locked=true;
 d.constraints=[{id:'dist',kind:'distance',points:[a.id,b.id],value:1}];
 d.fold.overrides[f.id]={width:.15,tilt:45,offset:0,assignment:'M'};
 const before=structuredClone(d);
 const {doc,selection}=apply(d,{axis:[[1,0],[1,1]],copy:true},[f.id]);
 assert.deepEqual([doc.points.length,doc.edges.length,doc.faces.length],[6,7,2]);
 assert.equal(doc.faces[1].points.filter(p=>f.points.includes(p)).length,2);
 assert.deepEqual(selection,[doc.faces[1].id]);
 assert.deepEqual(doc.fold.overrides[selection[0]],d.fold.overrides[f.id]);
 assert.notEqual(doc.fold.overrides[selection[0]],d.fold.overrides[f.id]);
 assert.deepEqual(doc.constraints,d.constraints);
 assert.deepEqual(doc.points.slice(0,4),d.points);
 assert.ok(doc.points.slice(4).every(p=>!p.locked&&typeof p.x==='number'));
 assert.deepEqual(d,before);
});

test('圆、构造直线与点可单独复制，拒绝丢失实例来源和破坏公式、锁定或几何',()=>{
 const d=createUnit(4),[a,b]=d.points;
 d.circles=[{id:'circle',center:a.id,through:b.id}];
 d.edges.push({id:'line',kind:'line',a:a.id,b:b.id});
 const result=apply(d,{offset:[3,0],copy:true},['circle','line']).doc;
 assert.equal(result.circles[1].center,result.edges.at(-1)!.a);
 assert.equal(result.points.length,6);
 assert.equal(result.faces.length,1);
 assert.throws(()=>apply(d,{axis:[[0,0],[0,0]]}),/轴/);
 for(const scale of [0,-1,Infinity,NaN])assert.throws(()=>apply(d,{scale}));
 assert.throws(()=>apply(d,{offset:[1,0]},[a.id]),/退化|零|重合/);
 assert.throws(()=>apply(d,{offset:[1,0]},['face@grid:0:1']),/关联|实例/);
 d.array.kind='radial';d.array.turn=45;
 assert.throws(()=>apply(d,{axis:[[1,0],[1,1]]}),/交叉|接缝|重叠/);
 d.array.count=4;d.array.turn=90;
 const radial=apply(d,{axis:[[1,0],[1,1]]}).doc.array;
 assert.deepEqual([radial.cx,radial.cy,radial.turn],[2,0,-90]);
 d.array.turn='90';
 assert.throws(()=>apply(d,{axis:[[1,0],[1,1]]}),/公式/);
 b.locked=true;a.x='0';
 assert.throws(()=>apply(d,{offset:[2,0]},[b.id]),/锁定/);
 assert.throws(()=>apply(d,{offset:[2,0]},[a.id]),/公式/);
});

test('斜格旋转四次返回原图，镜像后格阵保留共边并能保存重开',()=>{
 const d=createUnit(4);
 d.points[2].x=1.25;d.points[3].x=.25;
 d.array.kind='grid';d.array.vx=.25;
 let current=d;
 for(let i=0;i<4;i++){
  current=apply(current,{turn:90,center:[.5,.5]}).doc;
  const m=arrayMesh(current,solveSketch(current).coords,Number);
  validateMesh(m);
  assert.deepEqual([m.vertices.length,m.faces.length],[9,4]);
 }
 assert.deepEqual(positions(current),positions(d));
 const mirrored=apply(current,{axis:[[.5,.5],[1.25,1]],turn:37,scale:1.6,offset:[3,4]}).doc;
 const restored=decodePattern(encodePattern(mirrored));
 assert.deepEqual(restored,mirrored);
 const mesh=arrayMesh(restored,solveSketch(restored).coords,Number);
 validateMesh(mesh);
 assert.equal(mesh.vertices.length,9);
 assert.deepEqual(mesh.sourceIds,Array(4).fill(d.faces[0].id));
});

test('局部修改不还原已求解的邻点，复制也不改写原图初值',()=>{
 const d=createUnit(4),[a,b,c]=d.points;
 d.constraints=[{kind:'horizontal',points:[a.id,b.id],id:'h'}];
 b.y=.1;
 const before=positions(d);
 const moved=apply(d,{offset:[0,.1]},[c.id]).doc;
 assert.deepEqual(positions(moved).slice(0,2),before.slice(0,2));
 const copy=apply(d,{offset:[0,2],copy:true},[d.faces[0].id]).doc;
 assert.deepEqual(copy.points.slice(0,4),d.points);
 assert.deepEqual(positions(copy).slice(4),before.map(([x,y])=>[x,y+2]));
});

test('多次预览无副作用，合并变换只需撤销一次，重做恢复相同标识',()=>{
 const start=openHistory(createUnit(4));
 const d=start.present.doc;
 const snapshot=structuredClone(d);
 for(const turn of [10,20,30])apply(d,{turn,offset:[2,1],scale:.5,copy:true});
 assert.deepEqual(start.present.doc,snapshot);
 assert.equal(start.past.length,0);
 const edit=apply(d,{turn:45,offset:[2,1],scale:.5,copy:true});
 const end=commitHistory(start,edit.doc);
 assert.equal(end.past.length,1);
 const previous=travelHistory(end,'undo');
 assert.deepEqual(previous.present.doc,snapshot);
 assert.deepEqual(travelHistory(previous,'redo').present.doc,end.present.doc);
});
