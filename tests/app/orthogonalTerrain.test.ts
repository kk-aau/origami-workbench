import {reliefText} from '../../src/app/reliefText'
import test from 'node:test'
import {orthogonalTerrain,terrainGeometry,terrainSize,terrainTopFaces} from '../../src/app/orthogonalTerrain'
import {buildFold} from '../../src/core/geometry'
import assert from 'node:assert/strict'
type Vector=number[];
const sub=(a:Vector,b:Vector)=>a.map((x,i)=>x-b[i]),add=(a:Vector,b:Vector)=>a.map((x,i)=>x+b[i]),mul=(a:Vector,k:number)=>a.map(x=>x*k),len=(a:Vector)=>Math.hypot(...a)
function check(grid:Parameters<typeof orthogonalTerrain>[0]){
 const doc=orthogonalTerrain(grid),{cols,vertices}=terrainGeometry(grid),h=cols/600
 const {vertices_coords:P,edges_vertices:E,faces_vertices:faces,edges_foldAngle:A}=buildFold(doc).graph
 const F=faces!
 const adj=new Map,angles=new Map
 E.forEach(([a,b],i)=>{angles.set(a+','+b,A[i]);angles.set(b+','+a,A[i])})
 const pairs=(f:number[])=>f.map((a,i)=>[a,f[(i+1)%f.length]])
 F.forEach((f,i)=>pairs(f).forEach(e=>adj.set(e.join(),i)))
 const q=[F.findIndex(f=>f.some(v=>len(P[v])<1e-8)&&f.some(v=>P[v][0]>0&&P[v][1]===0))],T:Vector[][]=[],V:Vector[]=[]
 T[q[0]]=[[0,0,-.5],[0,0,h],grid.cells[0].some(Boolean)?[h,0,0]:[0,h,0]]
 let gap=0,stretch=0
 for(const i of q){
  const [o,u,v]=T[i],p=(a:number)=>add(o,add(mul(u,P[a][0]),mul(v,P[a][1])))
  for(const [a,b] of pairs(F[i])){
   V[a]??=p(a)
   gap=Math.max(gap,len(sub(V[a],p(a))))
   const j=adj.get(b+','+a)
   if(j==null||T[j])continue
   const r=-angles.get(a+','+b)*Math.PI/180,d=sub(p(b),p(a)),axis=mul(d,1/len(d)),[x,y,z]=axis
   function rot(w:Vector){
    const [l,m,n]=w,C=Math.cos(r)
    return add(add(mul(w,C),mul(axis,(1-C)*(l*x+m*y+n*z))),mul([y*n-z*m,z*l-x*n,x*m-y*l],Math.sin(r)))
   }
   T[j]=[add(p(a),rot(sub(o,p(a)))),rot(u),rot(v)]
   q.push(j)
  }
 }
 assert.equal(q.length,F.length)
 for(const [a,b] of E)stretch=Math.max(stretch,Math.abs(len(sub(V[a],V[b]))-h*len(sub(P[a],P[b]))))
 P.forEach(([x,y],i)=>{
 const actual=V[i],expected=vertices[Math.round(x*h*2)+(cols+1)*Math.round(y*h*2)];
 assert(len(sub(actual,expected))<1e-7,JSON.stringify({x,y,actual,expected}))
 })
 assert(gap<1e-7&&stretch<1e-7,JSON.stringify({gap,stretch}))
 const tops=terrainTopFaces(grid)
 assert.equal(tops.length,grid.width*grid.height)
 for(const {x,y,points} of tops){
  const offsets=[[0,0],[1,0],[1,1],[0,1]]
  points.forEach(([u,v],i)=>{
   const index=Math.round(u*h*2)+(cols+1)*Math.round(v*h*2)
   assert.deepEqual(vertices[index],[x+offsets[i][0],y+offsets[i][1],grid.cells[y][x]])
  })
 }
}

test('多层地形从 CP 的实际折角递推闭合，屋顶、侧壁与截面一致',()=>{
 for(const cells of [[[1,2,3]],[[0]],[[1]],[[0,0],[1,3]],[[1,0],[0,2]],[[3,3,3],[3,0,3],[3,3,3]],[[1,2],[3,1],[0,2]]])
  check({cells,width:cells[0].length,height:cells.length})
})

test('小型地形全部组合保持半格等距，包括在零高度等待',()=>{
 for(let n=0;n<81;n++){
  const [a,b,c,d]=Array.from({length:4},(_,i)=>Math.floor(n/3**i)%3)
  const grid={width:2,height:2,cells:[[a,b],[c,d]]}
  const {cols,rows,vertices,faces}=terrainGeometry(grid)
  assert.deepEqual(terrainSize(grid),{cols,rows})
  assert.equal(vertices.length,(cols+1)*(rows+1))
  let area=0
  for(const face of faces){
   area+=(face.length-2)/2
   for(const i of face)for(const j of face){
    const distance=Math.hypot(i%(cols+1)-j%(cols+1),Math.floor(i/(cols+1))-Math.floor(j/(cols+1)))/2
    assert.equal(len(sub(vertices[i],vertices[j])),distance)
   }
  }
  assert.equal(area,cols*rows)
 }
})

test('拒绝负高度、分数和缺格，避免生成残缺地形',()=>{
 for(const cells of [[[-1]],[[1.5]],[[]]])assert.throws(()=>orthogonalTerrain({width:1,height:1,cells}))
})

test('多高度转折条的纯平折内点满足山谷数差、交替角和及窄扇区异号条件',()=>{
 const cases=[[[1,2,3]],[[3,0],[0,3]],[[1,2,3],[3,2,1]],reliefText('FOLD',3).cells]
 for(const cells of cases){
  const grid={width:cells[0].length,height:cells.length,cells}
  const doc=orthogonalTerrain(grid,terrainSize(grid).cols)
  const stars=new Map<string,{direction:number,angle:number}[]>()
  for(const {a,b,angle} of doc.segments){
   for(const [p,q] of [[a,b],[b,a]]){
    const key=p.join(),star=stars.get(key)??[]
    // Every ray is on the half-grid or a diagonal. Measure in eighth-turns.
    const direction=Math.round(Math.atan2(q[1]-p[1],q[0]-p[0])*4/Math.PI)
    star.push({direction,angle:angle??0})
    stars.set(key,star)
   }
  }
  let checked=0
  for(const [key,star] of stars){
   if(star.some(ray=>Math.abs(ray.angle)!==180))continue
   checked++
   assert.equal(Math.abs(star.reduce((s,ray)=>s+Math.sign(ray.angle),0)),2,key)
   star.sort((a,b)=>a.direction-b.direction)
   const sectors=star.map(({direction},i)=>(star[(i+1)%star.length].direction-direction+8)%8)
   assert.equal(sectors.reduce((s,x,i)=>s+(i%2?x:0),0),4,key)
   sectors.forEach((x,i)=>{
    const j=(i+1)%star.length
    if(sectors[(i+star.length-1)%star.length]>x&&x<sectors[j])assert.equal(star[i].angle,-star[j].angle,key)
   })
  }
  assert.ok(checked>0)
 }
})

