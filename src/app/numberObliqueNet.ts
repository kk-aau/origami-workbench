import {buildFold} from '../core/geometry';
import {radicalValue,validateRadicalNet,verifyRadicalFaces,type TurnNet,type TurnPoint} from './numberObliqueRadical';
import type {Doc,Point,Segment} from '../core/types';

/** One square, measured in grid units. (x,y) is on the paper, (u,v) on
 * the readable 15 by 5 rectangle. Only actual bends and the perimeter
 * belong here. Mountain/valley assignments are solved after the overlay. */
export interface NumberNet {
  side:number;
  points:[number,number,number,number][];
  edges:[number,number][];
  /** Exact coefficients for the few vertices introduced by a 22.5° turn. */
  turns?:[number,TurnPoint][];
}
export const numberStep=10;

export function checkNet(value:unknown):asserts value{
  if(!value)throw Error('斜折结构未通过纸张、保距、层序或显色检查。');
}


export function turnNumberNet(raw:TurnNet):NumberNet{
  const {side,edges}=raw,turns:NonNullable<NumberNet['turns']>=[];
  const points=raw.points.map((p,i)=>{
    if(p.some(q=>q[1]))turns.push([i,p]);
    return p.map(radicalValue) as NumberNet['points'][number];
  });
  return joinNumberNet({side,points,edges,turns});
}

function exactTurns({side,points,edges,turns}:NumberNet){
  if(turns===undefined)return;
  checkNet(Array.isArray(turns)&&turns.length>0&&turns.length<=points.length);
  const exact=points.map(p=>p.map(t=>[2*t,0]) as TurnPoint);
  const seen=new Set<number>();
  for(const [id,p] of turns){
    checkNet(Number.isInteger(id)&&points[id]&&!seen.has(id));
    seen.add(id);exact[id]=p;
  }
  validateRadicalNet({side,points:exact,edges});
  for(const [id,p] of turns)checkNet(p.some(q=>q[1]!==0)&&p.every((q,j)=>radicalValue(q)===points[id][j]));
  return exact;
}

const distance=([x,y]:Point,[u,v]:Point)=>(x-u)**2+(y-v)**2;
function area2(ring:number[],points:Point[]){
  let sum=0;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [x,y]=points[ring[j]],[u,v]=points[ring[i]];
    sum+=x*v-y*u;
  }
  return sum;
}
function edgeKey(a:Point,b:Point){
  return [a.join(),b.join()].sort().join('|');
}

