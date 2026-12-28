/** Half-grid units. The coordinate represented by [c,d] is (c + d√2)/2. */
export type TurnCoord=[number,number];
export type TurnPoint=[TurnCoord,TurnCoord,TurnCoord,TurnCoord];
export interface TurnNet {side:number;points:TurnPoint[];edges:[number,number][]}

export const radicalScale=2**40;
const root=Math.round(Math.SQRT2*radicalScale);
export const radicalValue=([c,d]:TurnCoord)=>(c+d*root/radicalScale)/2;

function check(condition:unknown):asserts condition{
  if(!condition)throw Error('22.5° 转折未通过坐标、保距或交点顺序检查。');
}

// Evaluate in Z[√2] and in the dyadic drawing independently. In particular,
// reducing √2² to 2 *before* evaluating the proxy would hide collinearity
// changes. Each expression compares terms of the same homogeneous degree.
type Scalar=[bigint,bigint,bigint];
type Vector=[Scalar,Scalar];
type Line=[Vector,Vector];
type Ratio=[Scalar,Scalar];
const zero:Scalar=[0n,0n,0n];
const scalar=([c,d]:TurnCoord):Scalar=>[BigInt(c),BigInt(d),BigInt(c)*BigInt(radicalScale)+BigInt(d)*BigInt(root)];
const plus=(a:Scalar,b:Scalar):Scalar=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const minus=(a:Scalar,b:Scalar):Scalar=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const times=(a:Scalar,b:Scalar):Scalar=>[a[0]*b[0]+2n*a[1]*b[1],a[0]*b[1]+a[1]*b[0],a[2]*b[2]];
const equal=(a:Scalar,b:Scalar)=>a[0]===b[0]&&a[1]===b[1];
const vector=(p:TurnPoint,k:number):Vector=>[scalar(p[k]),scalar(p[k+1])];
const diff=(p:Vector,q:Vector):Vector=>[minus(p[0],q[0]),minus(p[1],q[1])];
const dot=(p:Vector,q:Vector)=>plus(times(p[0],q[0]),times(p[1],q[1]));
const cross=(p:Vector,q:Vector)=>minus(times(p[0],q[1]),times(p[1],q[0]));
const squared=(d:Vector)=>dot(d,d);
const signum=(x:bigint)=>x>0n?1:x<0n?-1:0;
function sign([a,b,proxy]:Scalar){
  const u=signum(a),v=signum(b);
  const exact=!u?v:!v||u===v?u:u*signum(a*a-2n*b*b);
  check(exact===signum(proxy));
  return exact;
}
function inside(p:Scalar,q:Scalar){
  const s=sign(q);
  return sign(p)*s>=0&&sign(minus(q,p))*s>=0;
}
function compare([a,b]:Ratio,[c,d]:Ratio){
  return sign(minus(times(a,d),times(c,b)))*sign(b)*sign(d);
}

// Certify the complete ordering of endpoints on each axis before using
// the resulting integer ranks to skip strictly disjoint bounding boxes.
function axisBounds(lines:Line[],axis:number){
  const values=lines.flatMap(([a,b])=>[a[axis],b[axis]]);
  values.sort((a,b)=>signum(a[2]-b[2]));
  const ranks=new Map<bigint,number>();
  for(const [i,v] of values.entries()){
    if(i)sign(minus(v,values[i-1]));
    ranks.set(v[2],i);
  }
  return lines.map(([a,b])=>{
    const first=ranks.get(a[axis][2])!,last=ranks.get(b[axis][2])!;
    return [Math.min(first,last),Math.max(first,last)];
  });
}

// Verify all intersections on moving segments and their neighbours,
// including coincident endpoints, overlapping intervals and multiple
// intersections at the same parameter. A stationary segment may meet
// both moving and stationary lines, so its full subdivision matters too.
function certify(lines:Line[]){
  const x=axisBounds(lines,0),y=axisBounds(lines,1);
  const moving=lines.map(line=>line.some(([x,y])=>x[1]!==0n||y[1]!==0n));
  const pending=new Set<number>();
  moving.forEach((changed,i)=>{if(changed)pending.add(i);});
  for(const i of pending){
    const [a,b]=lines[i],d=diff(b,a),length=squared(d);
    check(sign(length)>0);
    const marks:Ratio[]=[];
    for(const [j,[p,q]] of lines.entries()){
      if(x[i][1]<x[j][0]||x[j][1]<x[i][0]||y[i][1]<y[j][0]||y[j][1]<y[i][0])continue;
      const r=diff(q,p),v=diff(p,a),den=cross(d,r);
      if(!sign(den)){
        if(sign(cross(v,d)))continue;
        const t=dot(v,d),u=dot(diff(q,a),d);
        const first=inside(t,length),last=inside(u,length);
        if(first)marks.push([t,length]);
        if(last)marks.push([u,length]);
        if(first||last||sign(t)!==sign(u))pending.add(j);
      }else{
        const t=cross(v,r),u=cross(v,d);
        if(inside(t,den)&&inside(u,den)){
          marks.push([t,den]);
          if(moving[i])pending.add(j);
        }
      }
    }
    marks.sort(compare);
    for(let j=1;j<marks.length;j++)compare(marks[j-1],marks[j]);
  }
}
function drawing(net:TurnNet,points:Vector[],mask:boolean){
  const unique=new Map<string,Line>();
  const key=([x,y]:Vector)=>[x[0],x[1],y[0],y[1]].join();
  function line(a:Vector,b:Vector){unique.set([key(a),key(b)].sort().join('|'),[a,b]);}
  for(const [a,b] of net.edges)line(points[a],points[b]);
  if(mask){
    const point=(x:number,y:number):Vector=>[scalar([2*x,0]),scalar([2*y,0])];
    for(let y=0;y<5;y++)for(let x=0;x<15;x++){
      const corners=[point(x,y),point(x+1,y),point(x+1,y+1),point(x,y+1)],centre=point(x+.5,y+.5);
      for(let i=0;i<4;i++){
        line(corners[i],corners[(i+1)%4]);
        line(corners[i],centre);
      }
    }
  }
  certify([...unique.values()]);
}

