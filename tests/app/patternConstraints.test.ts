import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applySolution,solveSketch,solveVariableCandidates} from '../../src/app/pattern/constraints';
import {blankPattern,type PatternDocument,type Relation,type Scalar,type XY} from '../../src/app/pattern/model';

function sketch(points:[Scalar,Scalar][],kind:Relation,value?:Scalar):PatternDocument{
 const doc=blankPattern();
 doc.points=points.map(([x,y],i)=>({id:'ABCDEF'[i],x,y}));
 doc.constraints=[{id:'条件1',kind,points:doc.points.map(p=>p.id),value}];
 return doc;
}
function near([x,y]:XY,a:number,b:number,eps=1e-7){
 assert.ok(Math.hypot(x-a,y-b)<=eps,`(${x},${y}) ≠ (${a},${b})`);
}

test('空白、未约束和拖动点不引入额外位移，欠约束按独立方程计数',()=>{
 assert.equal(solveSketch(blankPattern()).dof,0);
 const doc=sketch([[1,3],[5,7]],'horizontal');
 doc.points.push({id:'C',x:8,y:9});
 doc.constraints.push({...doc.constraints[0],id:'重复关系'});
 const free=solveSketch(doc);
 near(free.coords.A,1,5);
 near(free.coords.B,5,5);
 near(free.coords.C,8,9);
 assert.equal(free.dof,5);
 const drag=solveSketch(doc,['A']);
 near(drag.coords.A,1,3);
 near(drag.coords.B,5,3);
 assert.equal(drag.dof,3);
 doc.constraints=[];
 assert.equal(solveSketch(doc,['A']).dof,4);
});

test('重合、竖直、零距离满足锁定和公式，写回不修改原稿',()=>{
 for(const kind of ['coincident','vertical','distance'] as const){
  const doc=sketch([['a',1],[3,5]],kind,kind==='distance'?0:undefined);
  doc.points[0].locked=true;
  doc.variables=[{name:'a',value:2}];
  const before=structuredClone(doc);
  const solution=solveSketch(doc);
  near(solution.coords.B,2,kind==='vertical'?5:1);
  assert.equal(solution.dof,kind==='vertical'?1:0);
  const next=applySolution(doc,solution);
  assert.deepEqual(doc,before);
  assert.equal(next.points[0].x,'a');
  assert.deepEqual(next.points[0],doc.points[0]);
  assert.ok(solveSketch(next).residual<1e-8);
 }
});

test('等长、垂直、平行在初始夹角恰为九十度或零度时也能调整',()=>{
 for(const kind of ['equalLength','parallel','perpendicular'] as const){
  const doc=sketch([[1,1],[4,1],[1,2],kind==='parallel'?[1,6]:[7,2]],kind);
  const {coords:{D},residual,dof}=solveSketch(doc,['A','B','C']);
  assert.ok(residual<1e-8);
  assert.equal(dof,1);
  assert.ok(Math.hypot(D[0]-1,D[1]-2)>1e-5);
  if(kind==='parallel')assert.ok(Math.abs(D[1]-2)<1e-7);
  if(kind==='perpendicular')assert.ok(Math.abs(D[0]-1)<1e-7);
  if(kind==='equalLength')near(D,4,2);
 }
});

test('三点共线、四点共圆、关于 CD 对称按点序计算',()=>{
 near(solveSketch(sketch([[0,0],[3,0],[1,4]],'collinear'),['A','B']).coords.C,1,0);
 near(solveSketch(sketch([[1,0],[0,1],[-1,0],[0,-4]],'cocircular'),['A','B','C']).coords.D,0,-1);
 near(solveSketch(sketch([[3,4],[0,1],[0,0],[1,1]],'symmetric'),['A','C','D']).coords.B,4,3);
});

