import assert from 'node:assert/strict'
import type {NumberNet} from '../../src/app/numberObliqueNet'
import type { FoldGraph,Point } from '../../src/core/types'

// (a+b√2)/c. All geometric comparisons and areas below use integer arithmetic.
type Q=[bigint,bigint,bigint]
type P=[Q,Q]
const abs=(x:bigint)=>x<0n?-x:x
function gcd(a:bigint,b:bigint){while(b){const t=a%b;a=b;b=t}return abs(a)}
function norm(a:bigint,b=0n,c=1n):Q{
  assert(c!==0n)
  if(c===1n)return [a,b,c]
  const g=gcd(gcd(a,b),c)*(c<0n?-1n:1n)
  return [a/g,b/g,c/g]
}
const q=(n:number)=>norm(BigInt(n))
const zero=q(0),two=q(2)
const add=([a,b,c]:Q,[d,e,f]:Q)=>norm(a*f+d*c,b*f+e*c,c*f)
const sub=([a,b,c]:Q,[d,e,f]:Q)=>norm(a*f-d*c,b*f-e*c,c*f)
const mul=([a,b,c]:Q,[d,e,f]:Q)=>norm(a*d+2n*b*e,b*d+a*e,c*f)
const div=([a,b,c]:Q,[d,e,f]:Q)=>norm((a*d-2n*b*e)*f,(b*d-a*e)*f,c*(d*d-2n*e*e))
const sign=(x:bigint)=>x<0n?-1:x>0n?1:0
function cmp([a,b,c]:Q,[d,e,f]:Q){
  const x=a*f-d*c,y=b*f-e*c
  return x===0n?sign(y):y===0n||sign(x)===sign(y)?sign(x):sign(x)*sign(x*x-2n*y*y)
}
const val=([a,b,c]:Q)=>(Number(a)+Number(b)*Math.SQRT2)/Number(c)
const magnitude=(v:Q)=>cmp(v,zero)<0?sub(zero,v):v
const pointDiff=(a:P,b:P):P=>[sub(a[0],b[0]),sub(a[1],b[1])]
const cross=([a,b]:P,[x,y]:P)=>sub(mul(a,y),mul(b,x))
const dist2=(a:P,b:P)=>{const [x,y]=pointDiff(a,b);return add(mul(x,x),mul(y,y))}
const area=(points:P[],ring:number[])=>div(ring.reduce((s,v,i)=>add(s,cross(points[v],points[ring[(i+1)%ring.length]])),zero),two)

