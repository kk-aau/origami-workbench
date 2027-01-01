// pairs[k] = [a,b], a < b。正字面量 +(k+1) ⇔ (位移 a − 位移 b) · normals[a] > 0。
// 两面法向相反时仍只沿首面 a 的法向比较。若改用同一支撑面法向 N 比较
// x、y，令 a=min(x,y)，字面量乘 (x===a ? 1 : -1) * sign(normals[a] · N)。
// 每条规则的 clauses 取合取，子句内取析取。空子句为不依赖层序的直接穿插。
type V=[number,number,number];
export interface SectionGraph {
  faces_vertices:number[][];
  faces_edges:number[][];
  edges_vertices:number[][];
  edges_foldAngle:number[];
}
export interface SectionRule {
  kind:'hinge'|'flat'|'mixed';
  edges:number[];
  faces:number[];
  segment:[V,V];
  clauses:number[][];
}
interface Ray {face:number;direction:V}
interface Bounds {lo:V;hi:V}
interface Link extends Bounds {
  id:number;a:V;b:V;axis:V;length:number;rays:Ray[];
}
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:V,k:number):V=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([a,b,c]:V,[x,y,z]:V):V=>[b*z-c*y,c*x-a*z,a*y-b*x];
const norm=(v:V)=>Math.hypot(...v);
function unit(v:V){
  const l=norm(v);
  if(!(l>0&&Number.isFinite(l)))throw Error('截面存在退化方向。');
  return mul(v,1/l);
}
function bounds(p:V[]):Bounds{
  const lo:V=[...p[0]],hi:V=[...p[0]];
  for(const a of p)for(let j=0;j<3;j++){
    lo[j]=Math.min(lo[j],a[j]);
    hi[j]=Math.max(hi[j],a[j]);
  }
  return {lo,hi};
}
function overlaps(a:Bounds,b:Bounds,eps:number){
  for(let i=0;i<3;i++)if(a.lo[i]>b.hi[i]+eps||a.hi[i]<b.lo[i]-eps)return false;
  return true;
}
function normal(p:V[],eps:number){
  const sum:V=[0,0,0];
  for(let i=2;i<p.length;i++){
    const c=cross(sub(p[i-1],p[0]),sub(p[i],p[0]));
    for(let j=0;j<3;j++)sum[j]+=c[j];
  }
  const n=unit(sum);
  for(let i=0;i<p.length;i++){
    if(Math.abs(dot(n,sub(p[i],p[0])))>eps)throw Error('截面检查遇到非平面纸片。');
  }
  return n;
}
const point=(l:Link,t:number):V=>[l.a[0]+t*l.axis[0],l.a[1]+t*l.axis[1],l.a[2]+t*l.axis[2]];

// A pair of convex pieces has connected overlap. Two concave faces may
// meet in independent regions, so they must not share one global order.
// Clip only strict ears and retain every boundary subdivision and edge ID.
// Each private diagonal is a zero-angle connection across which orders
// continue. Neither the caller's graph nor its export is changed.
export function convexSections(vertices:V[],source:SectionGraph,eps=1e-7){
  const graph:SectionGraph={
    faces_vertices:source.faces_vertices.slice(),faces_edges:source.faces_edges.slice(),
    edges_vertices:source.edges_vertices.slice(),edges_foldAngle:source.edges_foldAngle.slice(),
  };
  const owners=source.faces_vertices.map((_,i)=>i);
  source.faces_vertices.forEach((face,owner)=>{
    const ring=face.slice(),edges=source.faces_edges[owner].slice();
    const n=normal(face.map(i=>vertices[i]),eps);
    function halfPlane(i:number,j:number){
      const a=vertices[i],inward=unit(cross(n,sub(vertices[j],a)));
      return (k:number)=>dot(inward,sub(vertices[k],a));
    }
    while(ring.length>3){
      const length=ring.length;
      const sides=ring.map((a,i)=>halfPlane(a,ring[(i+1)%length]));
      if(sides.every(distance=>ring.every(k=>distance(k)>=-eps)))break;
      const k=ring.findIndex((b,index)=>{
        const i=(index+length-1)%length,j=(index+1)%length;
        const a=ring[i],c=ring[j];
        if(sides[i](c)<=eps||sides[index](a)<=eps)return false;
        const last=halfPlane(c,a);
        return last(b)>eps&&!ring.some(t=>t!==a&&t!==b&&t!==c&&
          sides[i](t)>=-eps&&sides[index](t)>=-eps&&last(t)>=-eps);
      });
      if(k<0)throw Error('截面检查无法在误差范围内拆分凹面。');
      const i=(k+length-1)%length,j=(k+1)%length;
      const cut=graph.edges_vertices.push([ring[i],ring[j]])-1;
      graph.edges_foldAngle.push(0);
      graph.faces_vertices.push([ring[i],ring[k],ring[j]]);
      graph.faces_edges.push([edges[i],edges[k],cut]);
      owners.push(owner);
      edges[i]=cut;
      ring.splice(k,1);
      edges.splice(k,1);
    }
    if(ring.length!==face.length){
      graph.faces_vertices[owner]=ring;
      graph.faces_edges[owner]=edges;
    }
  });
  return {graph,owners};
}

