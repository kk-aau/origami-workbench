import {dependencies,evaluateScalar,evaluateVariables,validateVariables} from './expressions';
import {arity,type Constraint,type PatternDocument,type Scalar,type Values,type XY} from './model';
import {sparseRank,sparseStep,type SparseRow} from './sparse';

type Coords=Record<string,XY>;
interface State {coords:Coords;values:Values}
interface Solution extends State {residual:number;dof:number}
interface Parameter {initial:number;scale:number;low:number;high:number;point?:string;axis?:number;name?:string}
const tolerance=1e-9;
const sub=(a:XY,b:XY):XY=>[a[0]-b[0],a[1]-b[1]];
const add=(a:XY,b:XY):XY=>[a[0]+b[0],a[1]+b[1]];
const mul=(a:XY,s:number):XY=>[a[0]*s,a[1]*s];
const dot=(a:XY,b:XY)=>a[0]*b[0]+a[1]*b[1];
const cross=(a:XY,b:XY)=>a[0]*b[1]-a[1]*b[0];
const length=(a:XY)=>Math.hypot(a[0],a[1]);
const direction=(a:XY,b:XY)=>Math.atan2(cross(a,b),dot(a,b));
const wrap=(a:number,period:number)=>a-period*Math.floor(a/period+.5);
const angleSign=(a:XY,b:XY,c:XY)=>cross(sub(a,b),sub(c,b))<0?-1:1;
const label=(r:Constraint)=>`约束 ${r.id}（${r.points.join('、')}）`;
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);

function scalar(v:Scalar|undefined,values:Values,where:string){
 if(v===undefined)throw new Error(where+' 缺少数值');
 try{
  const n=typeof v==='number'?v:evaluateScalar(v,values);
  if(!Number.isFinite(n))throw new Error('数值溢出');
  return n;
 }catch(e){throw new Error(where+' '+errorText(e));}
}

function resolve(doc:PatternDocument,values:Values):State{
 const coords:Coords=Object.create(null);
 for(const p of doc.points){
  if(Object.hasOwn(coords,p.id))throw new Error('点标识重复 '+p.id);
  coords[p.id]=[scalar(p.x,values,'点 '+p.id+' 的 X'),scalar(p.y,values,'点 '+p.id+' 的 Y')];
 }
 return {coords,values};
}

function unit(v:XY,r:Constraint):XY{
 const n=length(v);
 if(!(n>0&&Number.isFinite(n)))throw new Error(label(r)+' 方向退化，不能使用零向量');
 return mul(v,1/n);
}

// 先平移到 A 再按弦长归一化，避免世界坐标平方相减造成消减误差。
function circumcenter(a:XY,b:XY,c:XY,r:Constraint):XY{
 const ab=sub(b,a),ac=sub(c,a),scale=Math.max(length(ab),length(ac));
 const u=mul(ab,1/scale),v=mul(ac,1/scale),den=2*cross(u,v);
 if(!(Math.abs(den)>1e-10))throw new Error(label(r)+' 前三点共线或过近，无法确定圆');
 return add(a,mul([dot(u,u)*v[1]-dot(v,v)*u[1],dot(v,v)*u[0]-dot(u,u)*v[0]],scale/den));
}

function mirror(a:XY,c:XY,d:XY,r:Constraint):XY{
 const u=unit(sub(d,c),r),ac=sub(a,c);
 return add(c,sub(mul(u,2*dot(ac,u)),ac));
}

interface Equation {relation:Constraint;scale:number;orientation:number;period:number}
function equation(r:Constraint,state:State):Equation{
 if(!Object.hasOwn(arity,r.kind)||arity[r.kind]!==r.points.length)
  throw new Error(label(r)+' 类型或选点数量错误');
 const p=r.points.map(id=>{
  if(!Object.hasOwn(state.coords,id))throw new Error(label(r)+' 找不到点 '+id);
  return state.coords[id];
 });
 const [a,b,c,d,e,f]=p;
 const lengths=p.slice(1).map(q=>length(sub(q,a)));
 let scale=Math.max(...lengths)||1,orientation=1,period=0;
 if(r.kind==='equalLength')scale=Math.max(length(sub(a,b)),length(sub(c,d)))||1;
 if(!Number.isFinite(scale))throw new Error(label(r)+' 坐标差超出数值范围');
 if(r.kind==='angle'||r.kind==='equalAngle'){
  orientation=angleSign(a,b,c)*(r.kind==='angle'?1:angleSign(d,e,f));
  period=2*Math.PI;
 }
 if(r.kind==='parallel'||r.kind==='perpendicular')period=Math.PI;
 return {relation:r,scale,orientation,period};
}

