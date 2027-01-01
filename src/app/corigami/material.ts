import {edgeKey,type CoContour,type CoMesh,type CoRegion,type CoTree,type CoVec3} from './protocol';

type Rect=CoRegion['rects'][number];
/** Rectangular layout ownership and whole-face picking have different
 * boundaries. Count only the clipped union of the packing rectangles. */
export function layoutArea(rectangles:Rect[],grid:number){
  const cells=rectangles.map(([x,y,w,h])=>[Math.max(0,x),Math.min(grid,x+w),Math.max(0,y),Math.min(grid,y+h)])
    .filter(([a,b,c,d])=>a<b&&c<d);
  const stops=[...new Set(cells.flatMap(([a,b])=>[a,b]))].sort((a,b)=>a-b);
  cells.sort((a,b)=>a[2]-b[2]);
  let area=0;
  for(let i=1;i<stops.length;i++){
    let end=0,height=0;
    for(const [a,b,y,bottom] of cells){
      if(a>=stops[i]||b<=stops[i-1]||bottom<=end)continue;
      height+=bottom-Math.max(y,end);end=bottom;
    }
    area+=height*(stops[i]-stops[i-1]);
  }
  return area;
}

const vector=(a:CoVec3,b:CoVec3):CoVec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(a:CoVec3,k:number):CoVec3=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a:CoVec3,b:CoVec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const pair=(a:number,b:number)=>a<b?a+':'+b:b+':'+a;
const tolerance=1e-8;
export interface Profile {
  levels:Map<number,number[]>;
  ranges:({min:number;max:number}|undefined)[];
}

/** Signed contour elevation in an unshaped, planar BP base is a material
 * coordinate. The camera's Z axis and the spatial skeleton are not a datum.
 * Older snapshots and ambiguous geometry yield no measurement. */
export function materialProfile(mesh:CoMesh,marks?:CoContour[]):Profile|undefined{
  if(!marks?.length)return;
  const {xyz,grid,regions,faces,faceRegions}=mesh;
  const ids=new Map(mesh.edges.map(([a,b],i)=>[pair(a,b),i]));
  const levels=new Map<number,number[]>(),seen=new Set<number>();
  let zero:CoContour|undefined,high:CoContour|undefined,longest=0;
  for(const mark of marks){
    const [a,b,h]=mark;
    const id=ids.get(pair(a,b));
    if(id==null||seen.has(id)||!Number.isFinite(h)||!['M','V'].includes(mesh.assignments[id]))return;
    seen.add(id);
    const group=levels.get(h)??[];
    group.push(id);levels.set(h,group);
    if(h===0){
      const length=Math.hypot(...vector(xyz[a],xyz[b]));
      if(length>longest){zero=mark;longest=length;}
    }else if(!high||Math.abs(h)>Math.abs(high[2]))high=mark;
  }
  if(!zero||!high||longest*grid<tolerance)return;
  const origin=xyz[zero[0]],axis=scale(vector(xyz[zero[1]],origin),1/longest);
  const across=(p:CoVec3)=>{
    const r=vector(p,origin);
    return scale(vector(r,scale(axis,dot(r,axis))),grid);
  };
  const up=across(xyz[high[0]]),length=Math.hypot(...up);
  if(length<tolerance)return;
  const lateral=scale(up,Math.sign(high[2])/length);
  const heights:number[]=[];
  for(const point of xyz){
    const q=across(point),h=dot(q,lateral);
    if(!Number.isFinite(h)||Math.hypot(...vector(q,scale(lateral,h)))>tolerance)return;
    heights.push(h);
  }
  for(const [a,b,h] of marks){
    if(Math.abs(heights[a]-h)>tolerance||Math.abs(heights[b]-h)>tolerance)return;
  }
  const ranges:Profile['ranges']=Array(regions.length);
  faces.forEach((face,i)=>{
    const id=faceRegions[i];
    if(id==null)return;
    const range=ranges[id]??={min:Infinity,max:-Infinity};
    for(const v of face){range.min=Math.min(range.min,heights[v]);range.max=Math.max(range.max,heights[v]);}
  });
  return {levels,ranges};
}

/** Longest nominal path in a weighted tree, independent of the pose drawing.
 * A leaf is a degree-one vertex, even when chosen as the project's root. */
export function pathBudget(tree:CoTree){
  const links=new Map(tree.nodes.map(n=>[n.id,[] as {to:number;id:string;length:number}[]]));
  if(!tree.edges.length||tree.edges.length!==tree.nodes.length-1)return;
  for(const edge of tree.edges){
    const {n1:a,n2:b,length}=edge,id=edgeKey(edge);
    if(!links.has(a)||!links.has(b)||length<=0)return;
    links.get(a)!.push({to:b,id,length});links.get(b)!.push({to:a,id,length});
  }
  function farthest(start:number){
    const visited=new Map([[start,{distance:0,from:start,via:''}]]);
    let last=start;
    for(const [from,{distance}] of visited){
      for(const {to,id,length} of links.get(from)!){
        if(visited.has(to))continue;
        const d=distance+length;
        if(d>visited.get(last)!.distance)last=to;
        visited.set(to,{distance:d,from,via:id});
      }
    }
    return {visited,last};
  }
  const {last:first,visited}=farthest(tree.nodes[0].id);
  if(visited.size!==links.size)return;
  const {last,visited:route}=farthest(first);
  const path:string[]=[];
  for(let id=last;id!==first;id=route.get(id)!.from)path.push(route.get(id)!.via);
  return {first,last,path:path.reverse(),length:route.get(last)!.distance,
    tips:[...links.values()].filter(v=>v.length===1).length};
}
