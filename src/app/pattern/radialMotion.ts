import {tessConstructionKey,type TessParams,type TessGraph,type XY} from '../tessellationParameters';
import type {TessResult} from '../tessellation';
import {fieldResultCurrent} from './fieldWire';

const pi=Math.PI;
const rot=(a:number,r=1):XY=>[r*Math.cos(a),r*Math.sin(a)];
const mul=([x,y]:XY,[u,v]:XY):XY=>[x*u-y*v,x*v+y*u];
const add=([x,y]:XY,[u,v]:XY):XY=>[x+u,y+v];
const sub=([x,y]:XY,[u,v]:XY):XY=>[x-u,y-v];
const length=([x,y]:XY)=>Math.hypot(x,y);
const cross=([x,y]:XY,[u,v]:XY)=>x*v-y*u;
const reflect=([x,y]:XY,sign:number):XY=>[x,sign*y];

// Same bisector residual and near-zero branch as tessellation_field_radial._offset.
function offset(t:number,angle:number,scale:number){
  const normal=(pi/2-t)/2,r=Math.tan(normal),mid=(1+r*r)/2;
  const next=rot(t,r*mid),tip:XY=[r*r,0];
  const inner=add([mid,0],rot(-angle,scale*(r*r-mid)));
  const wing=add(next,mul(rot(angle,scale),sub(tip,next)));
  const residual=(d:number)=>mul(sub(mul(wing,rot(d)),mul(inner,rot(-d))),rot(normal))[1];
  const turn=Math.atan2(-residual(0),residual(pi/2));
  return (turn+1.5*pi)%pi-pi/2;
}

function intersection(p:XY,r:XY,q:XY,s:XY){
  const det=cross(r,s);
  if(Math.abs(det)<1e-10)throw Error('中心收口射线平行');
  const k=cross(sub(q,p),s)/det;
  return add(p,[k*r[0],k*r[1]]);
}

// Solve just one canonical sector. Scale changes both entrance and radius.
function hub(p:XY,u:XY,t:number,scale:number){
  const alpha=pi/2-t,mid=pi-alpha/2;
  const entrance=Math.min(5*t/3+pi*scale,mid-t/16);
  const radius=length(u)*Math.sin(t)*(7/8+scale/4);
  const back=rot(-2*t),next=mul(p,rot(2*t));
  const close=(d:number)=>{
    const a=intersection(u,rot(entrance),next,rot(d+pi-alpha));
    const b=intersection(u,rot(entrance+alpha),p,rot(d));
    const direction=rot(Math.atan2(a[1]-b[1],a[0]-b[0])+d-entrance-alpha);
    const z=mul(intersection(b,direction,mul(a,back),mul(direction,back)),back);
    return [a,b,z];
  };
  let lo=mid-t/10,hi=mid+t/10;
  if(!(length(close(lo)[2])<=radius&&radius<=length(close(hi)[2])))return;
  for(let i=0;i<54;i++){
    const d=(lo+hi)/2;
    if(length(close(d)[2])<radius)lo=d;
    else hi=d;
  }
  const profile=close((lo+hi)/2);
  if(Math.abs(length(profile[2])-radius)<=1e-9*radius)return profile;
}