export function validateRadicalNet(raw:TurnNet):void{
  const {side,points,edges}=raw;
  check(Number.isInteger(side)&&side>=16&&side<=32&&Array.isArray(points)&&points.length>=4&&
    points.length<=side**2+(side+1)**2&&Array.isArray(edges)&&edges.length>=4&&edges.length<=6*side**2);
  const source:Vector[]=[],target:Vector[]=[],positions=new Set<string>(),seen=new Set<number>();
  const bounds=[side,side,15,5],used=new Set<number>();
  for(const p of points){
    check(Array.isArray(p)&&p.length===4);
    for(let j=0;j<4;j++){
      const q=p[j];
      // Require exact binary64 conversion of the dyadic numerator.
      check(Array.isArray(q)&&q.length===2&&Number.isSafeInteger(q[0])&&Number.isSafeInteger(q[1])&&
        Math.abs(q[0])*radicalScale+Math.abs(q[1])*root<=Number.MAX_SAFE_INTEGER);
      const x=scalar(q);
      check(sign(x)>=0&&sign(minus(scalar([2*bounds[j],0]),x))>=0);
    }
    const key=p.slice(0,2).join();
    check(!positions.has(key));positions.add(key);
    source.push(vector(p,0));target.push(vector(p,2));
  }
  for(const e of edges){
    check(Array.isArray(e)&&e.length===2);
    const [a,b]=e;
    check(Number.isInteger(a)&&Number.isInteger(b)&&source[a]&&source[b]&&a!==b);
    const key=Math.min(a,b)*points.length+Math.max(a,b);
    check(!seen.has(key));seen.add(key);used.add(a);used.add(b);
    check(equal(squared(diff(source[a],source[b])),squared(diff(target[a],target[b]))));
  }
  check(used.size===points.length);
  drawing(raw,source,false);
  drawing(raw,target,true);
}

/** The host supplies the planar face cycles in graph vertex order. Three
 * noncollinear anchors determine every point of a rigid face, even if the
 * polygon is concave or includes extra collinear boundary vertices. */
export function verifyRadicalFaces(points:TurnPoint[],faces:number[][],side:number):Uint8Array{
  check(Number.isInteger(side)&&side>0&&faces.length>0);
  const source=points.map(p=>vector(p,0)),target=points.map(p=>vector(p,2));
  const front=new Uint8Array(faces.length);
  const unmatched=new Set<number>(),n=points.length;
  let total=zero;
  for(const [f,ring] of faces.entries()){
    check(ring.length>=3&&new Set(ring).size===ring.length&&ring.every(i=>Number.isInteger(i)&&source[i]));
    function area(v:Vector[]){
      let sum=zero;
      for(let i=0,j=ring.length-1;i<ring.length;j=i++)sum=plus(sum,cross(v[ring[j]],v[ring[i]]));
      return sum;
    }
    const a=area(source),b=area(target);
    front[f]=Number(sign(b)>0);
    check(sign(a)>0&&equal(a,front[f]?b:minus(zero,b)));
    total=plus(total,a);
    // Every interior side must appear twice in opposite directions.
    // Area alone could accept a duplicated face replacing an omitted one.
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const a=ring[j],b=ring[i];
      check(!unmatched.has(a*n+b));
      if(!unmatched.delete(b*n+a))unmatched.add(a*n+b);
    }
    const [i,j]=ring,d=diff(source[j],source[i]);
    const k=ring.find(t=>sign(cross(d,diff(source[t],source[i])))!==0);
    check(k!==undefined);
    for(const t of ring)for(const u of [i,j,k]){
      check(equal(squared(diff(source[t],source[u])),squared(diff(target[t],target[u]))));
    }
  }
  for(const edge of unmatched){
    const a=source[Math.floor(edge/n)],b=source[edge%n];
    check([0,1].some(k=>equal(a[k],b[k])&&(equal(a[k],zero)||equal(a[k],scalar([2*side,0])))));
  }
  // The shoelace sum is twice area in squared half-grid units.
  check(total[0]===8n*BigInt(side)**2n&&total[1]===0n);
  return front;
}
