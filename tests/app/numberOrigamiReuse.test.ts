import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateNumberOrigami} from '../../src/app/numberOrigami';
import {assembleNumberOrigami,readNumberDesign,verifyDigitOrders} from '../../src/app/numberOrigamiPaper';
import {reuseNumberLayout} from '../../src/app/numberOrigamiReuse';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {digitRandom,digitTarget,findNumberLayout} from '../../src/app/numberOrigamiSearch';

// These are saved v2 grids. Exercise legacy local rewriting independently
// of which construction is now preferred for a newly generated number.
function grid2026(side:number){
  const layout=findNumberLayout(digitTarget('2026').rows,unpackNumberLayout('2026',side));
  assert.ok(layout);
  return assembleNumberOrigami('2026',layout);
}

function reference(){
  const design=readNumberDesign(grid2026(27).doc);
  assert.ok(design?.layout);
  return design.layout.lattice;
}

test('逐位改变数字，保留局部以外的纸面并独立复核层序和显色',()=>{
  const source=reference(),copy=structuredClone(source);
  for(const text of ['2027','1026','2126','2036','5026','2023']){
    const rows=digitTarget(text).rows;
    const result=reuseNumberLayout(source,digitTarget('2026').rows,rows,digitRandom(Number(text)));
    assert.ok(result,text);
    const {lattice,mesh,orders}=result;
    assert.equal(lattice.side,source.side);
    assert.equal(mesh.regions.length,300);
    assert.equal(mesh.missing,0);
    assert.ok(mesh.peak<=22&&mesh.over20<=9);
    if(text==='2027')assert.ok(mesh.peak<=20);
    assert.deepEqual(verifyDigitOrders(mesh,orders,rows).visible,rows);
    const moved=lattice.vertices.filter(([x,y],i)=>x!==source.vertices[i][0]||y!==source.vertices[i][1]);
    assert.ok(moved.length>0&&moved.length<source.vertices.length/2);
  }
  assert.deepEqual(source,copy);
});

test('原目标复用同一几何，多位同时改变且原几何不可行时返回空值',()=>{
  const source=reference(),rows=digitTarget('2026').rows;
  const same=reuseNumberLayout(source,rows,rows,digitRandom(1));
  assert.equal(same?.lattice,source);
  assert.equal(reuseNumberLayout(source,rows,digitTarget('8888').rows,digitRandom(1)),null);
  assert.equal(reuseNumberLayout(source,rows,[],digitRandom(1)),null);
});

test('按指定等分修改末位，兼容负绕数补集和正绕数字形，返回的薄解可重新读取',()=>{
  for(const side of [22,24,25,26,27,28,30,32]){
    const previous=grid2026(side);
    const original=readNumberDesign(previous.doc);
    assert.ok(original?.layout);
    assert.equal(original.layout.lattice.side,side);
    const {regions,front}=original.layout.mesh;
    for(const {x,y,stack} of regions){
      const winding=stack.reduce((sum,t)=>sum+2*front[t]-1,0);
      assert.equal(winding,Number(previous.rows[y][x]==='#')-Number(side<27));
    }
    const next=generateNumberOrigami('2027',undefined,previous.doc,side);
    assert.ok(next.reuse&&next.reuse.kept>next.reuse.total*0.7,'未复用 '+side+' 等分的原折痕');
    assert.equal(next.divisions,side);
    const design=readNumberDesign(next.doc);
    assert.ok(design?.layout);
    const {mesh,orders}=design.layout;
    assert.ok(mesh.peak<=20);
    assert.equal(mesh.missing,0);
    assert.equal(mesh.regions.length,300);
    assert.deepEqual(verifyDigitOrders(mesh,orders,digitTarget('2027').rows).visible,next.rows);
  }
});

test('显式指定不同等分时舍弃旧格网，保持原工程不变',()=>{
  const source=generateNumberOrigami('2026',undefined,undefined,27);
  const copy=structuredClone(source.doc);
  const next=generateNumberOrigami('2027',undefined,source.doc,24);
  assert.equal(next.divisions,24);
  assert.equal(next.reuse,undefined);
  assert.equal(readNumberDesign(next.doc)?.model.divisions,24);
  assert.deepEqual(source.doc,copy);
});
