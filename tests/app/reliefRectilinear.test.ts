import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {GridRegions} from '../../src/app/hanziGridShape';
import {rectilinear} from '../../src/app/reliefLetterPattern/rectilinear';
import {verifyLetterSurface} from '../../src/app/reliefLetterSurface';
import {polygonArea} from '../../src/core/polygonArea';
import type {Point} from '../../src/core/types';

const box=(x:number,y:number,u:number,v:number):Point[]=>[[x,y],[u,y],[u,v],[x,v]];
const close=(a:number,b:number)=>assert(Math.abs(a-b)<1e-7,`${a} vs ${b}`);

function verify(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  const fold=rectilinear(regions,size,rise,heightRatio);
  const {vertices,outline,g,footprint,wall}=fold;
  const area=regions.flat().reduce((sum,ring)=>sum+polygonArea(ring),0)*144;
  const {roofArea,walls}=verifyLetterSurface(vertices,g.faces,outline,footprint,wall);
  assert(g.maxError<1e-7);
  assert.equal(g.faces.length+g.cp.length-g.graph.edges_vertices.length,1);
  assert.deepEqual(footprint,{width:(size+2)*12,height:(size+2)*12});
  assert(outline.every(r=>r.length===4&&polygonArea(r)>0));
  close(outline.reduce((sum,r)=>sum+polygonArea(r),0),area);
  close(roofArea,area);
  close(Math.min(...vertices.map(p=>p[2])),0);
  close(Math.max(...vertices.map(p=>p[2])),wall);
  return {...fold,walls};
}

for(const rise of ['low','high'] as const){
  test('正交浮雕 · '+rise+' 空心框、框内独立笔画和边缘余纸',()=>{
    const frame=[box(0,0,12,12),box(.5,.5,11.5,11.5).reverse()];
    const {wall,outline,walls}=verify([frame,[box(4,3,7,9)]],12,rise);
    assert.equal(walls,12);
    assert.equal(wall,rise==='low'?2:4);
    assert.equal(outline.length,5);
    assert(outline.some(p=>p[0][0]===12&&p[0][1]===12));
    assert(outline.some(p=>p[0][0]===60&&p[0][1]===48));
  });

  test('正交浮雕 · '+rise+' 同一水平线和垂直线存在反向收褶',()=>{
    const {doc,walls,wall}=verify([[box(1,2,4,4)],[box(4,6,8,10)],[box(9,4,11,11)]],13,rise);
    assert.equal(walls,12);
    // 每轴各有五个不同落点，其中一个需要拆成两道反向收褶。
    assert.deepEqual(doc.paper,{width:180+wall*6,height:180+wall*6});
  });
}

test('正交浮雕 · 四分格和非均匀格距保持精确，凹角不补格',()=>{
  const hook:Point[]=[[.25,.25],[.5,.25],[.5,5.15],[8.875,5.15],[8.875,6.5],[.25,6.5]];
  const {outline,walls,wall}=verify([[hook]],14,'high');
  close(wall,2);
  assert.equal(walls,6);
  const seam=(5.15+1)*12;
  assert.deepEqual(outline,[box(15,15,18,seam),box(15,seam,118.5,90)]);
});

test('正交浮雕 · 适配其他网格及旋转部件的非整数纸幅，同一直边允许中间点',()=>{
  for(const size of [15,16,24.5]){
    const {outline}=verify([[[[2,1],[4,1],[4,5],[3,5],[2,5],[2,2.5]]]],size,'low');
    assert.deepEqual(outline,[box(36,24,60,72)]);
  }
});

test('正交浮雕 · 对角相接返回原网格位置，斜线拒绝台阶化',()=>{
  const errorAt=(point:Point)=> (e:unknown)=>{
    assert(e instanceof Error&&'point' in e);
    assert.deepEqual(e.point,point);
    return true;
  };
  assert.throws(()=>rectilinear([[box(1,1,3.25,4.25)],[box(3.25,4.25,7,9)]],12,'high'),errorAt([3.25,4.25]));
  assert.throws(()=>rectilinear([[[[0,0],[2,1],[0,1]]]],12,'low'),errorAt([0,0]));
  assert.throws(()=>rectilinear([],12,'low'),/画出笔画/);
});

test('自定凸高 · 反向收褶分别占用原纸宽度，调节后轮廓和底板不变',()=>{
  const ink=[[box(1,2,4,4)],[box(4,6,8,10)],[box(9,4,11,11)]];
  const low=verify(ink,13,'low'),high=verify(ink,13,'high');
  const [min,max]=low.ratioRange;
  assert.deepEqual(low.ratioRange,high.ratioRange);
  assert(min<low.wall/low.doc.paper.width&&max>high.wall/high.doc.paper.width);
  for(const ratio of [min,.0175,max]){
    const {doc,wall,outline,footprint}=verify(ink,13,'low',ratio);
    close(doc.paper.width,180+wall*6);
    close(wall/doc.paper.width,ratio);
    assert.deepEqual(outline,low.outline);
    assert.deepEqual(footprint,low.footprint);
  }
  for(const invalid of [NaN,Infinity,0,min/2,max*1.01]){
    assert.throws(()=>rectilinear(ink,13,'high',invalid),{message:/凸高超出范围/,ratioRange:[min,max]});
  }
});

test('自定凸高 · 由最窄笔画或孔洞间距约束上限',()=>{
  const ink=[[box(0,0,12,12),box(.25,.25,11,11).reverse()]];
  const {ratioRange}=verify(ink,12,'high');
  const {wall,walls}=verify(ink,12,'low',ratioRange[1]);
  assert(wall>2&&wall<3);
  assert.equal(walls,8);
  assert.throws(()=>rectilinear(ink,12,'high',3/(168+4*3)),/凸高超出范围/);
});
