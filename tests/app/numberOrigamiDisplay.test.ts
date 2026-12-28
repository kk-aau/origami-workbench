import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {XMLValidator} from 'fast-xml-parser';
import type {NumberOrigamiModel} from '../../src/app/numberOrigamiPaper';
import {numberFoldPositions,numberLayerDistribution,nearestNumberSlant} from '../../src/app/numberOrigamiDisplay';
import {numberOrigamiSheet} from '../../src/app/numberOrigamiSheet';
import {FoldedSurface} from '../../src/components/NumberOrigamiViews';
import type {Point} from '../../src/core/types';

// A small triangular island inside a larger face. Both rings wind the same
// way. The representative sectors describe colour only and miss the island.
function fixture():NumberOrigamiModel{
  const island:Point[]=[[.25,.25],[.75,.25],[.25,.5]];
  return {
    text:'0007',rows:['#'],divisions:20,maxDepth:21,over20:0,visibleFaces:2,
    surface:{width:1,height:1,triangles:[0,1,2,3].map(d=>({x:0,y:0,d,depth:1,dark:true})),seams:[[.75,.25,.25,.5]]},
    doc:{schemaVersion:2,name:'定位',paper:{width:200,height:200},objects:[],segments:[
      {id:'a',assignment:'M',angle:-180,a:[10,10],b:[30,20]},
      {id:'b',assignment:'V',angle:180,a:[10,10],b:[15,15]},
      {id:'c',assignment:'V',angle:180,a:[15,15],b:[20,10]},
    ]},
    oblique:{count:1,regions:[
      {depth:1,area:15/16,dark:true,polygon:[[0,0],[1,0],[1,1],[0,1]],holes:[island]},
      {depth:21,area:1/16,dark:true,polygon:island,holes:[]},
    ]},
  };
}

test('斜线层厚按净面积统计，热图保留内部孔洞，双色和接缝沿用显色分区',()=>{
  const model=fixture();
  const stats=numberLayerDistribution(model);
  assert.equal(stats.shares[0],15/16);
  assert.equal(stats.shares[20],1/16);
  assert.equal(stats.mean,2.25);
  assert.equal(stats.over20,1/16);
  const render=(view:'depth'|'color'|'seams')=>renderToStaticMarkup(createElement(FoldedSurface,{model,view}));
  const depth=render('depth');
  assert.match(depth,/fill-rule="evenodd"/);
  assert.ok(depth.includes('<title>21 层</title>'));
  const island='M0.25,0.25L0.75,0.25L0.25,0.5Z';
  assert.equal(depth.split(island).length-1,2);
  assert.ok(depth.includes('#c64a28'));
  assert.ok(!render('color').includes(island));
  assert.ok(render('seams').includes('M0.75 0.25L0.25 0.5'));
  delete model.oblique;
  model.surface.triangles[0].depth=21;
  assert.equal(numberLayerDistribution(model).shares[20],.25);
  assert.ok(!render('depth').includes(island));
});

test('非 45° 斜线和全图折点分开定位，半格点去重，打线图保留原始坐标',()=>{
  const model=fixture();
  const {lines,...positions}=numberFoldPositions(model);
  assert.equal(lines.length,1);
  assert.deepEqual(positions,{whole:3,half:1,other:0,placement:'两端均在整格点',pins:[[10,10],[30,20]]});
  const source=numberOrigamiSheet(model);
  assert.equal(XMLValidator.validate(source),true);
  for(const label of ['非 45° 斜线','1 段','两端均在整格点','半格 1 个','21 层','字色面朝上打线','M10,10L30,20']){
    assert.ok(source.includes(label),label);
  }
  model.doc.segments[0].b=[35,20];
  assert.equal(numberFoldPositions(model).placement,'端点含半格点');
  model.doc.segments[0].b=[32.5,20];
  assert.equal(numberFoldPositions(model).other,1);
  assert.ok(!numberOrigamiSheet(model).includes('两端均在整格点'));
});

test('定位仅命中有限线段，平移和缩放后按屏幕像素选最近一条',()=>{
  const model=fixture();
  model.doc.segments.push({id:'d',assignment:'V',angle:180,a:[30,22],b:[10,12]});
  const {lines}=numberFoldPositions(model);
  assert.equal(lines.length,2);
  for(const [scale,x,y] of [[1,36,12],[10,-100,-128]]){
    const hit=(px:number,py:number)=>nearestNumberSlant(lines,px-x,py-y,scale);
    assert.match(hit(x+20*scale,y+15*scale)!.hint,/山折 M.*\(1,1\) → \(3,2\).*26\.57°/);
    assert.match(hit(x+20*scale,y+17*scale)!.hint,/谷折 V.*\(3,2\.2\) → \(1,1\.2\).*26\.57°/);
    assert.equal(hit(x+40*scale,y+25*scale),undefined);
    assert.equal(hit(x+20*scale,y+15*scale-8),undefined);
  }
});

test('按未舍入的实际锐角辨认角平分线，不把无理数端点标成整格',()=>{
  const model=fixture();
  for(const degrees of [22.5,67.5,22.5+5e-8,67.5-5e-8,22.5+2e-7,67.5-2e-7]){
    model.doc.segments[0].b=[0,10+10*Math.tan(degrees*Math.PI/180)];
    const {lines,other,placement}=numberFoldPositions(model);
    assert.equal(other,1);
    assert.notEqual(placement,'两端均在整格点');
    assert.match(lines[0].hint,/≈/);
    const expected=Math.min(Math.abs(degrees-22.5),Math.abs(degrees-67.5))<1e-7;
    assert.equal(lines[0].hint.includes('角平分线'),expected);
    assert.equal(numberOrigamiSheet(model).includes('角平分线'),expected);
  }
});

test('打线图分开标注设计边长与 A4 横向 100% 打印的边长和格距',()=>{
  const model=fixture();
  for(const [divisions,spacing] of [[20,'9'],[32,'5.625'],[21,'约 8.571']] as const){
    model.divisions=divisions;
    model.doc.paper.width=model.doc.paper.height=divisions*10;
    const sheet=numberOrigamiSheet(model);
    for(const label of [divisions*10+' mm','A4 横向 100% 打印','边长 180 mm','每格 '+spacing+' mm']){
      assert.ok(sheet.includes(label),label);
    }
    assert.ok(!sheet.includes('按比例缩放'));
  }
});
