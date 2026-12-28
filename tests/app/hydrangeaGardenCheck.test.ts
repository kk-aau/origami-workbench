import test from 'node:test';
import assert from 'node:assert/strict';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';
import {gardenBasis} from '../../src/app/hydrangeaGardenBasis';
import {checkGarden} from '../../src/app/hydrangeaGardenCheck';
import {assembleGarden} from '../../src/app/hydrangeaGardenGeometry';
import {computeFlatFold} from '../../src/core/flatFold';
import {distance} from '../../src/core/geometry';
import type {Doc,FoldGraph,Point} from '../../src/core/types';

function solve(rings:number[][],gapX:number,gapY:number){
  const {cp,centers}=assembleGarden(rings.map(row=>row.map(gardenBasis)),gapX,gapY);
  let source:FoldGraph|undefined;
  const {result,surface}=flatFoldPublication(computeFlatFold(cp,undefined,{},g=>{source=g;}));
  assert.equal(result.layers.status,'solved',result.layers.message);
  assert.ok(source&&surface?.status==='complete'&&surface.exact&&surface.opposite?.exact);
  assert.equal(surface.exactAnalysis.verifiedCells,surface.exactAnalysis.cellCount);
  return {cp,centers,source,result};
}

test('单朵、单行、单列及非方形花阵按目标行列方向量距，复用求解时的原纸面',()=>{
  for(const [rings,gx,gy,width,height] of [
    [[[10]],0,0,80,80],[[[2,0,3]],1,2,200,80],[[[3],[2]],0,0,80,120],[[[1,1],[1,1]],2,1,160,140]
  ] as const){
    const {cp,centers,source,result}=solve(rings.map(row=>[...row]),gx,gy);
    const check=checkGarden(result,cp,centers,gx,gy,source);
    assert.ok(check.ok,check.message);
    assert.ok(check.maxError<1e-8);
    assert.ok(Math.abs(check.width-width)<1e-8&&Math.abs(check.height-height)<1e-8);
    assert.equal(check.actual.length,rings.length);
    assert.equal(check.actual[0].length,rings[0].length);
    assert.ok(Math.abs(distance(check.actual[0][0],check.actual.at(-1)!.at(-1)!)-Math.hypot(width-80,height-80))<1e-8);
  }
});

test('整张纸任意旋转、镜像和平移后仍逐个核对材料中心，不接受交换花位或错误花距',()=>{
  const {cp,centers,result,source}=solve([[2,3],[4,2]],0,1);
  const check=checkGarden(result,cp,centers,0,1);
  assert.ok(check.ok,check.message);
  const move=([x,y]:Point):Point=>[300+0.6*x+0.8*y,-120+0.8*x-0.6*y];
  result.geometry.vertices=result.geometry.vertices.map(move);
  const moved=checkGarden(result,cp,centers,0,1,source);
  assert.ok(moved.ok,moved.message);
  moved.actual.forEach((row,r)=>row.forEach((p,c)=>assert.ok(distance(p,move(check.actual[r][c]))<1e-8)));
  assert.equal(checkGarden(result,cp,centers,1,0,source).ok,false);
  centers[1].reverse();
  const swapped=checkGarden(result,cp,centers,0,1,source);
  assert.equal(swapped.ok,false);
  assert.ok(Math.abs(swapped.width-120)<1e-8&&Math.abs(swapped.height-140)<1e-8);
  assert.ok(swapped.maxError>=40-1e-8);
});

test('外框正好 160 × 80 且有层序解，两处原纸中心折到同一位置仍须拒绝',()=>{
  const corners:Point[]=[[0,0],[320,0],[320,80],[0,80]];
  const cp:Doc={name:'沿中线对折',paper:{width:320,height:80},segments:corners.map((a,i)=>({
    id:'b'+i,a,b:corners[(i+1)%4],assignment:'B',angle:0
  }))};
  cp.segments.push({id:'m',a:[160,0],b:[160,80],assignment:'M',angle:-180});
  const result=computeFlatFold(cp);
  assert.equal(result.layers.status,'solved');
  const check=checkGarden(result,cp,[[[80,40],[240,40]]],2,0);
  assert.equal(check.ok,false);
  assert.ok(Math.abs(check.width-160)<1e-8&&Math.abs(check.height-80)<1e-8);
  assert.ok(distance(check.actual[0][0],check.actual[0][1])<1e-8);
  assert.ok(Math.abs(check.maxError-80)<1e-8);
});

test('花心缺失、位于纸外、偏心及几何精度不足均不通过',()=>{
  const {cp,centers,result,source}=solve([[2]],0,0);
  for(const marks of [[],[[]],[...centers,[]],[[[NaN,80]]],[[[-1,80]]],[[[80.001,80]]]] as Point[][][])
    assert.equal(checkGarden(result,cp,marks,0,0,source).ok,false);
  result.geometry.modified=true;
  assert.equal(checkGarden(result,cp,centers,0,0,source).ok,false);
  result.geometry.modified=false;
  result.geometry.vertices[0][0]+=0.001;
  assert.equal(checkGarden(result,cp,centers,0,0,source).ok,false);
  result.geometry.vertices[0][0]=NaN;
  assert.equal(checkGarden(result,cp,centers,0,0,source).ok,false);
});

test('求解失败、区域未验证、缺少层序关系或原面编号不匹配均不发布',()=>{
  const {cp,centers,result,source}=solve([[1]],1,1);
  const check=()=>checkGarden(result,cp,centers,1,1,source);
  const layers=result.layers;
  result.layers={status:'error',message:'层序计算中断'};
  assert.equal(check().ok,false);
  assert.equal(check().message,'层序计算中断');
  result.layers={...layers,selfDiagnosis:undefined};
  assert.equal(check().ok,false);
  result.layers={...layers,faceOrders:[]};
  assert.equal(check().ok,false);
  result.layers={...layers,faceOrders:layers.faceOrders!.slice(0,1)};
  assert.equal(check().ok,false);
  result.layers=layers;
  source.faces_vertices=[...source.faces_vertices!].reverse();
  assert.equal(check().ok,false);
  result.geometry.status='invalid';
  result.geometry.message='几何不闭合';
  assert.equal(check().message,'几何不闭合');
});