function residuals(eq:Equation,{coords,values}:State):number[]{
 const {relation:r,orientation,scale,period}=eq;
 const [a,b,c,d,e,f]=r.points.map(id=>coords[id]),ab=sub(b,a);
 const target=()=>scalar(r.value,values,label(r));
 const angle=(p:XY,q:XY,s:XY)=>direction(unit(sub(p,q),r),unit(sub(s,q),r));
 const unique=(points:XY[])=>{
  for(let i=0;i<points.length;i++)for(let j=0;j<i;j++)
   if(length(sub(points[i],points[j]))<=scale*1e-12)throw new Error(label(r)+' 点重合，几何退化');
 };
 switch(r.kind){
  case 'coincident':return mul(ab,1/scale);
  case 'horizontal':return [ab[1]/scale];
  case 'vertical':return [ab[0]/scale];
  case 'distance':{
   const n=target();
   if(n<0)throw new Error(label(r)+' 距离不能为负');
   if(r.value===0)return mul(ab,1/scale);
   return [(length(ab)-n)/(typeof r.value==='number'?n:scale)];
  }
  case 'collinear':{
   unique([a,b,c]);
   return [cross(unit(ab,r),sub(c,a))/scale];
  }
  case 'cocircular':{
   unique([a,b,c,d]);
   const o=circumcenter(a,b,c,r);
   return [(length(sub(d,o))-length(sub(a,o)))/scale];
  }
  case 'equalLength':{
   const cd=sub(d,c);
   unit(ab,r);unit(cd,r);
   return [(length(ab)-length(cd))/scale];
  }
  case 'parallel':case 'perpendicular':{
   const theta=direction(unit(ab,r),unit(sub(d,c),r));
   return [wrap(theta-(r.kind==='parallel'?0:Math.PI/2),period)];
  }
  case 'angle':{
   const n=target();
   if(n<0||n>180)throw new Error(label(r)+' 夹角须在 0 至 180 度之间');
   return [wrap(angle(a,b,c)-orientation*n*Math.PI/180,period)];
  }
  case 'equalAngle':return [wrap(angle(a,b,c)-orientation*angle(d,e,f),period)];
  case 'symmetric':return mul(sub(b,mirror(a,c,d,r)),1/scale);
 }
}

interface Evaluation extends State {errors:number[];cost:number;worst:number;at:string}
function evaluate(state:State,equations:Equation[]):Evaluation{
 const errors:number[]=[];
 let cost=0,worst=0,at='';
 for(const eq of equations)for(const v of residuals(eq,state)){
  if(!Number.isFinite(v*v))throw new Error(label(eq.relation)+' 数值溢出，无法确认误差');
  errors.push(v);
  cost+=v*v;
  if(Math.abs(v)>worst){worst=Math.abs(v);at=label(eq.relation);}
 }
 return {...state,errors,cost,worst,at};
}

