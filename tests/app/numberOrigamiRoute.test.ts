import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseNumberOrigami} from '../../src/app/numberOrigami';
import {minimumNumberSide,numberRoutes} from '../../src/app/numberOrigamiRoute';
import type {Point} from '../../src/core/types';

function seeded(){
  let s=37;
  return ()=>((s=Math.imul(1664525,s)+1013904223)>>>0)/4294967296;
}

function check(path:Point[],side:number,rows:string[]){
  assert.equal(path.length,4*side);
  const paper:Point[]=[];
  for(let j=0;j<4;j++)for(let i=0;i<side;i++){
    const p:Point[]=[[i,0],[side,i],[side-i,side],[0,side-i]];
    paper.push(p[j]);
  }
  const winding=Array.from({length:5},()=>Array(15).fill(0));
  for(let i=0;i<path.length;i++){
    const [x,y]=path[i],[u,v]=path[(i+1)%path.length];
    assert.equal(Math.abs(u-x)+Math.abs(v-y),1);
    if(i%side===0){
      const [a,b]=path[(i+path.length-1)%path.length];
      assert.ok((u-x)*(a-x)+(v-y)*(b-y)===0);
    }
    if(x===u)for(let j=0;j<x;j++)winding[Math.min(y,v)][j]+=v-y;
    for(let j=0;j<i;j++){
      const dx=Math.abs(x-path[j][0]),dy=Math.abs(y-path[j][1]);
      const a=Math.abs(paper[i][0]-paper[j][0]),b=Math.abs(paper[i][1]-paper[j][1]);
      assert.ok(Math.max(dx,dy)<=Math.max(a,b)&&dx*dx+dy*dy<=a*a+b*b);
    }
  }
  assert.deepEqual(winding,rows.map(row=>[...row].map(c=>Number(c==='#'))));
}

test('薄型方格纸边保持孔洞、跨字空白、单位长度、直角及全点对距离约束',()=>{
  for(const [text,n] of [['2026',27],['0000',28],['8888',30],['1111',20],['1417',21],['3594',25]] as const){
    const {rows}=parseNumberOrigami(text),side=minimumNumberSide(rows);
    assert.equal(side,n);
    assert.deepEqual(numberRoutes(rows,side-1,seeded(),8),[]);
    const paths=numberRoutes(rows,side,seeded(),128);
    assert.ok(paths.length>0,text);
    assert.equal(new Set(paths.map(p=>JSON.stringify(p))).size,paths.length);
    for(const path of paths)check(path,side,rows);
  }
});

test('增加等分时保留轮廓，随机源可复现，超长输入在搜索前拒绝',()=>{
  const {rows}=parseNumberOrigami('1111');
  const paths=numberRoutes(rows,23,seeded(),128);
  assert.ok(paths.length>=20);
  assert.deepEqual(paths,numberRoutes(rows,23,seeded(),128));
  for(const path of paths)check(path,23,rows);
  assert.throws(()=>numberRoutes(Array(5).fill('#'.repeat(10000)),30,seeded(),128),/15 × 5/);
});
