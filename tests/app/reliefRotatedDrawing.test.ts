import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Point} from '../../src/core/types';
import {importDocument} from '../../src/core/formats';
import {reliefFoldFile} from '../../src/app/reliefExport';
import {rotatedDrawing} from '../../src/app/reliefLetterPattern/rotatedDrawing';
import {verifyLetterSurface} from '../../src/app/reliefLetterSurface';
import {letterLayers} from '../../src/app/reliefLetterDepth';
import {reconstruct} from '../../src/app/reliefVerification';

const mm=([x,y]:Point):Point=>[(x+1)*12,(y+1)*12];
const cross:Point[]=[[1,2],[2,1],[6,5],[10,1],[11,2],[7,6],[11,10],[10,11],[6,7],[2,11],[1,10],[5,6]];
for(const rise of ['low','high'] as const)test('斜十字 · '+rise+' 由单张矩形纸折回原画板，四臂连续且交点没有内部侧壁',()=>{
  const {doc,g,vertices,outline,footprint,wall}=rotatedDrawing([[cross]],12,rise);
  assert.deepEqual(footprint,{width:168,height:168});
  assert.equal(wall,rise==='low'?2:4);
  const check=verifyLetterSurface(vertices,g.faces,[cross.map(mm)],footprint,wall);
  assert.equal(check.walls,12);
  const covered=verifyLetterSurface(vertices,g.faces,outline,footprint,wall);
  assert(Math.abs(check.roofArea-covered.roofArea)<1e-6);
  assert(letterLayers(vertices,g.faces,g).roofPeak>0);
  const restored=reconstruct(importDocument(reliefFoldFile(doc,g.graph),'fold').doc);
  assert(restored.maxError<1e-7);
  assert.equal(restored.faces.length,g.faces.length);
  assert.equal(g.cp.length+g.faces.length-g.graph.edges_vertices.length,1);
});

test('偏心菱形环 · 保留内孔、内壁和左上外缘的落点',()=>{
  const outer:Point[]=[[6,0],[12,6],[6,12],[0,6]],hole:Point[]=[[6,2],[2,6],[6,10],[10,6]];
  const {g,vertices,outline,footprint,wall}=rotatedDrawing([[outer,hole]],16,'high');
  assert.deepEqual(footprint,{width:216,height:216});
  const {roofArea,walls}=verifyLetterSurface(vertices,g.faces,outline,footprint,wall);
  assert.equal(walls,8);
  assert(Math.abs(roofArea-40*144)<1e-6);
  const top=vertices.filter(p=>Math.abs(p[2]-wall)<1e-7);
  for(const [x,y] of [...outer,...hole].map(mm))assert(top.some(([u,v])=>Math.hypot(x-u,y-v)<1e-7));
});

test('非 45° 斜笔 · 3∶4 方向与偏心位置不变',()=>{
  const poly:Point[]=[[1,4],[4,0],[8,3],[5,7]];
  const {vertices,g,footprint,wall}=rotatedDrawing([[poly]],12,'low');
  const {roofArea}=verifyLetterSurface(vertices,g.faces,[poly.map(mm)],footprint,wall);
  assert(Math.abs(roofArea-25*144)<1e-6);
});

test('分离的菱形 · 斜交点与窄缝保留原位，角点碰触能定位到原画板',()=>{
  const a:Point[]=[[1,3],[3,1],[5,3],[3,5]];
  const b:Point[]=[[3.25,5.25],[5.25,3.25],[7.25,5.25],[5.25,7.25]];
  const {vertices,g,footprint,wall}=rotatedDrawing([[a],[b]],12,'low');
  assert(Math.abs(wall-Math.SQRT2)<1e-7);
  const target=[a.map(mm),b.map(mm)];
  assert.equal(verifyLetterSurface(vertices,g.faces,target,footprint,wall).walls,8);
  assert.throws(()=>rotatedDrawing([[a],[[[5,3],[7,1],[9,3],[7,5]]]],12,'low'),{
    message:/角点/,point:[5,3],
  });
});

test('混合斜率 · 失败指向原图的边起点',()=>{
  assert.throws(()=>rotatedDrawing([[[[3,1],[6,4],[6,8],[1,3]]]],12,'low'),{
    message:/既不平行也不垂直/,point:[6,4],
  });
});

test('斜十字自定凸高 · 原纸收边后比例不变，范围端点可导出并重建',()=>{
  const low=rotatedDrawing([[cross]],12,'low'),high=rotatedDrawing([[cross]],12,'high');
  const [min,max]=low.ratioRange;
  assert.deepEqual(high.ratioRange,low.ratioRange);
  assert(min<2/low.doc.paper.width&&max>4/high.doc.paper.width);
  for(const ratio of [min,.0103,max]){
    const {g,vertices,wall,footprint,doc}=rotatedDrawing([[cross]],12,'high',ratio);
    assert.deepEqual(footprint,low.footprint);
    assert(Math.abs(wall/doc.paper.width-ratio)<1e-12);
    assert.equal(verifyLetterSurface(vertices,g.faces,[cross.map(mm)],footprint,wall).walls,12);
    const restored=reconstruct(importDocument(reliefFoldFile(doc,g.graph),'fold').doc);
    assert(restored.maxError<1e-7);
    assert.equal(restored.faces.length,g.faces.length);
  }
  for(const ratio of [min/2,max*1.1,NaN]){
    assert.throws(()=>rotatedDrawing([[cross]],12,'low',ratio),{message:/凸高超出范围/,ratioRange:[min,max]});
  }
});