// Reconstruct the actual CP, including its original face boundaries.
// For integral layouts work in tenths, for angle bisectors verify the
// exact coefficients before admitting any drawing coordinates. Requiring
// the same distances to three non-collinear points proves rigidity of a
// whole face, including concave faces and their intermediate vertices.
export function prepareNumberNet(net:NumberNet,text:string){
  const {side,points,edges}=net,unit=numberStep,size=unit*side;
  checkNet(Number.isInteger(side)&&side>=16&&side<=32&&Array.isArray(points)&&
    points.length<=side*side+(side+1)**2&&Array.isArray(edges)&&edges.length<=6*side*side);
  const exact=exactTurns(net);
  const paper:Point[]=[],positions=new Map<string,number>();
  for(const p of points){
    checkNet(Array.isArray(p)&&p.length===4&&p.every(v=>Number.isFinite(v)&&(exact||Number.isInteger(v*unit))));
    const [x,y,u,v]=p.map(t=>t*unit);
    checkNet(x>=0&&x<=size&&y>=0&&y<=size&&u>=0&&u<=15*unit&&v>=0&&v<=5*unit);
    const a:Point=[x,y];
    checkNet(!positions.has(a.join()));
    positions.set(a.join(),paper.length);paper.push(a);
  }
  const source=new Map<string,number>();
  let count=0,perimeter=0;
  const segments:Segment[]=edges.map((edge,i)=>{
    checkNet(Array.isArray(edge)&&edge.length===2&&edge.every(j=>Number.isInteger(j)&&paper[j]));
    const [a,b]=edge.map(j=>paper[j]),key=edgeKey(a,b);
    checkNet(a!==b&&!source.has(key));
    source.set(key,i);
    const dx=Math.abs(a[0]-b[0]),dy=Math.abs(a[1]-b[1]);
    const border=(!dx&&(a[0]===0||a[0]===size))||(!dy&&(a[1]===0||a[1]===size));
    if(border)perimeter+=dx+dy;
    else if(dx&&dy&&dx!==dy)count++;
    return {id:'number-'+i,a,b,assignment:border?'B':'U',angle:border?0:null};
  });
  checkNet(count&&perimeter===4*size);
  const doc:Doc={schemaVersion:2,name:'数字折纸 '+text,paper:{width:size,height:size},segments,objects:[]};
  const {graph}=buildFold(doc);
  const {vertices_coords:xy,edges_vertices:ev,edges_faces:ef,faces_vertices:faces}=graph;
  checkNet(faces&&ef&&faces.length&&ev.length===edges.length&&xy.length===paper.length&&
    xy.length-ev.length+faces.length===1);
  const ids=xy.map(p=>{const i=positions.get(p.join());checkNet(i!==undefined);return i;});
  const uv=ids.map((i):Point=>[points[i][2]*unit,points[i][3]*unit]);
  const front=exact?verifyRadicalFaces(ids.map(i=>exact[i]),faces,side):new Uint8Array(faces.length);
  let area=0,anchor=-1,largest=0;
  for(const [f,ring] of faces.entries()){
    checkNet(ring.length>=3&&new Set(ring).size===ring.length);
    const a=area2(ring,xy),b=area2(ring,uv);
    checkNet(a>0&&(exact?front[f]===Number(b>0):a===Math.abs(b)));
    area+=a;
    front[f]=Number(b>0);
    const [i,j]=ring,[x,y]=xy[i],[x1,y1]=xy[j];
    const k=ring.find(t=>(xy[t][0]-x)*(y1-y)!==(xy[t][1]-y)*(x1-x));
    checkNet(k!==undefined);
    if(!exact)for(const t of ring)for(const base of [i,j,k]){
      checkNet(distance(xy[t],xy[base])===distance(uv[t],uv[base]));
    }
    if(a>largest&&ring.every(t=>xy[t][0]-uv[t][0]===x-uv[i][0]&&xy[t][1]-uv[t][1]===y-uv[i][1])){
      anchor=f;largest=a;
    }
  }
  checkNet((exact||area===2*size*size)&&anchor>=0);
  doc.flatFold={startingFace:faces[anchor].map(t=>xy[t])};
  const folds:{a:number;b:number;left:number;right:number;segment:Segment}[]=[];
  const used=new Set<number>();
  for(const [e,[a,b]] of ev.entries()){
    const index=source.get(edgeKey(xy[a],xy[b]));
    checkNet(index!==undefined&&!used.has(index));
    used.add(index);
    const segment=segments[index],adjacent=ef[e];
    if(segment.assignment==='B')checkNet(adjacent.length===1);
    else{
      const [left,right]=adjacent;
      checkNet(adjacent.length===2&&front[left]!==front[right]);
      folds.push({a,b,left,right,segment});
    }
  }
  return {doc,xy,uv,faces,front,folds,count,anchor,radical:!!exact};
}
export type PreparedNumberNet=ReturnType<typeof prepareNumberNet>;

/** Join redundant grid subdivisions only where the paper and its image
 * are both straight and no other crease ends. Retain every junction. */
export function joinNumberNet({side,points,edges,turns}:NumberNet):NumberNet{
  const neighbors=points.map(()=>new Set<number>());
  for(const [a,b] of edges){neighbors[a].add(b);neighbors[b].add(a);}
  function straight(a:number,b:number,c:number,k:number){
    const [p,q,r]=[points[a],points[b],points[c]];
    return (p[k]-q[k])*(r[k+1]-q[k+1])===(p[k+1]-q[k+1])*(r[k]-q[k])&&
      (p[k]-q[k])*(r[k]-q[k])+(p[k+1]-q[k+1])*(r[k+1]-q[k+1])<0;
  }
  const keep=new Set(turns?.map(([i])=>i));
  for(const [b,ends] of neighbors.entries()){
    if(ends.size!==2)continue;
    const [a,c]=ends;
    if(keep.has(a)||keep.has(b)||keep.has(c)||!straight(a,b,c,0)||!straight(a,b,c,2))continue;
    neighbors[a].delete(b);neighbors[a].add(c);
    neighbors[c].delete(b);neighbors[c].add(a);
    ends.clear();
  }
  const out:NumberNet={side,points:[],edges:[]};
  const ids=neighbors.map((ends,i)=>ends.size?out.points.push(points[i])-1:-1);
  for(const [i,ends] of neighbors.entries())for(const j of ends)if(j>i)out.edges.push([ids[i],ids[j]]);
  if(turns)out.turns=turns.map(([id,p])=>[ids[id],p]);
  return out;
}