// 单个约束首先用解析投影。平移两个自由端点时各承担一半，不动其余坐标。
function project(eq:Equation,state:State,parameters:Parameter[]){
 const r=eq.relation,[ia,ib,ic,id]=r.points,[a,b,c,d]=r.points.map(k=>state.coords[k]);
 const free=(point:string,axis:number)=>parameters.some(p=>p.point===point&&p.axis===axis);
 const movable=(point:string)=>free(point,0)&&free(point,1);
 const move=(point:string,q:XY)=>{if(movable(point))state.coords[point]=q;};
 const shift=(v:XY,axes:number[])=>{
  for(const k of axes){
   const fa=free(ia,k),fb=free(ib,k);
   if(fa)a[k]+=v[k]/(fb?2:1);
   if(fb)b[k]-=v[k]/(fa?2:1);
  }
 };
 const ab=sub(b,a);
 switch(r.kind){
  case 'coincident':shift(ab,[0,1]);break;
  case 'horizontal':shift(ab,[1]);break;
  case 'vertical':shift(ab,[0]);break;
  case 'distance':{
   const n=scalar(r.value,state.values,label(r));
   if(n===0)shift(ab,[0,1]);
   else shift(sub(ab,mul(unit(ab,r),n)),[0,1]);
   break;
  }
  case 'collinear':{
   const u=unit(ab,r);
   if(!movable(ia)&&!movable(ib))move(ic,add(a,mul(u,dot(sub(c,a),u))));
   break;
  }
  case 'cocircular':{
   if(movable(ia)||movable(ib)||movable(ic))break;
   const o=circumcenter(a,b,c,r);
   move(id,add(o,mul(unit(sub(d,o),r),length(sub(a,o)))));
   break;
  }
  case 'symmetric':
   if(!movable(ic)&&!movable(id)){
    if(!movable(ia))move(ib,mirror(a,c,d,r));
    else if(!movable(ib))move(ia,mirror(b,c,d,r));
   }
   break;
  case 'parallel':case 'perpendicular':case 'equalLength':{
   if(movable(ia)||movable(ib)||movable(ic)||!movable(id))break;
   const cd=sub(d,c),axis=r.kind==='perpendicular'?[-ab[1],ab[0]] as XY:ab;
   const v=r.kind==='equalLength'?mul(unit(cd,r),length(ab)):mul(unit(axis,r),length(cd)*(dot(cd,axis)<0?-1:1));
   move(id,add(c,v));
   break;
  }
 }
}

// 用行消元计算局部独立方程数，重复约束不消耗自由度。
function rank(matrix:number[][]){
 const rows=matrix.map(row=>{
  const max=row.reduce((n,v)=>Math.max(n,Math.abs(v)),0);
  return max?row.map(v=>v/max):row.slice();
 });
 let k=0;
 for(let j=0;k<rows.length&&j<rows[0].length;j++){
  let pivot=k;
  for(let i=k+1;i<rows.length;i++)if(Math.abs(rows[i][j])>Math.abs(rows[pivot][j]))pivot=i;
  if(Math.abs(rows[pivot][j])<1e-7)continue;
  [rows[pivot],rows[k]]=[rows[k],rows[pivot]];
  for(let i=k+1;i<rows.length;i++){
   const factor=rows[i][j]/rows[k][j];
   if(factor)for(let m=j;m<rows[i].length;m++)rows[i][m]-=factor*rows[k][m];
  }
  k++;
 }
 return k;
}

// 阻尼最小二乘。仅累加相关坐标的乘积，正定矩阵用 Cholesky 求解。
function step(jac:number[][],errors:number[],damping:number){
 const n=jac[0].length;
 const a=Array.from({length:n},()=>new Float64Array(n)),b=new Float64Array(n);
 jac.forEach((row,i)=>{
  for(let j=0;j<n;j++)if(row[j]){
   b[j]-=row[j]*errors[i];
   for(let k=0;k<=j;k++)a[j][k]+=row[j]*row[k];
  }
 });
 for(let i=0;i<n;i++){
  a[i][i]+=damping;
  for(let j=0;j<=i;j++){
   let v=a[i][j];
   for(let k=0;k<j;k++)v-=a[i][k]*a[j][k];
   a[i][j]=i===j?Math.sqrt(v):v/a[j][j];
  }
  for(let j=0;j<i;j++)b[i]-=a[i][j]*b[j];
  b[i]/=a[i][i];
 }
 for(let i=n-1;i>=0;i--){
  for(let j=i+1;j<n;j++)b[i]-=a[j][i]*b[j];
  b[i]/=a[i][i];
 }
 return b;
}

function clip(x:number,p:Parameter){return Math.max(p.low,Math.min(p.high,x));}
const spacing=(v:number)=>Math.max(Number.MIN_VALUE,Math.abs(v)*Number.EPSILON);