/** Necessary conditions for a reconstructed CCW crease pattern.
 * For pairs[i]=[a,b], literal +(i+1) puts a on the positive side of b along
 * a's own normal. These constraints alone do not prove static or physical
 * foldability. A separate step must impose transitivity in common interiors. */
export function sectionConstraints(vertices:V[],source:SectionGraph,eps=1e-7){
  const {graph,owners}=convexSections(vertices,source,eps);
  const polygons=graph.faces_vertices.map(f=>f.map(i=>vertices[i]));
  const normals=polygons.map(p=>normal(p,eps));
  const count=polygons.length;
  const pairs:[number,number][]=[],rules:SectionRule[]=[];
  const ids=new Map<number,number>();
  function literal(a:number,b:number,axis:V){
    const i=Math.min(a,b),j=Math.max(a,b),key=i*count+j;
    if(a===b)throw Error('同一截面重复出现同向纸片。');
    let id=ids.get(key);
    if(!id){
      id=pairs.push([i,j]);
      ids.set(key,id);
    }
    return (i===a?1:-1)*(dot(normals[i],axis)>0?1:-1)*id;
  }
  const links:Link[]=graph.edges_vertices.map(([i,j],id)=>{
    const a=vertices[i],b=vertices[j],d=sub(b,a);
    return {id,a,b,axis:unit(d),length:norm(d),rays:[],...bounds([a,b])};
  });
  graph.faces_edges.forEach((row,face)=>row.forEach((edge,k)=>{
    const l=links[edge];
    const sign=graph.faces_vertices[face][k]===graph.edges_vertices[edge][0]?1:-1;
    l.rays.push({face,direction:mul(unit(cross(normals[face],l.axis)),sign)});
  }));
  const seams=links.filter(l=>l.rays.length===2).sort((a,b)=>a.lo[0]-b.lo[0]);
  for(const l of seams){
    const angle=graph.edges_foldAngle[l.id];
    if(Math.abs(angle)!==180)continue;
    const [a,b]=l.rays;
    if(norm(sub(a.direction,b.direction))>eps)throw Error('折回两侧没有贴合。');
    // reconstruct transports the neighbour by -angle. At +180 degrees its
    // interior approaches from the positive normal side of the current face.
    const order=literal(b.face,a.face,normals[a.face]);
    rules.push({kind:'hinge',edges:[l.id],faces:[a.face,b.face],segment:[l.a,l.b],
      clauses:[[Math.sign(angle)*order]]});
  }
  function compare(l:Link,rays:Ray[],edge:number|undefined,lo:number,hi:number){
    if(hi-lo<=eps)return;
    // A pair of material paths enters a disk transverse to the overlap.
    // Alternating endpoints ABAB force the paths to cross inside the disk.
    const tuple=[...l.rays,...rays];
    const u=l.rays[0].direction,v=unit(cross(l.axis,u));
    const groups:{ray:V;axis:V;members:number[];angle:number}[]=[];
    for(let i=0;i<4;i++){
      const ray=tuple[i].direction;
      const same=groups.find(g=>norm(sub(g.ray,ray))<=eps);
      if(same)same.members.push(i);
      else groups.push({ray,axis:cross(l.axis,ray),members:[i],angle:Math.atan2(dot(ray,v),dot(ray,u))});
    }
    groups.sort((a,b)=>a.angle-b.angle);
    const clauses:number[][]=[];
    const clause:number[]=[];
    function enumerate(group:number,mask:number,previous:number,label:number){
      if(group===groups.length){clauses.push([...clause]);return;}
      const g=groups[group];
      for(const j of g.members){
        const side=j<2?0:1;
        if(mask&(1<<j)||side===label)continue;
        // Negate the comparisons defining this alternating permutation.
        if(previous>=0)clause.push(literal(tuple[previous].face,tuple[j].face,g.axis));
        const next=mask|(1<<j);
        if(g.members.every(k=>next&(1<<k)))enumerate(group+1,next,-1,side);
        else enumerate(group,next,j,side);
        if(previous>=0)clause.pop();
      }
    }
    enumerate(0,0,-1,-1);
    if(!clauses.length)return;
    const flat=tuple.every(r=>Math.abs(dot(r.direction,v))<=eps);
    rules.push({kind:flat?'flat':'mixed',edges:edge===undefined?[l.id]:[l.id,edge],
      faces:tuple.map(r=>r.face),segment:[point(l,lo),point(l,hi)],clauses});
  }
  const ordered=polygons.map((p,i)=>({p,i,...bounds(p)})).sort((a,b)=>a.lo[0]-b.lo[0]);
  for(let h=0;h<seams.length;h++){
    const l=seams[h];
    for(let k=h+1;k<seams.length&&seams[k].lo[0]<=l.hi[0]+eps;k++){
      const b=seams[k];
      if(!overlaps(l,b,eps)||Math.abs(dot(l.axis,b.axis))<.99)continue;
      const r=sub(b.a,l.a),s=sub(b.b,l.a);
      if(norm(cross(r,l.axis))>eps||norm(cross(s,l.axis))>eps)continue;
      const t=dot(r,l.axis),u=dot(s,l.axis);
      compare(l,b.rays,b.id,Math.max(0,Math.min(t,u)),Math.min(l.length,Math.max(t,u)));
    }
    for(const panel of ordered){
      if(panel.lo[0]>l.hi[0]+eps)break;
      const {p,i}=panel;
      if(i===l.rays[0].face||i===l.rays[1].face||!overlaps(l,panel,eps))continue;
      const n=normals[i];
      if(Math.abs(dot(n,l.axis))>eps||Math.abs(dot(n,sub(l.a,p[0])))>eps||
        Math.abs(dot(n,sub(l.b,p[0])))>eps)continue;
      // Intersect the finite seam with the strict interior of this convex
      // polygon. A point contact or a coincident boundary has no open slice.
      let lo=0,hi=l.length;
      for(let j=0;j<p.length;j++){
        const dir=sub(p[(j+1)%p.length],p[j]);
        const inward=cross(n,dir);
        const margin=eps*norm(inward);
        const offset=dot(inward,sub(l.a,p[j]))-margin;
        const rate=dot(inward,l.axis);
        if(rate>0)lo=Math.max(lo,-offset/rate);
        else if(rate<0)hi=Math.min(hi,-offset/rate);
        else if(offset<=0){hi=lo;break;}
        if(hi-lo<=eps)break;
      }
      if(hi-lo<=eps)continue;
      const direction=unit(cross(n,l.axis));
      compare(l,[{face:i,direction},{face:i,direction:mul(direction,-1)}],undefined,lo,hi);
    }
  }
  return {pairs,rules,normals,graph,owners};
}