type Edge={a:P,b:P,owners:number[][]}
function coalesce(graph:FoldGraph,points:P[]):Edge[]{
  const all=new Map<string,Edge>()
  for(const [i,[i1,i2]] of graph.edges_vertices.entries()){
    const [a,b]=[points[i1],points[i2]]
    const id=[a.join(),b.join()].sort().join('|')
    if(!all.has(id))all.set(id,{a,b,owners:[]})
    all.get(id)!.owners.push(graph.edges_faces![i])
  }
  return [...all.values()]
}
type Slice=(area:Q,x:number,y:number,faces:Set<number>,left:number[][],right:number[][])=>void
// Sweep one axis. Changes in the order of two affine functions can occur
// only at an endpoint or a proper crossing. Between consecutive events,
// integrating the thickness at the midpoint gives the exact trapezoid area.
function sweep(edges:Edge[],width:number,height:number,flip:boolean,visit:Slice){
  const marks=new Map<string,Q>()
  const mark=(x:Q)=>marks.set(x.join(),x)
  for(let x=0;x<=width;x++)mark(q(x))
  const lines=[]
  for(const e of edges){
    const x=flip?1:0,y=flip?0:1
    const [a,b]=cmp(e.a[x],e.b[x])<=0?[e.a,e.b]:[e.b,e.a]
    mark(a[x]);mark(b[x])
    if(cmp(a[x],b[x])===0)continue
    const m=div(sub(b[y],a[y]),sub(b[x],a[x]))
    lines.push({lo:a[x],hi:b[x],m,c:sub(a[y],mul(m,a[x])),owners:e.owners})
  }
  for(let y=0;y<=height;y++)lines.push({lo:zero,hi:q(width),m:zero,c:q(y),owners:[]})
  lines.sort((a,b)=>cmp(a.lo,b.lo))
  for(let i=0;i<lines.length;i++){
    const a=lines[i]
    for(let j=i+1;j<lines.length;j++){
      const b=lines[j]
      if(cmp(b.lo,a.hi)>=0)break
      if(!cmp(a.m,b.m))continue
      const x=div(sub(b.c,a.c),sub(a.m,b.m))
      if(cmp(x,b.lo)>0&&cmp(x,a.hi)<0&&cmp(x,b.hi)<0)mark(x)
    }
  }
  const events=[...marks.values()].sort(cmp)
  let col=0
  for(let i=1;i<events.length;i++){
    const x=div(add(events[i-1],events[i]),two),w=sub(events[i],events[i-1])
    while(cmp(x,q(col+1))>0)col++
    const active=lines.filter(l=>cmp(x,l.lo)>0&&cmp(x,l.hi)<0)
      .map(l=>({y:add(mul(l.m,x),l.c),owners:l.owners})).sort((a,b)=>cmp(a.y,b.y))
    const inside=new Set<number>()
    let row=0
    for(let j=0;j<active.length;){
      const y=active[j].y,owners:number[][]=[]
      while(j<active.length&&!cmp(active[j].y,y))owners.push(...active[j++].owners)
      const seen=new Set<number>()
      for(const fs of owners)for(const f of fs){
        assert(!seen.has(f),'面片重复边')
        seen.add(f)
        if(!inside.delete(f))inside.add(f)
      }
      if(j===active.length)break
      const end=active[j].y,next:number[][]=[]
      for(let k=j;k<active.length&&!cmp(active[k].y,end);k++)next.push(...active[k].owners)
      while(cmp(y,q(row+1))>=0)row++
      visit(mul(w,sub(end,y)),flip?row:col,flip?col:row,inside,owners,next)
    }
    assert.equal(inside.size,0)
  }
}

type RecordMeta=NumberNet&{version:number}
type Order=[number,number,number]
const bounds=(points:P[],w:number,h:number)=>{
  for(const [x,y] of points)assert(cmp(x,zero)>=0&&cmp(y,zero)>=0&&cmp(x,q(w))<=0&&cmp(y,q(h))<=0,'顶点越界')
}
function lift(source:FoldGraph,folded:Point[],record:RecordMeta){
  const xy:P[]=[],uv:P[]=[]
  const tenth=(v:number)=>norm(BigInt(v),0n,10n)
  if(record.version===3){
    const turns=new Map(record.turns)
    const inverse=new Map(record.points.map(([x,y],i)=>[[x*10,y*10].join(),i]))
    assert.equal(inverse.size,record.points.length)
    for(const p of source.vertices_coords){
      const index=inverse.get(p.join())
      assert(index!==undefined,'原纸与根式表不符')
      const raw=record.points[index],exact=turns.get(index)
      if(exact){
        // Compare the exact dyadic proxy used in the CP, independently of
        // the algebra used below for true intersections and areas.
        const scale=1n<<40n,root=BigInt(Math.round(Math.SQRT2*Number(scale)))
        assert.equal(exact.length,4)
        for(const [j,[a,b]] of exact.entries()){
          assert.equal(BigInt(raw[j]*Number(2n*scale)),BigInt(a)*scale+BigInt(b)*root,'根式与图形坐标不一致')
        }
      }
      const [x,y,u,v]=exact?exact.map(([a,b])=>norm(BigInt(a),BigInt(b),2n)):raw.map(v=>tenth(v*10))
      xy.push([x,y]);uv.push([u,v])
    }
  }else{
    assert.equal(record.version,2)
    const x0=Math.min(...folded.map(p=>p[0])),y0=Math.min(...folded.map(p=>p[1]))
    for(const [x,y] of source.vertices_coords)xy.push([tenth(x),tenth(y)])
    for(const [x,y] of folded)uv.push([tenth(x-x0),tenth(y-y0)])
  }
  bounds(xy,record.side,record.side);bounds(uv,15,5)
  return {xy,uv}
}
function contact(pile:number[],sides:number[][]){
  if(!sides.length)return
  const partner=new Map<number,number>(),nest:number[]=[]
  for(const [a,b] of sides)if(b===undefined)partner.set(a,-1)
  else{
    partner.set(a,b);partner.set(b,a)
    assert.equal(pile.includes(a),pile.includes(b),'折口两侧未同时出现')
  }
  for(const f of pile){
    const g=partner.get(f)
    if(g===undefined)assert(!nest.length,'平纸穿过折口')
    else if(g!==-1){
      if(pile.indexOf(f)<pile.indexOf(g))nest.push(g)
      else assert.equal(nest.pop(),f,'同侧折口穿插')
    }
  }
  assert(!nest.length)
}