test('角度使用中间顶点、度数与无向夹角，保留反向分支',()=>{
 const doc=sketch([[1,0],[0,0],[1,-1]],'angle','turn');
 doc.variables=[{name:'turn',value:60}];
 doc.constraints.push({id:'半径',kind:'distance',points:['B','C'],value:2});
 const solution=solveSketch(doc,['A','B']);
 near(solution.coords.C,1,-Math.sqrt(3));
 assert.equal(solution.dof,0);
 const same=sketch([[1,0],[0,0],[0,1],[3,2],[2,2],[4,1]],'equalAngle');
 const {coords:{F}}=solveSketch(same,['A','B','C','D','E']);
 assert.ok(Math.abs(F[0]-2)<1e-7&&F[1]<2);
});

test('退化向量、共线定圆、重复点、缺失引用和不可满足的锁定需定位',()=>{
 for(const doc of [
  sketch([[0,0],[0,0],[1,1],[1,2]],'parallel'),
  sketch([[0,0],[1,0],[2,0],[1,1]],'cocircular'),
  sketch([[0,0],[1,0],[0,1],[1,0]],'cocircular'),
  sketch([[0,0],[1,0],[0,0]],'collinear'),
  sketch([[0,0],[1,0],[0,1]],'angle',181),
  sketch([[0,0],[1,0]],'distance',-1),
  sketch([[0,0],[1,0]],'perpendicular')
 ])assert.throws(()=>solveSketch(doc),/条件1/);
 const broken=sketch([[0,0],[1,0]],'distance',2);
 assert.throws(()=>solveSketch(broken,['A','B']),/条件1/);
 broken.constraints.push({id:'条件2',kind:'distance',points:['A','B'],value:3});
 assert.throws(()=>solveSketch(broken),/条件/);
 broken.points.pop();
 assert.throws(()=>solveSketch(broken),/条件1.*B/);
});

test('比例、平移和无关远点不应掩盖误差',()=>{
 for(const size of [1e-8,1,1e6]){
  const doc=sketch([[2*size,0],[5*size,4*size]],'distance',size);
  doc.points.push({id:'Z',x:1e8,y:0});
  assert.throws(()=>solveSketch(doc,['A','B']),/条件1/);
  near(solveSketch(doc,['A']).coords.B,2.6*size,.8*size,size*1e-7);
 }
});

test('单变量区间反求保留公式链、验算端点和多支，区间外无解不写入',()=>{
 const doc=sketch([[0,0],[1,0],[.5,'f']],'collinear');
 doc.variables=[{name:'t',value:1,min:-2,max:4},{name:'f',value:'t^2-4'}];
 const before=structuredClone(doc);
 const choices=solveVariableCandidates(doc,'t');
 assert.equal(choices.length,2);
 for(const [i,solution] of choices.entries()){
  assert.ok(Math.abs(solution.values.t-(i===0?-2:2))<1e-7);
  assert.ok(Math.abs(solution.values.f)<1e-8);
  const next=applySolution(doc,solution);
  assert.equal(next.points[2].y,'f');
  assert.equal(next.variables[1].value,'t^2-4');
  assert.equal(next.variables[0].value,solution.values.t);
  assert.ok(solveSketch(next).residual<1e-8);
 }
 assert.deepEqual(before,doc);
 doc.variables[0].min=0;
 doc.variables[0].max=1;
 assert.throws(()=>solveVariableCandidates(doc,'t'),/t/);
 assert.throws(()=>solveSketch(doc,['A','B','C'],['f']),/f/);
 assert.throws(()=>solveSketch(doc,[],['missing']),/missing/);
});

test('多变量反求联合满足距离、角度与上下界，锁定的数字坐标不变',()=>{
 const doc=sketch([[0,0],[4,0],['u','v']],'angle',45);
 doc.variables=[{name:'u',value:2,min:0,max:3},{name:'v',value:3,min:0,max:4}];
 doc.constraints.push({id:'半径',kind:'distance',points:['B','C'],value:Math.SQRT2});
 const result=solveSketch(doc,['A','B'],['u','v']);
 near(result.coords.C,3,1);
 assert.equal(result.dof,0);
});

test('联立重合约束写回后精确共点，固定全部坐标复查仍通过',()=>{
 const doc=sketch([[0,0],[1,2]],'coincident');
 doc.points.push({id:'C',x:3,y:7});
 doc.constraints.push({id:'半径',kind:'distance',value:2,points:['B','C']});
 const result=solveSketch(doc,['A']);
 assert.deepEqual(result.coords.A,result.coords.B);
 assert.equal(result.dof,1);
 assert.ok(solveSketch(applySolution(doc,result),['A','B','C']).residual<1e-9);
});

