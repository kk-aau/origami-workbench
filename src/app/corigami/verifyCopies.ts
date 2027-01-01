import {cross,distance,sub} from '../../core/geometry';
import type {Doc,Point,Segment} from '../../core/types';

// Work only on independent CP documents. Never change the mesh, its face
// indices, its angles or any tolerance used by the workbench solver.
const key=(p:Point)=>p.join(',');
const directions:Point[]=[[1,0],[0,1],[1,1],[1,-1]];
const dot=([x,y]:Point,[u,v]:Point)=>x*u+y*v;
type Support={normal:Point;k:number;error:number};

function support(a:Point,b:Point):Support|undefined {
  const candidates=directions.map(normal=>{
    const u=dot(normal,a),v=dot(normal,b),k=Math.round((u+v)/2);
    return {normal,k,error:Math.max(Math.abs(u-k),Math.abs(v-k))/Math.hypot(...normal)};
  }).sort((p,q)=>p.error-q.error);
  // Historical COrigami reconstruction criterion, in grid units. This is
  // only a bound for proposing an alternative, never a fold acceptance test.
  const [first,second]=candidates;
  if(first.error<.03&&first.error<second.error-1e-12)return first;
}

function project(p:Point,lines:Support[]):Point|undefined {
  const a=lines[0],b=lines.find(line=>cross(a.normal,line.normal)!==0);
  const [x,y]=a.normal;
  let q:Point;
  if(b){
    const det=cross(a.normal,b.normal),[u,v]=b.normal;
    q=[(a.k*v-y*b.k)/det,(x*b.k-a.k*u)/det];
  }else{
    const d=(a.k-dot(a.normal,p))/dot(a.normal,a.normal);
    q=[p[0]+d*x,p[1]+d*y];
  }
  if(lines.every(line=>Math.abs(dot(line.normal,q)-line.k)<1e-9))return q;
}

/** Reconstruct one consistent grid point per original active vertex. A
 * junction cannot split, two vertices cannot coalesce, and no edge can
 * reverse. A second check on the solver graph rejects new intersections. */
export function gridCopy(doc:Doc,grid:number){
  if(!Number.isSafeInteger(grid)||grid<=0)return;
  const mm=doc.paper.width/grid,units=([x,y]:Point):Point=>[x/mm,y/mm];
  const active=doc.segments.filter(s=>s.assignment!=='F');
  const vertices=new Map<string,{p:Point;lines:Support[]}>();
  for(const {a,b} of active){
    const line=support(units(a),units(b));
    if(!line)return;
    for(const p of [a,b]){
      const id=key(p),vertex=vertices.get(id)??{p,lines:[]};
      vertex.lines.push(line);
      vertices.set(id,vertex);
    }
  }
  const restored=new Map<string,Point>(),occupied=new Set<string>();
  let maxMove=0;
  for(const [id,{p,lines}] of vertices){
    const q=project(units(p),lines);
    if(!q||q.some(x=>x<0||x>grid)||occupied.has(key(q)))return;
    occupied.add(key(q));
    const dest:Point=[q[0]*mm,q[1]*mm];
    restored.set(id,dest);
    maxMove=Math.max(maxMove,distance(p,dest));
  }
  if(maxMove<=doc.paper.width*Number.EPSILON*64)return;
  const segments=active.map(s=>({...s,a:restored.get(key(s.a))!,b:restored.get(key(s.b))!}));
  if(segments.some(({a,b},i)=>dot(sub(b,a),sub(active[i].b,active[i].a))<=0))return;
  return {doc:{...doc,name:doc.name+' · 格线复原副本',segments},maxMove,omittedFlat:doc.segments.length-active.length};
}

/** Collapse only degree-two straight continuations. Validate every chain
 * against its endpoints, including accumulated length and all interior points. */
export function mergedCopy(doc:Doc):Doc|undefined {
  const adjacency=new Map<string,Segment[]>();
  for(const s of doc.segments)for(const p of [s.a,s.b]){
    const id=key(p),edges=adjacency.get(id)??[];
    edges.push(s);
    adjacency.set(id,edges);
  }
  const tol=64*Number.EPSILON*doc.paper.width;
  const other=(s:Segment,p:Point)=>key(s.a)===key(p)?s.b:s.a;
  function next(s:Segment,p:Point){
    const edges=adjacency.get(key(p))!;
    if(edges.length!==2)return;
    const t=edges[0]===s?edges[1]:edges[0];
    if(t.assignment!==s.assignment||t.angle!==s.angle)return;
    const u=sub(other(s,p),p),v=sub(other(t,p),p);
    if(dot(u,v)<0&&Math.abs(cross(u,v))<=tol*Math.min(Math.hypot(...u),Math.hypot(...v)))return t;
  }
  const seen=new Set<Segment>(),segments:Segment[]=[];
  for(const s of doc.segments){
    if(seen.has(s))continue;
    const a=!next(s,s.a)?s.a:!next(s,s.b)?s.b:null;
    if(!a)continue;
    let length=0,p=a;
    const points:Point[]=[];
    let edge:Segment|undefined=s;
    while(edge){
      if(seen.has(edge))return;
      seen.add(edge);
      length+=distance(edge.a,edge.b);
      p=other(edge,p);
      points.push(p);
      edge=next(edge,p);
    }
    const span=distance(a,p);
    if(Math.abs(span-length)>tol*points.length||points.some(q=>Math.abs(cross(sub(p,a),sub(q,a)))>tol*span))return;
    segments.push(points.length===1?s:{...s,a,b:p});
  }
  if(seen.size===doc.segments.length&&segments.length<seen.size)
    return {...doc,name:doc.name+' · 合并共线副本',segments};
}
