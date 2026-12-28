import test from 'node:test';
import assert from 'node:assert/strict';
import {createGrid,createUnit} from '../../src/app/pattern/operations';
import {alignSharedVertex,problemFaces,repairOptions,describeIssue} from '../../src/app/pattern/repairs';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {commitHistory,openHistory,travelHistory} from '../../src/app/pattern/history';

function displaced(){
  const doc=createGrid(2,2);
  doc.points[4].x=.51;
  doc.fold.method='tile';
  return doc;
}
test('四面独立推导同一共点，试算不改原稿，应用可一次撤回',()=>{
  const doc=displaced(),prior=structuredClone(doc),result=evaluatePattern(doc);
  const options=repairOptions(doc,result.coords,result.mesh,[]);
  const align=options.find(o=>o.label.includes('P5'))!.candidate;
  const uniform=options.find(o=>o.label==='统一扭转')!.candidate;
  assert.deepEqual(doc,prior);
  assert.deepEqual(align.points[4],{...doc.points[4],x:.5});
  assert.deepEqual(align.points.filter((_,i)=>i!==4),doc.points.filter((_,i)=>i!==4));
  assert.equal(align.fold.method,'tile');
  assert.equal(uniform.fold.method,'uniform');assert.deepEqual(uniform.points,doc.points);
  const base=openHistory(doc);
  const committed=commitHistory(base,align);
  assert.deepEqual(travelHistory(committed,'undo').present.doc,prior);
});
test('斜格也能推导，但不猜测不一致、锁定、公式或受约束的点',()=>{
  const doc=displaced();
  for(const p of doc.points)p.x=Number(p.x)+Number(p.y)/4;
  const {coords}=evaluatePattern(doc);
  assert.equal(alignSharedVertex(doc,coords)?.candidate.points[4].x,.625);
  const p=doc.points[4];
  p.locked=true;assert.equal(alignSharedVertex(doc,coords),undefined);delete p.locked;
  p.x='0.635';assert.equal(alignSharedVertex(doc,coords),undefined);p.x=.635;
  doc.constraints.push({id:'h',kind:'horizontal',points:[doc.points[3].id,p.id]});
  assert.equal(alignSharedVertex(doc,coords),undefined);doc.constraints=[];
  coords[doc.points[0].id][0]+=.001;
  assert.equal(alignSharedVertex(doc,coords),undefined);
});
test('源面从一开始计数，边号不能冒充面号，定位不匹配时拒绝',()=>{
  const doc=displaced(),{mesh}=evaluatePattern(doc);
  assert.deepEqual(problemFaces(doc,mesh,'镶嵌生成失败：源面 2、4（分别为第 1、3 边）：接缝错位。'),[doc.faces[1].id,doc.faces[3].id]);
  assert.deepEqual(problemFaces(doc,mesh,'源面 1：未通过。'),[doc.faces[0].id]);
  for(const m of ['源面 0：','源面 1、7：','第 3 条边','源面 1'])
    assert.deepEqual(problemFaces(doc,mesh,m),[]);
  doc.fold.method='uniform';
  assert.deepEqual(problemFaces(doc,mesh,'源面 1：'),[]);
});
test('仅显式试算原边界才取消内切，单面试算逐块会保留纸形和边距',()=>{
  const doc=createUnit(4);
  doc.fold.paper={fit:'inscribed',shape:'square',margin:.1};
  const {coords,mesh}=evaluatePattern(doc);
  const [a,b]=repairOptions(doc,coords,mesh,[]);
  assert.equal(a.candidate.fold.paper,undefined);
  assert.deepEqual(b.candidate.fold.paper,doc.fold.paper);
  assert.equal(b.candidate.fold.method,'tile');
  assert.equal(doc.fold.method,'uniform');
});
test('诊断按当前草图的真实编号解释内部标识，陌生的编号原样保留',()=>{
  const d=createUnit(4);d.array.kind='grid';
  const {mesh}=evaluatePattern(d);
  const other='p-'+crypto.randomUUID();
  assert.equal(describeIssue(d,'点 '+d.points[1].id+'、'+mesh!.faceIds[2]+' 与 '+other,mesh),'点 P2、实例 3 与 '+other);
});