test('区间内相切的同一重根不返回一串伪分支',()=>{
 const doc=sketch([[0,0],[1,0],[.5,'(t-2)^2']],'collinear');
 doc.variables=[{name:'t',value:0,min:-3,max:4}];
 const results=solveVariableCandidates(doc,'t');
 assert.equal(results.length,1);
 assert.ok(Math.abs(results[0].values.t-2)<1e-7);
});

test('水平、竖直与零值公式分别合并坐标，保留硬约束、重复关系和自由度',()=>{
 const doc=sketch([[0,0],[1,2]],'distance','z');
 doc.variables=[{name:'z',value:0}];
 doc.points.push({id:'C',x:'7',y:9},{id:'D',x:2,y:4,locked:true});
 doc.constraints.push(
  {id:'水平',kind:'horizontal',points:['D','A']},
  {id:'竖直',kind:'vertical',points:['C','B']},
  {id:'重复',kind:'vertical',points:['A','C']});
 const result=solveSketch(doc);
 assert.deepEqual(result.coords.A,[7,4]);
 assert.deepEqual(result.coords.B,[7,4]);
 assert.deepEqual(result.coords.C,[7,9]);
 assert.deepEqual(result.coords.D,[2,4]);
 assert.equal(result.dof,1);
 assert.equal(solveSketch(applySolution(doc,result)).dof,1);
 assert.throws(()=>solveSketch(doc,['A']),/约束/);
});

test('连续水平拖动只改变所在分量，重复关系不消耗自由度',()=>{
 const doc=blankPattern();
 doc.points=Array.from({length:96},(_,i)=>({id:String(i),x:i,y:i%2}));
 for(let i=1;i<95;i++)doc.constraints.push({id:'h'+i,kind:'horizontal',points:[String(i-1),String(i)]});
 doc.constraints.push({id:'h',kind:'horizontal',points:['0','94']});
 doc.points[54].y=1.25;
 const result=solveSketch(doc,['54']);
 assert.equal(result.dof,96);
 for(let i=0;i<95;i++)assert.deepEqual(result.coords[i],[i,1.25]);
 assert.deepEqual(result.coords[95],[95,1]);
});

test('相切根恰在初值、区间端点时仍可反求，保留相邻异根，常量关系报欠约束',()=>{
 const doc=sketch([[0,0],[1,0],[.5,'(t-2)^2']],'collinear');
 doc.variables=[{name:'t',value:2,min:0,max:4}];
 assert.equal(solveSketch(doc,['A','B','C'],['t']).dof,0);
 for(const min of [0,2]){
  doc.variables[0].min=min;
  const results=solveVariableCandidates(doc,'t');
  assert.equal(results.length,1);
  assert.ok(Math.abs(results[0].values.t-2)<1e-10);
 }
 doc.variables[0].min=0;
 doc.points[2].y='(t-2)^2-1e-10';
 const results=solveVariableCandidates(doc,'t');
 assert.equal(results.length,2);
 for(const [i,result] of results.entries())assert.ok(Math.abs(result.values.t-(i===0?1.99999:2.00001))<1e-10);
 doc.points[2].y='t-t';
 assert.throws(()=>solveVariableCandidates(doc,'t'),/欠约束/);
});

test('反求复查区分三角函数的舍入零区间和仅接近目标的局部极值',()=>{
 const doc=sketch([[0,0],[1,0],[.5,'cos(t-2)-1']],'collinear');
 doc.variables=[{name:'t',value:1,min:0,max:4}];
 const roots=solveVariableCandidates(doc,'t');
 assert.equal(roots.length,1);
 assert.ok(Math.abs(roots[0].values.t-2)<1e-10);
 doc.variables.push({name:'unrelated',value:'floor(t)'});
 doc.points.push({id:'Z',x:'round(t)',y:'unrelated'});
 assert.deepEqual(solveVariableCandidates(doc,'t').map(s=>s.values.t),[2]);
 doc.points[2].y='(t-2)^2+1e-11';
 assert.throws(()=>solveVariableCandidates(doc,'t'),/未确认/);
});