type Custom=Extract<TessParams,{family:'custom'}>;
type Corner={center:XY;delta:XY;positive:boolean};
function compile(base:TessResult,p:Custom){
  const source=p.spiralSource,hand=p.design?.handed;
  if(!source||!hand||source.shift||source.subdivide||source.editedVertices||
     Math.abs(source.turn-180/source.arms)>1e-9||base.source.algorithm!=='mother-mesh/radial'||
     !fieldResultCurrent(base,tessConstructionKey(p)))return;
  const {arms:m,layers}=source,t=pi/m,orient=layers%2?hand:-hand;
  const graph=base.fold as TessGraph;
  if(graph.vertices_coords.length!==(4*layers-2)*m)return;
  const xy=p.vertices.map(v=>mul(v,rot(t)));
  const corners:Corner[]=[],tips=new Map<number,number>(),outer=new Map<number,number>();
  const lead=new Map<number,number>();
  // spiralMesh stores each complete row in arm order. Keep the engine's
  // clipped outer row and the last exposed tips in that exact vertex order.
  for(let j=0;j<layers;j++)for(let i=0;i<m;i++){
    const [a,b,c,d]=p.faces[j*m+i],positive=(j%2?-hand:hand)>0;
    const center=mul(add(xy[a],xy[c]),[.5,0]);
    const corner=(v:number)=>corners.push({center,delta:sub(xy[v],center),positive})-1;
    if(j)outer.set(a,corner(a));
    if(j===layers-1)continue;
    tips.set(corner(c),c);
    corner(positive?b:d);
    if(j)corner(positive?d:b);
    if(j===layers-2)lead.set(c,orient>0?b:d);
  }
  // Recover hub phase from the old tip-to-b seams. A phase sort alone
  // can choose a different first sector at atan2's branch cut.
  const start=corners.length,axes:XY[]=[];
  let tip=-1,wing=-1;
  for(const [i,j] of graph.edges_vertices){
    const a=Math.min(i,j),b=Math.max(i,j),v=tips.get(a);
    if(v===undefined||b<start||(b-start)%3!==1)continue;
    const k=(b-start-1)/3,r=length(xy[v]);
    axes[k]=[xy[v][0]/r,xy[v][1]/r];
    if(!k){tip=a;wing=outer.get(lead.get(v)!)??-1;}
  }
  if(tip<0||wing<0||axes.length!==m||Array.from(axes).some(axis=>!axis))return;
  const frame=reflect(axes[0],-1);
  return (degrees:number,scale:number)=>{
    const angle=degrees*pi/180,d=offset(t,angle,scale);
    const spin=rot(d),twist=rot(d+angle,scale);
    const coords:XY[]=new Array(graph.vertices_coords.length);
    for(let i=0;i<start;i++){
      const {center:[x,y],delta:[u,v],positive}=corners[i];
      const s=positive?spin[1]:-spin[1],w=positive?twist[1]:-twist[1];
      coords[i]=[spin[0]*x-s*y+twist[0]*u-w*v,s*x+spin[0]*y+w*u+twist[0]*v];
    }
    const local=(i:number)=>reflect(mul(coords[i],frame),orient);
    const profile=hub(local(tip),local(wing),t,scale);
    if(!profile)return;
    let i=start;
    for(const axis of axes)for(const q of profile)coords[i++]=mul(axis,reflect(q,orient));
    return coords;
  };
}

const cache=new WeakMap<TessResult,{mesh:Custom;signature:string;run:NonNullable<ReturnType<typeof compile>>}>();
function signature({angle,scale,vertices,faces,...rest}:Custom){return JSON.stringify(rest);}
function sameRows(a:number[][],b:number[][]){
  if(a.length!==b.length)return false;
  for(let i=0;i<a.length;i++){
    const u=a[i],v=b[i];
    if(u.length!==v.length)return false;
    for(let j=0;j<u.length;j++)if(u[j]!==v[j])return false;
  }
  return true;
}

/** Display geometry only. The prepared result and its topology remain immutable. */
export function radialMotion(base:TessResult,previous:TessParams,next:TessParams):XY[]|undefined{
  if(previous.family!=='custom'||previous.customOutput!=='field'||previous.design?.kind!=='radial'||
     next.family!=='custom'||!(next.angle>=60&&next.angle<=78&&next.scale>=.4&&next.scale<=.65))return;
  try{
    let entry=cache.get(base);
    const key=signature(previous);
    if(key!==signature(next))return;
    if(!entry){
      const run=compile(base,previous);
      if(!run)return;
      const old=run(previous.angle,previous.scale);
      const points=(base.fold as TessGraph).vertices_coords;
      if(!old||!old.every((q,i)=>length(sub(q,points[i]))<1e-9))return;
      entry={mesh:structuredClone(previous),signature:key,run};
      cache.set(base,entry);
    }
    const {mesh}=entry;
    if(key!==entry.signature||mesh.angle!==previous.angle||mesh.scale!==previous.scale||
       !sameRows(mesh.vertices,previous.vertices)||!sameRows(mesh.faces,previous.faces)||
       next.vertices!==previous.vertices&&!sameRows(mesh.vertices,next.vertices)||
       next.faces!==previous.faces&&!sameRows(mesh.faces,next.faces))return;
    return entry.run(next.angle,next.scale);
  }catch{return;}
}

