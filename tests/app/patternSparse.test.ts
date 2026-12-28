import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applySolution,solveSketch} from '../../src/app/pattern/constraints';
import {blankPattern} from '../../src/app/pattern/model';
import {sparseRank,sparseStep,type SparseRow} from '../../src/app/pattern/sparse';

test('4096 点链求解后逐边复核，固定全部坐标再次验算无自由度',()=>{
 const doc=blankPattern(),n=4096;
 doc.points=Array.from({length:n},(_,i)=>({id:'p'+i,x:i,y:0}));
 doc.constraints=Array.from({length:n-1},(_,i)=>({
  id:'d'+i,kind:'distance',points:['p'+i,'p'+(i+1)],value:1
 }));
 doc.points[0].x=.1;
 const result=solveSketch(doc,['p0']);
 assert.equal(result.dof,n-1);
 for(let i=0;i<n;i++){
  const [x,y]=result.coords['p'+i];
  assert.equal(y,0);
  assert.ok(Math.abs(x-i-.1)<1e-6);
  if(i)assert.ok(Math.abs(x-result.coords['p'+(i-1)][0]-1)<1e-9);
 }
 const fixed=solveSketch(applySolution(doc,result),doc.points.map(p=>p.id));
 assert.equal(fixed.dof,0);
 assert.ok(fixed.residual<1e-9);
});

test('独立分量与单独求解的一致性，重合别名、重复方程和未约束点保留正确自由度',()=>{
 function groups(n:number){
  const doc=blankPattern();
  for(let i=0;i<n;i++){
   const a='a'+i,b='b'+i,c='c'+i;
   doc.points.push({id:a,x:i*10,y:0,locked:true},{id:b,x:i*10+3,y:4},{id:c,x:i*10+3,y:4});
   doc.constraints.push(
    {id:'same'+i,kind:'coincident',points:[b,c]},
    {id:'d'+i,kind:'distance',points:[a,c],value:i===0?2:5},
    {id:'repeat'+i,kind:'distance',points:[a,b],value:i===0?2:5});
  }
  doc.points.push({id:'free',x:4,y:5});
  return doc;
 }
 const one=solveSketch(groups(1)),doc=groups(150),many=solveSketch(doc);
 assert.equal(many.dof,152);
 assert.deepEqual(many.coords.free,[4,5]);
 for(let i=0;i<150;i++){
  assert.deepEqual(many.coords['a'+i],[i*10,0]);
  assert.deepEqual(many.coords['b'+i],many.coords['c'+i]);
  const [x,y]=many.coords['b'+i];
  if(i)assert.deepEqual([x,y],[i*10+3,4]);
  else assert.ok(Math.hypot(x-one.coords.b0[0],y-one.coords.b0[1])<1e-8);
 }
 doc.constraints.at(-1)!.value=3;
 assert.throws(()=>solveSketch(doc),/约束.*149.*残差/);
});

test('稀疏秩检查保留任意列置换、零行和线性相关的环',()=>{
 for(const reverse of [false,true]){
  const n=512;
  const rows=Array.from({length:n},(_,i)=>new Map([[i,1],[(i+1)%n,-1]]));
  rows.push(new Map(),new Map([[1,2],[2,-2]]));
  if(reverse)rows.reverse();
  assert.equal(sparseRank(rows,n),n-1);
 }
});

test('高填充率切换到矩阵向量迭代后仍验算每列的正规方程',()=>{
 // 一条覆盖全部列的观测加上独立观测使正规矩阵稠密。
 const n=384,rows:SparseRow[]=[new Map(Array.from({length:n},(_,j)=>[j,1]))];
 for(let j=0;j<n;j++)rows.push(new Map([[j,1]]));
 const errors=rows.map((_,i)=>Math.sin(i)),damping=.02;
 const dx=sparseStep(rows,errors,n,damping);
 const total=dx.reduce((s,x)=>s+x,0);
 for(let j=0;j<n;j++)assert.ok(Math.abs(total+errors[0]+errors[j+1]+dx[j]*(1+damping))<1e-9);
 assert.equal(sparseRank(rows,n),n);
});