// 只沿约束实际引用的坐标和变量检查分段常数，避免无关草稿公式影响反求。
function hasPiecewiseTarget(doc:PatternDocument,name:string){
 const definitions=new Map(doc.variables.map(v=>[v.name,v.value]));
 const cache=new Map<string,number>([[name,1]]);
 function dependency(id:string):number{
  const cached=cache.get(id);
  if(cached!==undefined)return cached;
  const state=expression(definitions.get(id));
  cache.set(id,state);
  return state;
 }
 function expression(v:Scalar|undefined):number{
  if(typeof v!=='string')return 0;
  const state=dependencies(v).reduce((s,id)=>Math.max(s,dependency(id)),0);
  return state===1&&/\b(?:floor|ceil|round|min|max)\s*\(/u.test(v)?2:state;
 }
 const referenced=new Set(doc.constraints.flatMap(c=>c.points));
 return doc.constraints.some(c=>expression(c.value)===2)||
  doc.points.some(q=>referenced.has(q.id)&&(expression(q.x)===2||expression(q.y)===2));
}

// 单根的非零舍入残差须由邻近可表示数夹住。没有换号证据的非零极值
// 即使很小，也不能用残差阈值把它认作相切根。
function verifyRoot(doc:PatternDocument,p:Parameter,current:Evaluation,trial:(x:number[])=>Evaluation|undefined){
 const value=current.values[p.name!];
 if(current.worst!==0){
  const h=8*spacing(value);
  const left=trial([clip(value-h,p)]),right=trial([clip(value+h,p)]);
  if(current.worst>1e-13||!left||!right||Math.max(left.worst,right.worst)>tolerance||current.errors.some((e,i)=>
   e!==0&&Math.sign(left.errors[i])*Math.sign(right.errors[i])>0))
   throw new Error(current.at+' 接近目标，但无法确认反求根');
  return {value,continuous:false};
 }
 // 对两侧实际可观察到的连续零段，区别分段常数与浮点舍入平台。
 // 只有局部有界、两侧均已找到非零样本的舍入平台才允许收缩。
 const local=Math.min(p.scale,Math.max(1,Math.abs(value)));
 const probe=Math.max(64*spacing(value),local*1e-14);
 const side=(sign:number)=>{
  const first=clip(value+sign*probe,p);
  if(first===value||trial([first])?.worst!==0)return value;
  let a=first,b=clip(value+sign*Math.max(local*1e-5,probe*2),p);
  const outside=trial([b]);
  if(!outside||outside.worst===0)return;
  while(true){
   const mid=a+(b-a)/2;
   if(mid===a||mid===b)return a;
   const y=trial([mid]);
   if(!y)return;
   if(y.worst===0)a=mid;
   else b=mid;
  }
 };
 const lo=side(-1),hi=side(1);
 if(lo===undefined||hi===undefined)return {value,continuous:true};
 if(lo===hi)return {value,continuous:false};
 if(hasPiecewiseTarget(doc,p.name!))return {value,continuous:true};
 const center=lo===p.low?lo:hi===p.high?hi:lo+(hi-lo)/2;
 if(trial([center])?.worst!==0)throw new Error('无法确认反求根附近的零区间');
 return {value:center,continuous:false};
}

// 每个坐标轴单独消元。一个连通分量只保留一个自由坐标或固定来源，
// 遇到第二个固定来源时保留原方程，交由反求或冲突检查，不覆盖任何公式。
function bindAxes(doc:PatternDocument,base:State,fixed:Set<string>,relations:Equation[]){
 const parent=[new Map<string,string>(),new Map<string,string>()];
 const hard=[new Set<string>(),new Set<string>()];
 for(const p of doc.points){
  if(fixed.has(p.id)||p.locked||typeof p.x!=='number')hard[0].add(p.id);
  if(fixed.has(p.id)||p.locked||typeof p.y!=='number')hard[1].add(p.id);
 }
 function leader(id:string,k:number):string{
  const next=parent[k].get(id);
  if(next===undefined)return id;
  const root=leader(next,k);
  parent[k].set(id,root);
  return root;
 }
 const equations=relations.filter(({relation:r})=>{
  const axes=r.kind==='horizontal'?[1]:r.kind==='vertical'?[0]:
   r.kind==='coincident'||r.kind==='distance'&&r.value===0?[0,1]:[];
  let keep=!axes.length;
  for(const k of axes){
   const a=leader(r.points[0],k),b=leader(r.points[1],k);
   if(a===b)continue;
   if(!hard[k].has(b))parent[k].set(b,a);
   else if(!hard[k].has(a))parent[k].set(a,b);
   else keep=true;
  }
  return keep;
 });
 // 无固定来源时，均值使所有成员相对于初始位置的位移平方和最小。
 const followers=[new Map<string,string[]>(),new Map<string,string[]>()];
 parent.forEach((links,k)=>{
  const counts=new Map<string,number>();
  for(const id of links.keys()){
   const root=leader(id,k);
   const aliases=followers[k].get(root)??[];
   aliases.push(id);
   followers[k].set(root,aliases);
   if(hard[k].has(root))continue;
   const count=(counts.get(root)??1)+1;
   counts.set(root,count);
   const current=base.coords[root][k],value=base.coords[id][k];
   base.coords[root][k]=Math.sign(current)===Math.sign(value)?
    current+(value-current)/count:current*((count-1)/count)+value/count;
  }
 });
 function bind({coords}:State,root?:string,axis?:number){
  if(root!==undefined&&axis!==undefined){
   const aliases=followers[axis].get(root);
   if(aliases)for(const id of aliases)coords[id][axis]=coords[root][axis];
   return;
  }
  parent.forEach((links,k)=>{
   for(const [id,root] of links)coords[id][k]=coords[root][k];
  });
 }
 bind(base);
 return {leader,bind,equations};
}

function solve(doc:PatternDocument,pinned:string[],unknowns:string[]):Solution{
 const base=resolve(doc,evaluateVariables(doc.variables));
 const fixed=new Set(pinned);
 for(const id of fixed)if(!Object.hasOwn(base.coords,id))throw new Error('固定点不存在 '+id);
 if(!doc.constraints.length&&!unknowns.length){
  const dof=doc.points.reduce((n,p)=>p.locked||fixed.has(p.id)?n:
   n+Number(typeof p.x==='number')+Number(typeof p.y==='number'),0);
  return {...base,residual:0,dof};
 }
 const relations=doc.constraints.map(r=>equation(
  r.kind==='distance'&&!unknowns.length&&scalar(r.value,base.values,label(r))===0?{...r,value:0}:r,base));
 const {leader,bind,equations}=bindAxes(doc,base,fixed,relations);
 const scales=[new Map<string,number>(),new Map<string,number>()];
 for(const eq of equations)for(const id of eq.relation.points)for(let k=0;k<2;k++){
  const root=leader(id,k);
  scales[k].set(root,Math.min(scales[k].get(root)??Infinity,eq.scale));
 }
 const parameters:Parameter[]=[];
 let untouched=0;
 for(const point of doc.points){
  if(point.locked||fixed.has(point.id))continue;
  for(const [axis,x] of [point.x,point.y].entries())if(typeof x==='number'){
   if(leader(point.id,axis)!==point.id)continue;
   const scale=scales[axis].get(point.id);
   if(scale===undefined){untouched++;continue;}
   parameters.push({point:point.id,axis,initial:base.coords[point.id][axis],scale,low:-Infinity,high:Infinity});
  }
 }
 const variables=new Map<string,number>();
 for(const name of unknowns){
  if(variables.has(name))throw new Error('重复的待解变量 '+name);
  const v=doc.variables.find(q=>q.name===name);
  if(!v)throw new Error('待解变量不存在 '+name);
  if(typeof v.value!=='number')throw new Error('变量 '+name+' 由公式驱动，请先解除关联');
  const low=v.min??-Infinity,high=v.max??Infinity;
  if(!(low<high))throw new Error('变量 '+name+' 缺少可调整的区间');
  const scale=Number.isFinite(high-low)?high-low:Math.max(1,Math.abs(v.value));
  variables.set(name,parameters.length);
  parameters.push({name,initial:v.value,scale,low,high});
 }
 if(!equations.length)return {...base,residual:0,dof:untouched+parameters.length};

 const compute=(x:number[])=>{
  const values=variables.size?evaluateVariables(doc.variables.map(v=>{
   const i=variables.get(v.name);
   return i===undefined?v:{...v,value:x[i]};
  })):base.values;
  const state=resolve(doc,values);
  parameters.forEach((p,i)=>{if(p.point!==undefined)state.coords[p.point][p.axis!]=x[i];});
  bind(state);
  return evaluate(state,equations);
 };
 let x=parameters.map(p=>p.initial),current=evaluate(base,equations);
 if(current.worst>tolerance&&!variables.size&&equations.length===1&&parameters.length){
  const projected=resolve(doc,base.values);
  for(const p of parameters)projected.coords[p.point!][p.axis!]=p.initial;
  bind(projected);
  project(equations[0],projected,parameters);
  const next=parameters.map(p=>projected.coords[p.point!][p.axis!]);
  const candidate=compute(next);
  if(candidate.cost<current.cost){x=next;current=candidate;}
 }
 // 数字坐标的差分只重算实际引用该坐标（含重合别名）的方程。
 type Block={eq:Equation;start:number;width:number};
 const affected=[new Map<string,Block[]>(),new Map<string,Block[]>()];
 const periods:number[]=[];
 for(const eq of equations){
  const start=periods.length,width=residuals(eq,base).length;
  for(let k=0;k<2;k++)for(const root of new Set(eq.relation.points.map(id=>leader(id,k)))){
   const list=affected[k].get(root)??[];
   list.push({eq,start,width});
   affected[k].set(root,list);
  }
  for(let i=0;i<width;i++)periods.push(eq.period);
 }
 const trial=(next:number[])=>{
  if(!next.every(Number.isFinite))return;
  try{return compute(next);}catch{
   // 中间试探可能越出公式定义域或经过退化几何。它不能替代已校验的当前解。
   return;
  }
 };
 const scalarInverse=variables.size===1&&parameters.length===1;
 // 小草图保留原来的稠密路径；大工程仅存放有影响的偏导数。
 const sparse=parameters.length>192;
 function derivative(checkRank=false){
  const dense=sparse?[]:current.errors.map(()=>new Array<number>(parameters.length).fill(0));
  const rows:SparseRow[]=sparse?current.errors.map(()=>new Map()):[];
  parameters.forEach((p,j)=>{
   const blocks=p.point!==undefined?affected[p.axis!].get(p.point):undefined;
   // 接近端点时，两边使用相同的步长，避免裁剪后差分偏向区间内部。
   const h=Math.min(Math.max(p.scale*1e-6,Math.abs(x[j])*Number.EPSILON*16),
    p.high-x[j]||Infinity,x[j]-p.low||Infinity);
   const sample=(delta:number)=>{
    const value=clip(x[j]+delta,p);
    if(value===x[j])return;
    if(p.point!==undefined){
     const coord=current.coords[p.point],axis=p.axis!,errors:number[]=[];
     try{
      coord[axis]=value;
      bind(current,p.point,axis);
      for(const {eq} of blocks!){
       const row=residuals(eq,current);
       if(!row.every(Number.isFinite))return;
       errors.push(...row);
      }
      return {errors,delta:(value-x[j])/p.scale};
     }catch{return;}
     finally{coord[axis]=x[j];bind(current,p.point,axis);}
    }
    const xx=x.slice();
    xx[j]=value;
    const y=trial(xx);
    if(y)return {errors:y.errors,delta:(xx[j]-x[j])/p.scale};
   };
   const up=sample(h),down=sample(-h);
   if(!up&&!down)return;
   const difference=(i:number,local:number)=>{
    let dv=(up?.errors[local]??current.errors[i])-(down?.errors[local]??current.errors[i]);
    if(periods[i])dv=wrap(dv,periods[i]);
    // 孤立重根的两边同向偏离，中心导数为零。检查自由度时还须区分恒等式。
    if(checkRank&&scalarInverse&&up&&down&&dv===0)dv=up.errors[local]-current.errors[i];
    const d=dv/((up?.delta??0)-(down?.delta??0));
    if(!Number.isFinite(d))throw Error('约束偏导数溢出，无法确认自由度');
    if(sparse){if(d!==0)rows[i].set(j,d);}
    else dense[i][j]=d;
   };
   if(blocks){
    let local=0;
    for(const {start,width} of blocks)for(let k=0;k<width;k++)difference(start+k,local++);
   }else for(let i=0;i<current.errors.length;i++)difference(i,i);
  });
  return {dense,rows};
 }
 let damping=1e-5;
 for(let i=0;i<100&&parameters.length&&current.worst>tolerance;i++){
  const jac=derivative();
  let improved=false;
  for(let attempt=0;attempt<16;attempt++){
   const d=sparse?sparseStep(jac.rows,current.errors,parameters.length,damping):step(jac.dense,current.errors,damping);
   const next=x.map((v,j)=>clip(v+d[j]*parameters[j].scale,parameters[j]));
   const y=trial(next);
   if(y&&y.cost<current.cost){
    improved=true;current=y;x=next;
    damping=Math.max(1e-13,damping*.2);
    break;
   }
   damping*=10;
  }
  if(!improved)break;
 }
 if(current.worst>tolerance){
  const detail=parameters.length?'约束冲突或数值未收敛，请检查初值和区间':'与锁定点或公式矛盾';
  throw new Error(current.at+' '+detail+'，残差 '+current.worst.toExponential(3));
 }
 let continuous=false;
 if(scalarInverse){
  // 相切时残差是参数偏差的高次量，且一阶导数趋于零。直接在变量区间
  // 两侧寻找更小的残差，按参数精度停止，避免同一根返回一串近似值。
  const p=parameters[0];
  // 对普通单根先用无阻尼修正，特别是重合方程需要在写回时精确相等。
  for(let i=0;i<4&&current.worst>0;i++){
   const jac=derivative().dense;
   if(!jac.some(row=>row[0]))break;
   const next=clip(x[0]+step(jac,current.errors,0)[0]*p.scale,p);
   const y=trial([next]);
   if(!y||y.cost>=current.cost)break;
   current=y;x=[next];
  }
  let h=p.scale*1e-8;
  for(let i=0;i<128&&current.cost>0&&h>Math.abs(x[0])*Number.EPSILON/2;i++){
   const center=x[0];
   for(const sign of [-1,1]){
    const next=clip(center+sign*h,p);
    if(next===center)continue;
    const y=trial([next]);
    if(y&&y.cost<current.cost){x=[next];current=y;}
   }
   h*=x[0]===center ? .5 : 2;
  }
  const root=verifyRoot(doc,p,current,trial);
  continuous=root.continuous;
  if(root.value!==x[0]){x=[root.value];current=compute(x);}
 }
 // 用新的变量表重新解析公式，复核角度分支及求解后长度尺度。
 const verified=compute(x);
 const checks=relations.map(eq=>equation(eq.relation,verified));
 const result=evaluate(verified,checks);
 if(result.worst>tolerance)throw new Error(result.at+' 误差复核未通过，请调整初值或缩小区间');
 const jac=derivative(true);
 const independent=continuous?0:sparse?sparseRank(jac.rows,parameters.length):rank(jac.dense);
 return {coords:result.coords,values:result.values,residual:Math.max(verified.worst,result.worst),
  dof:untouched+parameters.length-independent};
}

export function solveSketch(doc:PatternDocument,pinned:string[]=[],unknowns:string[]=[]):Solution{
 return solve(doc,pinned,unknowns);
}

export function applySolution(doc:PatternDocument,solution:ReturnType<typeof solveSketch>):PatternDocument{
 return {...doc,
  points:doc.points.map(p=>{
   const [x,y]=solution.coords[p.id];
   if(p.locked)return p;
   return {...p,x:typeof p.x==='number'?x:p.x,y:typeof p.y==='number'?y:p.y};
  }),
  variables:doc.variables.map(v=>typeof v.value==='number'?{...v,value:solution.values[v.name]}:v)
 };
}

// 单变量多起点搜索只列出已复核的候选。区间内可能还有未发现的根，由调用方选择分支。
export function solveVariableCandidates(doc:PatternDocument,name:string):Solution[]{
 const v=doc.variables.find(q=>q.name===name);
 if(!v||typeof v.value!=='number')throw new Error('请选择数值变量 '+name+'，公式不可覆盖');
 const {min,max}=v;
 if(min===undefined||max===undefined||!Number.isFinite(max-min)||min>=max)
  throw new Error('请为 '+name+' 设置有效的有限上下界');
 validateVariables(doc.variables);
 const pinned=doc.points.map(q=>q.id),solutions:Solution[]=[];
 let problem='',underdetermined=false;
 const seeds=[v.value,...Array.from({length:33},(_,i)=>i===32?max:min+(max-min)*i/32)];
 if(min<0&&max>0)seeds.push(0);
 for(const value of new Set(seeds)){
  try{
   const result=solveSketch({...doc,variables:doc.variables.map(q=>q===v?{...v,value}:q)},pinned,[name]);
   if(result.dof){underdetermined=true;continue;}
   const match=solutions.findIndex(q=>Math.abs(q.values[name]-result.values[name])<=
    16*Math.max(spacing(q.values[name]),spacing(result.values[name])));
   if(match<0)solutions.push(result);
   else if(result.residual<solutions[match].residual)solutions[match]=result;
  }catch(e){problem ||= errorText(e);}
 }
 if(!solutions.length)throw new Error('变量 '+name+(underdetermined?' 欠约束，请增加有效目标':' 在区间内未确认有效解。'+problem));
 return solutions.sort((a,b)=>a.values[name]-b.values[name]);
}
