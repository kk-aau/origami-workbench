import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCorners} from '../../src/app/hydrangeaCornerCheck';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';
import {computeFlatFold} from '../../src/core/flatFold';
import {distance} from '../../src/core/geometry';
import {defaultAngle,type Assignment,type Doc,type FoldGraph,type Point} from '../../src/core/types';

const centers:Point[][]=[[[81.25,81.25],[218.75,81.25]],[[81.25,218.75],[218.75,218.75]]];

// An independent test sheet: two pairs of pleats per half, crossed with a
// perpendicular copy. Their widths control the centres and tips separately.
function pleats(outer=18.75,inner=18.75){
  const cp:Doc={name:'正交褶',paper:{width:300,height:300},segments:[]};
  function line(a:Point,b:Point,assignment:Assignment){
    cp.segments.push({id:'e'+cp.segments.length,a,b,assignment,angle:defaultAngle(assignment)});
  }
  const half=[25,25+outer,100,100+inner];
  const cuts=[0,...half,...half.map(x=>300-x).reverse(),300];
  for(const [i,v] of cuts.entries()){
    const edge=i===0||i===cuts.length-1,ink=i%2===0?'V':'M';
    line([0,v],[300,v],edge?'B':ink);
    for(let j=1;j<cuts.length;j++)
      line([v,cuts[j-1]],[v,cuts[j]],edge?'B':j%2?ink:ink==='V'?'M':'V');
  }
  let source:FoldGraph|undefined;
  const {result,surface}=flatFoldPublication(computeFlatFold(cp,undefined,{},g=>{source=g;}));
  assert.equal(result.layers.status,'solved',result.layers.message);
  assert.ok(source&&surface?.status==='complete'&&surface.exact&&surface.opposite?.exact);
  return {cp,result,source};
}

test('按材料中心定位，折后外角既可延伸 12 格也可延伸 14 格，支持整体镜像与旋转',()=>{
  for(const [outer,width] of [[18.75,150],[12.5,175]]){
    const {cp,result,source}=pleats(outer);
    const original=checkCorners(result,cp,centers);
    assert.ok(original.ok,original.message);
    assert.ok(Math.abs(original.width-width)<1e-8&&Math.abs(original.height-width)<1e-8);
    const move=([x,y]:Point):Point=>[130-0.8*x+0.6*y,-82+0.6*x+0.8*y];
    result.geometry.vertices=result.geometry.vertices.map(move);
    const check=checkCorners(result,cp,centers,source);
    assert.ok(check.ok,check.message);
    assert.ok(check.maxError<1e-8);
    check.actual.forEach((row,r)=>row.forEach((p,c)=>assert.ok(distance(p,move(original.actual[r][c]))<1e-8)));
  }
});

test('同为 150 的外框不能掩盖错误的花距',()=>{
  const {cp,result,source}=pleats(12.5,25);
  const check=checkCorners(result,cp,centers,source);
  assert.equal(check.ok,false);
  assert.ok(Math.abs(check.width-150)<1e-8&&Math.abs(check.height-150)<1e-8);
  assert.ok(Math.abs(distance(check.actual[0][0],check.actual[0][1])-37.5)<1e-8);
});

test('花距和外框尺寸均可成立时，仍检验每个外角相对母纸中心的位移',()=>{
  const {cp,result}=pleats(15.625);
  const check=checkCorners(result,cp,centers);
  assert.equal(check.ok,false);
  assert.ok(Math.abs(check.width-162.5)<1e-8&&Math.abs(check.height-162.5)<1e-8);
  assert.ok(Math.abs(distance(check.actual[0][0],check.actual[0][1])-62.5)<1e-8);
  assert.match(check.message,/外角/);
});

test('缺失、错位、重合的锚点及未经层序自检的结果均不通过',()=>{
  const {cp,result,source}=pleats();
  const [top,bottom]=centers;
  for(const marks of [[top],[top,top],[top,[bottom[1],bottom[0]]],[top,[[NaN,0],bottom[1]]]] as Point[][][])
    assert.equal(checkCorners(result,cp,marks,source).ok,false);
  result.layers.selfDiagnosis=undefined;
  assert.equal(checkCorners(result,cp,centers,source).ok,false);
});