export function exactCheck(source:FoldGraph,folded:Point[],anchor:number,record:RecordMeta,rows:string[],orders:Order[]){
  const {xy,uv}=lift(source,folded,record),n=record.side
  const rings=source.faces_vertices!,N=rings.length,edgeFaces=source.edges_faces!
  assert.equal(xy.length-source.edges_vertices.length+N,1)
  const start=rings[anchor][0],translate=pointDiff(xy[start],uv[start])
  for(const t of rings[anchor])assert.deepEqual(pointDiff(xy[t],uv[t]),translate,'起始面旋转或翻面')
  for(const [v,p] of uv.entries())for(const j of [0,1])assert(Math.abs(folded[v][j]-10*val(add(p[j],translate[j])))<1e-8,'回读姿态偏差')
  const directed=new Map<string,number>()
  let paper=zero
  const front=rings.map((ring,f)=>{
    const a=area(xy,ring),b=area(uv,ring)
    assert(cmp(a,zero)>0&&!cmp(a,magnitude(b)),'面片面积失真')
    paper=add(paper,a)
    const [i,j]=ring
    const k=ring.find(v=>cmp(cross(pointDiff(xy[j],xy[i]),pointDiff(xy[v],xy[i])),zero)!==0)
    assert(k!==undefined)
    for(const [r,v] of ring.entries()){
      const key=[v,ring[(r+1)%ring.length]].join()
      assert(!directed.has(key));directed.set(key,f)
      for(const u of [i,j,k])assert(!cmp(dist2(xy[u],xy[v]),dist2(uv[u],uv[v])),'面片不保距')
    }
    return cmp(b,zero)>0
  })
  assert.equal(cmp(paper,q(n*n)),0)
  const above=new Set<number>(),overlaps=new Set<number>()
  for(const [a,b,normal] of orders){
    assert(a!==b&&!above.has(a*N+b)&&!above.has(b*N+a))
    assert.equal(normal,front[b]?1:-1)
    above.add(a*N+b)
  }
  let perimeter=zero,bisectors=0,non45=0,length=0
  const adjacency=rings.map(()=>[] as number[])
  for(const [i,[a,b]] of source.edges_vertices.entries()){
    const kind=source.edges_assignment[i],fs=edgeFaces[i]
    const key=[a,b].join(),rev=[b,a].join()
    assert.deepEqual([directed.get(key),directed.get(rev)].filter(t=>t!==undefined).sort(),fs.slice().sort())
    directed.delete(key);directed.delete(rev)
    const [dx,dy]=pointDiff(xy[a],xy[b]).map(magnitude)
    assert(cmp(add(dx,dy),zero)>0)
    if(kind==='B'){
      assert.equal(fs.length,1)
      assert([0,1].some(j=>!cmp(xy[a][j],xy[b][j])&&(!cmp(xy[a][j],zero)||!cmp(xy[a][j],q(n)))))
      perimeter=add(perimeter,add(dx,dy));continue
    }
    assert.equal(fs.length,2)
    const [p,r]=fs
    adjacency[p].push(r);adjacency[r].push(p)
    assert.notEqual(front[p],front[r])
    assert(above.has(p*N+r)||above.has(r*N+p))
    assert.equal(kind,front[above.has(p*N+r)?p:r]?'M':'V')
    length+=Math.hypot(val(dx),val(dy))
    if(cmp(dx,zero)&&cmp(dy,zero)&&cmp(dx,dy)){
      non45++
      const [s,l]=cmp(dx,dy)<0?[dx,dy]:[dy,dx]
      if(!cmp(s,mul(l,norm(-1n,1n))))bisectors++
    }
  }
  assert.equal(directed.size,0)
  assert.equal(cmp(perimeter,q(4*n)),0)
  const reachable=new Set([anchor])
  for(const f of reachable)for(const g of adjacency[f])reachable.add(g)
  assert.equal(reachable.size,N)
  const material=rings.map(()=>zero)
  sweep(coalesce(source,xy),n,n,false,(a,x,y,faces)=>{
    assert.equal(faces.size,1,'原纸空洞或重叠')
    for(const f of faces)material[f]=add(material[f],a)
  })
  for(const [f,ring] of rings.entries())assert.equal(cmp(material[f],area(xy,ring)),0)
  const projected=coalesce(source,uv)
  const visible=new Set<number>(),piles=new Map<string,number[]>()
  const hist=Array.from({length:21},()=>zero)
  const strips:number[][]=[];let parts=0,smallest=q(75),thick2=zero
  for(const flip of [false,true]){
    const byFace=rings.map(()=>zero),byTile=Array.from({length:75},()=>zero)
    const bins=flip?Array.from({length:21},()=>zero):hist
    sweep(projected,flip?5:15,flip?15:5,flip,(a,x,y,faces,left,right)=>{
      assert(cmp(a,zero)>0)
      const d=faces.size
      assert(d>0&&d<=20,'露空或超过20层')
      const key=[...faces].sort((a,b)=>a-b).join()
      let pile=piles.get(key)
      if(!pile){
        pile=[...faces].sort((a,b)=>above.has(a*N+b)?-1:1)
        for(let i=0;i<d;i++)for(let j=i+1;j<d;j++){
          const pair=pile[i]*N+pile[j]
          assert(above.has(pair),'缺少面序或存在环')
          overlaps.add(pair)
        }
        piles.set(key,pile)
      }
      try{contact(pile,left);contact(pile,right)}catch(err){throw Error(JSON.stringify({x,y,pile,left,right,error:String(err)}))}
      visible.add(pile[0])
      assert.equal(front[pile[0]],rows[y][x]==='#','显色错误 '+[x,y])
      for(const f of faces)byFace[f]=add(byFace[f],a)
      byTile[15*y+x]=add(byTile[15*y+x],a)
      bins[d]=add(bins[d],a)
      if(!flip){strips.push([x,y,pile[0],+front[pile[0]],val(a)]);parts++;if(cmp(a,smallest)<0)smallest=a}
    })
    for(const a of byTile)assert(!cmp(a,q(1)))
    assert.deepEqual(byFace,material)
    assert.deepEqual(bins,hist)
  }
  assert.deepEqual(overlaps,above)
  let peak=0,weighted=zero
  for(const [d,a] of hist.entries())if(cmp(a,zero)>0){
    peak=d;weighted=add(weighted,mul(q(d),a));thick2=add(thick2,mul(q(d*d),a))
  }
  assert.equal(cmp(weighted,q(n*n)),0)
  return {peak,peakArea:val(hist[peak]),exactPeakArea:hist[peak].map(String),depthArea:hist.map(val),
    exactDepthArea:hist.map(a=>a.map(String)),exactConcentration:thick2.map(String),
    concentration:val(thick2),mean:n*n/75,length,bisectors,non45,parts,smallest:val(smallest),visible,piles,strips}
}