test('反求共点的微小非零值及跨零区间写回后仍精确重合',()=>{
 const doc=sketch([[0,0],[0,'t']],'coincident');
 doc.variables=[{name:'t',value:1,min:-3,max:4}];
 for(const target of [0,1e-5]){
  doc.points[0].y=target;
  const results=solveVariableCandidates(doc,'t');
  assert.equal(results.length,1);
  assert.equal(results[0].values.t,target);
  const saved=applySolution(doc,results[0]);
  assert.equal(saved.points[1].y,'t');
  assert.equal(solveSketch(saved,['A','B']).residual,0);
 }
});

test('缩放后角度端点和反向支不变，联立半径保留局部秩',()=>{
 for(const angle of [0,30,90,179,180])for(const size of [1e-8,1,1e8]){
  const doc=sketch([[size,0],[0,0],[size,-size]],'angle',angle);
  doc.constraints.push({id:'半径',kind:'distance',points:['B','C'],value:size});
  const result=solveSketch(doc,['A','B']);
  assert.equal(result.dof,0);
  const rad=angle*Math.PI/180;
  near(result.coords.C,size*Math.cos(rad),-size*Math.sin(rad),size*1e-9);
 }
});

test('长距离链拖动后所有边保持原长，汇合的坐标也参与联立差分',()=>{
 const doc=blankPattern();
 doc.points=Array.from({length:96},(_,i)=>({id:String(i),x:i,y:0}));
 doc.points[0].x=.1;
 for(let i=1;i<96;i++){
  const points=[String(i-1),String(i)];
  doc.constraints.push({id:'d'+i,kind:'distance',value:1,points},{id:'h'+i,kind:'horizontal',points});
 }
 const result=solveSketch(doc,['0']);
 assert.equal(result.dof,0);
 for(let i=1;i<96;i++){
  assert.ok(Math.abs(result.coords[i][0]-result.coords[i-1][0]-1)<1e-9);
  assert.equal(result.coords[i][1],0);
 }
 assert.ok(solveSketch(applySolution(doc,result),doc.points.map(p=>p.id)).residual<1e-9);
});

test('连续解区间及其单侧边界不列为孤立候选，接近零的正极小值不能通过',()=>{
 const doc=sketch([[0,0],[1,0],[.5,0]],'collinear');
 doc.variables=[{name:'t',min:-1,max:2,value:.3}];
 for(const expression of ['floor(t)','max(0,t)','min(0,t)','round(t)','max(0,abs(t)-1e-8)']){
  doc.points[2].y=expression;
  assert.throws(()=>solveVariableCandidates(doc,'t'),/欠约束|连续解/);
 }
 for(const expression of ['(t-1)^2+1e-14','(t-1)^2+1e-24','floor(t)+1e-15']){
  doc.points[2].y=expression;
  assert.throws(()=>solveVariableCandidates(doc,'t'),/未确认/);
 }
 doc.points[2].y='t^2-2';
 const result=solveVariableCandidates(doc,'t');
 assert.equal(result.length,1);
 assert.ok(Math.abs(result[0].values.t-Math.SQRT2)<1e-14);
});

test('极宽区间不合并已证实的两个异根，初值越出依赖公式定义域仍可反求',()=>{
 const doc=sketch([[0,0],[1,0],[.5,'t*(t-1)']],'collinear');
 doc.variables=[{name:'t',min:0,max:1e11,value:1}];
 assert.deepEqual(solveVariableCandidates(doc,'t').map(q=>q.values.t),[0,1]);
 doc.variables=[{name:'t',min:-1,max:1,value:-.5},{name:'f',value:'sqrt(t)'}];
 doc.points[2].y='f-.5';
 const before=structuredClone(doc);
 const solutions=solveVariableCandidates(doc,'t');
 assert.equal(solutions.length,1);
 assert.ok(Math.abs(solutions[0].values.t-.25)<1e-14);
 assert.deepEqual(doc,before);
});
