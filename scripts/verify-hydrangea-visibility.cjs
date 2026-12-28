// 仅核验已知 V4 导出版本。必须显式指定本地 dist，不读取工程数据。
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
if (process.argv.length !== 3 || !process.argv[2].trim()) {
  console.error('用法：node scripts/verify-hydrangea-visibility.cjs <V4-dist目录>');
  process.exit(2);
}
const files = {
  'geometry.js': 'e96526a18062f0c97b49a20880b7ac7b4c12ec88ba506dbf9b0aa1f8ade98b5b',
  'layer-worker.js': '4cddbe1f15aa9f3cc78cb83eccc46bd82878376bca6ff2dcb9eb4a9271b60a71',
};
const ctx = vm.createContext({self:{}});
for (const [filename, hash] of Object.entries(files)) {
  const data = fs.readFileSync(path.join(process.argv[2],filename));
  assert.equal(createHash('sha256').update(data).digest('hex'),hash,filename+' 不匹配已知 V4 版本');
  vm.runInContext(data.toString('utf8'), ctx, {filename});
}
// 以展开坐标识别新增沉折环，以投影坐标判断外露。
const {buildDesign,project}=ctx.HydGeometry;
const diff=([x,y],[a,b])=>[x-a,y-b],cross=([x,y],[a,b])=>x*b-y*a,dot=([x,y],[a,b])=>x*a+y*b;
const edges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]]);
function inside([x,y],p){
 let v=false;
 for(const [[a,b],[c,d]] of edges(p))if((b>y)!=(d>y)&&x<a+(c-a)*(y-b)/(d-b))v=!v;
 return v
}
function on(p,a,b){
 const u=diff(p,a),v=diff(b,a);
 return Math.abs(cross(u,v))<1e-9&&dot(u,v)>=-1e-9&&dot(u,v)<=dot(v,v)+1e-9
}
// 按穿越点与共线端点分段，每段两侧分别检查最外层。
function divide(a,b,all){
 const u=diff(b,a),ts=new Set([0,1]);
 for(const [c,d] of all){
  for(const p of [c,d])if(on(p,a,b))ts.add(dot(diff(p,a),u)/dot(u,u));
  const v=diff(d,c),w=diff(c,a),k=cross(u,v);
  if(Math.abs(k)<1e-9)continue;
  const t=cross(w,v)/k,s=cross(w,u)/k;
  if(t>0&&t<1&&s>=0&&s<=1)ts.add(t)
 }
 return [...ts].sort((a,b)=>a-b)
}
const make=depth=>buildDesign(1,1,0,0,[{type:['base','square','hyd','hyd'][depth],depth}]);
const base=make(0);
const contained=(l,g)=>g.lines.some(e=>on(l.a,e.a,e.b)&&on(l.b,e.a,e.b));
for(let depth=1;depth<=3;depth++){
 const g=make(depth),p=project(g),graph=ctx.HydLayer.graphOf(g,p);
 const sol=ctx.ear.layer.solveLayerOrders(graph,1e-7),result=ctx.HydLayer.solveOrder(g,p,ctx.ear);
 if(!result.order||sol.branches?.length)throw Error('Requires unbranched complete order');
 const all=p.faces.flatMap(f=>edges(f.points)),groups=Array.from({length:depth},()=>({segments:0,length:0,front:0,back:0,frontOutline:0,backOutline:0,frontFaces:new Set(),backFaces:new Set()}));
 const unique=new Set(),levels=Array.from({length:depth},(_,i)=>make(i+1));
 for(const l of g.lines){
  if(contained(l,base))continue; // exclude split and reassigned radial creases
  const group=groups[levels.findIndex(h=>contained(l,h))];
  group.segments++;
  const adj=p.faces.flatMap((f,i)=>edges(f.source).some(([a,b])=>on(l.a,a,b)&&on(l.b,a,b))?[i]:[]);
  if(adj.length!==2)throw Error('adjacency');
  const f=p.faces[adj[0]], [a,b]=[l.a,l.b].map(v=>f.points[f.source.findIndex(w=>Math.hypot(...diff(v,w))<1e-9)]);
  unique.add([a.join(','),b.join(',')].sort().join(' / '));
  const u=diff(b,a),len=Math.hypot(...u),ts=divide(a,b,all);
  group.length+=len;
  for(let i=1;i<ts.length;i++){
   const t=(ts[i-1]+ts[i])/2,L=(ts[i]-ts[i-1])*len;
   if(L<1e-9)continue;
   const stacks=[-1,1].map(sign=>{
    const q=[a[0]+u[0]*t-sign*u[1]*1e-6/len,a[1]+u[1]*t+sign*u[0]*1e-6/len];
    return result.order.filter(j=>inside(q,p.faces[j].points))
   });
   if(!group.example&&a[1]===b[1]&&a[1]<2&&adj.every(j=>stacks.some(s=>s.includes(j)))){
    const stack=stacks.find(s=>s.includes(adj[0]));
    group.example={l,a,b,adj,t,stack,frontSource:p.faces[stack.at(-1)].source,backSource:p.faces[stack[0]].source}
   }
   for(const [side,index] of [['front',-1],['back',0]]){
    const tops=stacks.map(stack=>stack.at(index));
    if(tops.some(j=>adj.includes(j)))group[side]+=L;
    if(tops[0]!==tops[1])group[side+'Outline']+=L;
    for(const j of tops)if(adj.includes(j))group[side+'Faces'].add(j);
    for(const stack of stacks)for(const j of stack){
     const top=stack.at(index);
     if(top!==j&&!sol.orders[[top,j].sort((a,b)=>a-b).join(' ')])throw Error('missing top relation')
    }
   }
  }
 }
 assert.equal(p.faces.length,[0,73,97,121][depth]);
 assert.equal(result.relations,[0,572,992,1524][depth]);
 for (const [i,group] of groups.entries()) {
   assert.equal(group.segments,24);
   assert.equal(group.length,12/(2**i));
   assert.equal(group.front,i===0?3:0);
   assert.equal(group.back,0);
   assert.equal(group.frontOutline,i===0?12:0);
   assert.equal(group.backOutline,0);
 }
 console.log(JSON.stringify({depth,faces:p.faces.length,relations:result.relations,groups,unique:[...unique]},(k,v)=>v instanceof Set?[...v]:v))
}
