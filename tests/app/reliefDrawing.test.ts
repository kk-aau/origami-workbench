import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankRows,brushStroke,gridPoint,type GridGlyph} from '../../src/app/hanziGrid';
import {addPolygon,applyMask,gridShapeRegions,shapeArea} from '../../src/app/hanziGridPaint';
import {copyShape,type GridShape} from '../../src/app/hanziGridShape';
import {newRelief,reliefView} from '../../src/app/reliefDesign';
import {newDrawingDesign,newLetterDesign,readReliefFile,writeReliefFile} from '../../src/app/reliefLetterDesign';
import {generateReliefLetter,letterSVG} from '../../src/app/reliefLetter';
import {reliefFoldFile,reliefOBJ} from '../../src/app/reliefExport';
import {generationFileTool} from '../../src/app/generationTools';
import {reconstruct} from '../../src/app/reliefVerification';
import {importDocument} from '../../src/core/formats';
import {rectilinear} from '../../src/app/reliefLetterPattern/rectilinear';
import {polygonArea} from '../../src/core/polygonArea';
import type {Point} from '../../src/core/types';

const blank=()=>({rows:blankRows(24)});
const polygon=(p:Point[])=>addPolygon(blank(),p,'none');
const draw=(shape:GridShape)=>newDrawingDesign(newRelief(),12,shape);
const view=reliefView();
const equal=(a:number,b:number,t=1e-6)=>assert(Math.abs(a-b)<t,`${a} 与 ${b} 不符`);
const mixed=polygon([[1,1],[4,4],[8,1],[9,9],[6,10],[5,6],[2,11]]);
const diagonal=polygon([[2,2],[3,2],[10,9],[9,9]]);
const hole=addPolygon(polygon([[6,1],[11,3],[10,9],[5,11],[1,6]]),[[3,5],[5,8],[8,7],[8,4]],'none',true);

test('v4 自绘字稿独立于来源汉字，保存保留原交点、洞口和毫米高度',()=>{
  const glyph:GridGlyph={char:'爱',source:'manual',...copyShape(hole)};
  const d={...newDrawingDesign(newRelief(),12,glyph,glyph.char),heightRatio:3/300};
  glyph.rows[0]='f'.repeat(24);glyph.regions![0][0][0][0]=0;
  assert.deepEqual(d.shape,hole);assert.equal(gridShapeRegions(d.shape)[0].length,2);
  const file=writeReliefFile(d,view);
  assert.equal(generationFileTool(file),'relief');
  assert.deepEqual(readReliefFile(file),{design:d,view});
  assert(!file.includes('"source"'));
  const obj=JSON.parse(file);assert.equal(obj.version,4);
  for(const patch of [{shape:null},{size:15},{kind:'letter'},{text:'a/b'},{heightRatio:-1},{heightRatio:1},
      {cells:[[1]]},{version:3},{shape:{...hole,regions:[[[[0,0],[10,0],[15,5]]]]}}]){
    assert.throws(()=>readReliefFile(JSON.stringify({...obj,...patch})));
  }
  const empty=draw(blank());
  assert.deepEqual(readReliefFile(writeReliefFile(empty,view)).design,empty);
  assert.throws(()=>generateReliefLetter(empty),/请先/);
});

test('整格、半格和连点轮廓取并集，右键擦除对矢量笔画同样有效',()=>{
  const at=gridPoint(3.45,3.4,12),foot=brushStroke(blankRows(24),at,at,'cell');
  const before=copyShape(diagonal),after=applyMask(diagonal,foot,true,'none');
  assert(shapeArea(after)<shapeArea(before));assert.deepEqual(diagonal,before);
  const shape=applyMask(blank(),foot,false,'x');
  const expect=shapeArea(shape);
  assert.equal(expect,2);
  const result=generateReliefLetter(draw(shape));
  equal(result.roofArea,expect*(result.footprint.width/14)**2);
});

test('仅角接触时保留定位，独立折出两片而不补格',()=>{
  let shape:GridShape=blank();
  for(const k of [1.5,2.5]){
    const p=gridPoint(k,k,12);
    shape=applyMask(shape,brushStroke(blankRows(24),p,p,'cell'),false,'none');
  }
  const d=draw(shape);
  assert.throws(()=>rectilinear(gridShapeRegions(shape),12,'low'),e=>{
    assert.deepEqual((e as {point:Point}).point,[2,2]);return true;
  });
  const r=generateReliefLetter(d);
  assert.equal(r.outline.length,2);
  equal(r.roofArea,2*(r.footprint.width/14)**2);
  assert.match(r.method,/角接分开/);
  assert.deepEqual(readReliefFile(writeReliefFile(d,view)).design,d);
});

for(const [name,shape] of Object.entries({diagonal,mixed,hole,arrow:polygon([[1,5],[7,5],[7,2],[11,6],[7,10],[7,7],[1,7]])})){
  test('自绘真实轮廓与手动高度 · '+name,()=>{
    const d=draw(shape),auto=generateReliefLetter(d);
    const [lo,hi]=auto.heightRange,target=lo+(hi-lo)*.48;
    const r=generateReliefLetter({...d,heightRatio:target/d.paperWidth});
    equal(r.wall,target);
    equal(r.doc.paper.width,d.paperWidth);
    assert.notDeepEqual(auto.doc.segments,r.doc.segments);
    const unit=r.footprint.width/14;
    equal(r.roofArea,shapeArea(shape)*unit*unit,1e-4);
    equal(r.roofArea,r.outline.reduce((a,p)=>a+Math.abs(polygonArea(p)),0),1e-4);
    const text=reliefFoldFile(r.doc,r.verified.graph),g=reconstruct(importDocument(text,'fold').doc);
    assert.equal(g.faces.length,r.verified.faces.length);assert(g.maxError<1e-6);
    const z=reliefOBJ(r.verified).split('\n').filter(s=>s.startsWith('v ')).map(s=>Number(s.split(' ')[3]));
    equal(Math.max(...z),target);equal(Math.min(...z),0);
    assert(letterSVG(r,d,'view').includes('<polygon'));
    const read=readReliefFile(writeReliefFile({...d,heightRatio:target/300},view));
    assert('kind' in read.design&&read.design.kind==='drawing');
    const fresh=generateReliefLetter(read.design);
    assert.equal(reliefFoldFile(fresh.doc,fresh.verified.graph),text);
  });
}

test('修改爱字毫米高度时纸宽和实际字稿不变，不能只拉伸预览',()=>{
  const original=newLetterDesign(newRelief());
  const a=generateReliefLetter({...original,heightRatio:1.5/300}),b=generateReliefLetter({...original,heightRatio:3/300});
  equal(a.wall,1.5);equal(b.wall,3);assert.deepEqual(a.outline,b.outline);
  assert.deepEqual(a.doc.paper,b.doc.paper);
  assert.notDeepEqual(a.doc.segments,b.doc.segments);
  assert.throws(()=>generateReliefLetter({...original,heightRatio:.9}),/高度|凸高/);
  assert.throws(()=>generateReliefLetter({...original,heightRatio:NaN}));
});
