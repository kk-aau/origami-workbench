import {edgeKey, type CoEdge, type CoNode, type CoTree} from './protocol';

type Position = Pick<CoNode, 'x'|'y'|'z'>;
export type Branch = {edge:CoEdge; from:CoNode; to:CoNode};
export type DrawingOptions = {length:number;byDistance:boolean};
export type Plane = 'XY'|'XZ'|'ZY'|{angle:number;dx:number;dy:number};
type Point2 = {x:number;y:number};

/** Oblique cabinet-style view. Only the displayed direction of Z rotates,
 * so X/Y are always directly editable at fixed depth. Angle 0 matches Sketch. */
export function oblique(angle:number){
  const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
  return {angle,dx:.65*c-.36*s,dy:.65*s+.36*c};
}
export function project(n:Position,plane:Plane):Point2{
  if(typeof plane!=='string')return {x:n.x+plane.dx*n.z,y:n.y+plane.dy*n.z};
  return {x:plane==='ZY'?n.z:n.x,y:plane==='XZ'?n.z:n.y};
}
export function place(p:Point2,plane:Plane,n?:Position):Position{
  if(plane==='XZ')return {x:p.x,y:n?.y??0,z:p.y};
  if(plane==='ZY')return {x:n?.x??0,y:p.y,z:p.x};
  const z=n?.z??0;
  return plane==='XY'?{x:p.x,y:p.y,z}:{x:p.x-plane.dx*z,y:p.y-plane.dy*z,z};
}
export function shiftPoint(n:Position,plane:Plane,dx:number,dy:number):Position{
  if(plane==='XZ')return {x:n.x+dx,y:n.y,z:n.z+dy};
  if(plane==='ZY')return {x:n.x,y:n.y+dy,z:n.z+dx};
  return {x:n.x+dx,y:n.y+dy,z:n.z};
}

/** Prefer the preview angle where possible. Compare apparent node distances
 * in a compact 310 × 180 canvas. Stop once the 22 px pick targets clear.
 * The search only controls a view, never writes into the document. */
export function initialPlane(tree:CoTree):Plane{
  const [first]=tree.nodes;
  let span=0,depth=0;
  for(const n of tree.nodes){
    span=Math.max(span,Math.abs(n.x-first.x),Math.abs(n.y-first.y));
    depth=Math.max(depth,Math.abs(n.z-first.z));
  }
  // sin/cos at right angles in imported planar sketches can leave residue.
  if(depth<=8*Number.EPSILON*span)return 'XY';
  let best=oblique(0),clearance=-1;
  for(const angle of [0,-30,30,-60,60,-90,90,-120,120,-150,150,180]){
    const view=oblique(angle);
    const points=tree.nodes.map(n=>project(n,view));
    let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity;
    for(const {x,y} of points){
      top=Math.min(top,y);bottom=Math.max(bottom,y);
      left=Math.min(left,x);right=Math.max(right,x);
    }
    const width=right-left,height=bottom-top;
    const scale=Math.min(226/width,104/height);
    if(!Number.isFinite(scale))continue;
    const axis=width>=height?'x':'y';
    points.sort((a,b)=>a[axis]-b[axis]);
    let nearest=22;
    for(let i=0;i<points.length&&nearest>Math.max(0,clearance);i++){
      for(let j=i+1;j<points.length;j++){
        if((points[j][axis]-points[i][axis])*scale>=nearest)break;
        nearest=Math.min(nearest,Math.hypot(points[j].x-points[i].x,points[j].y-points[i].y)*scale);
      }
    }
    if(nearest>clearance){best=view;clearance=nearest;}
    if(clearance===22)break;
  }
  return best;
}

/** Measure model coordinates, so fitting or zooming a view never changes
 * the grid length. New points inherit the hidden coordinate of the parent. */
export function gridDistance(a:Position,b:Position){
  return Math.max(1,Math.round(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)));
}

export function drawnLength(options:DrawingOptions,parent:CoNode|undefined,end:Position){
  return options.byDistance&&parent?gridDistance(parent,end):options.length;
}

/** Only a moved end with a single incident stick can change its metric.
 * Returning to the original coordinates leaves any explicit length alone. */
export function leafMeasurement(tree:CoTree,id:number,end:Position){
  const start=node(tree,id);
  if(start.x===end.x&&start.y===end.y&&start.z===end.z)return;
  const incident=tree.edges.filter(e=>e.n1===id||e.n2===id);
  if(incident.length!==1)return;
  const [edge]=incident;
  const parent=node(tree,edge.n1===id?edge.n2:edge.n1);
  return {edge,length:gridDistance(parent,end)};
}

/** Input order is independent of the current root. Keep the stored edge and
 * its stable key intact when changing the direction in which we read it. */
export function rootedBranches(tree:CoTree){
  const nodes=new Map(tree.nodes.map(n=>[n.id,n]));
  const adjacent=new Map(tree.nodes.map(n=>[n.id,[] as CoEdge[]]));
  const result=new Map<string,Branch>();
  if(tree.root===null)return result;
  for(const edge of tree.edges){
    adjacent.get(edge.n1)!.push(edge);
    adjacent.get(edge.n2)!.push(edge);
  }
  const queue=[tree.root], seen=new Set(queue);
  for(let i=0;i<queue.length;i++){
    const parent=queue[i];
    for(const edge of adjacent.get(parent)!){
      const id=edge.n1===parent?edge.n2:edge.n1;
      if(seen.has(id))continue;
      result.set(edgeKey(edge),{edge,from:nodes.get(parent)!,to:nodes.get(id)!});
      seen.add(id);
      queue.push(id);
    }
  }
  return result;
}

function node(tree:CoTree,id:number){
  const n=tree.nodes.find(n=>n.id===id);
  if(!n)throw Error(`节点 #${id} 不存在，请重新选择。`);
  return n;
}

function checkPoint(p:Position){
  if(![p.x,p.y,p.z].every(Number.isFinite))throw Error('X、Y、Z 必须是有限数值。');
}

function checkDirection(a:CoNode,b:CoNode){
  if(a.x===b.x&&a.y===b.y&&a.z===b.z)throw Error(`节点 #${a.id} 和 #${b.id} 完全重合，无法确定骨枝方向。`);
}

function checkGrid(value:number,field:'length'|'width'){
  if(Number.isSafeInteger(value)&&value>0)return;
  if(field==='width'&&value>0&&value<=1)return;
  throw Error(field==='width'?'枝宽须为正整数格，或小于 1 格的正数。':'骨长须为正整数格。');
}

function newId(tree:CoTree){
  const id=tree.nextId;
  if(!Number.isSafeInteger(id)||id<0||id>0xffffffff||tree.nodes.some(n=>n.id>=id))throw Error('无法分配新的节点编号。');
  return id;
}

export function addNode(tree:CoTree,parent:number|null,p:Position,length=3,width=1):CoTree{
  const id=newId(tree);
  checkPoint(p);
  const next={id,name:'',x:p.x,y:p.y,z:p.z};
  if(parent===null){
    if(tree.nodes.length)throw Error('先选中一个节点，再点空白处接枝。');
    return {nodes:[next],edges:[],root:id,nextId:id+1};
  }
  checkDirection(node(tree,parent),next);
  checkGrid(length,'length');
  checkGrid(width,'width');
  return {...tree,nodes:[...tree.nodes,next],edges:[...tree.edges,{n1:parent,n2:id,length,width}],nextId:id+1};
}

export function setRoot(tree:CoTree,id:number):CoTree{
  node(tree,id);
  return tree.root===id?tree:{...tree,root:id};
}

export function deleteLeaf(tree:CoTree,id:number):CoTree{
  node(tree,id);
  const incident=tree.edges.filter(e=>e.n1===id||e.n2===id);
  if(incident.length>1)throw Error(`节点 #${id} 连接了 ${incident.length} 条骨枝，只能删除末端节点。`);
  const [e]=incident;
  const neighbor=e?(e.n1===id?e.n2:e.n1):null;
  return {...tree,root:id===tree.root?neighbor:tree.root,nodes:tree.nodes.filter(n=>n.id!==id),edges:tree.edges.filter(edge=>edge!==e)};
}

export function editNode(tree:CoTree,id:number,patch:Partial<Omit<CoNode,'id'>>):CoTree{
  const old=node(tree,id), next={...old,...patch,id};
  checkPoint(next);
  if(next.x===old.x&&next.y===old.y&&next.z===old.z&&next.name===old.name)return tree;
  for(const edge of tree.edges){
    if(edge.n1===id||edge.n2===id)checkDirection(next,node(tree,edge.n1===id?edge.n2:edge.n1));
  }
  return {...tree,nodes:tree.nodes.map(n=>n.id===id?next:n)};
}

export function moveNode(tree:CoTree,id:number,end:Position,byDistance:boolean):CoTree{
  const moved=editNode(tree,id,{x:end.x,y:end.y,z:end.z});
  if(!byDistance||moved===tree)return moved;
  const measure=leafMeasurement(tree,id,end);
  return measure?editSize(moved,edgeKey(measure.edge),'length',measure.length):moved;
}

function branch(tree:CoTree,key:string){
  const item=rootedBranches(tree).get(key);
  if(!item)throw Error(`找不到骨枝 ${key}，请重新选择。`);
  return item;
}

export function editSize(tree:CoTree,key:string,field:'length'|'width',value:number):CoTree{
  checkGrid(value,field);
  const {edge}=branch(tree,key);
  if(value===edge[field])return tree;
  return {...tree,edges:tree.edges.map(e=>e===edge?{...e,[field]:value}:e)};
}

/** Preserve grid length, inherited width and 3D direction, including odd lengths. */
export function splitBranch(tree:CoTree,key:string):CoTree{
  const {from,to,edge}=branch(tree,key), {length,width}=edge;
  if(!Number.isSafeInteger(length)||length<2)throw Error('分割前请把骨长设为至少 2 个整数格。');
  const id=newId(tree), first=Math.floor(length/2), t=first/length;
  const mix=(a:number,b:number)=>a*(1-t)+b*t;
  const n={id,name:'',x:mix(from.x,to.x),y:mix(from.y,to.y),z:mix(from.z,to.z)};
  checkPoint(n);
  checkDirection(from,n);
  checkDirection(n,to);
  return {...tree,nextId:id+1,nodes:[...tree.nodes,n],edges:tree.edges.flatMap(e=>e===edge?
    [{n1:from.id,n2:id,length:first,width},{n1:id,n2:to.id,length:length-first,width}]:[e])};
}

/** Same as the solver. Zero points towards the viewer, positive azimuth
 * turns towards +X, and positive elevation points up (screen −Y). */
export function direction({from,to}:Branch){
  const x=to.x-from.x,y=from.y-to.y,z=to.z-from.z;
  const planar=Math.hypot(x,z);
  return {azimuth:Math.atan2(x,z)*180/Math.PI,elevation:Math.atan2(y,planar)*180/Math.PI,distance:Math.hypot(planar,y)};
}

export function setDirection(tree:CoTree,key:string,azimuth:number,elevation:number):CoTree{
  if(!Number.isFinite(azimuth)||!Number.isFinite(elevation)||Math.abs(elevation)>90)throw Error('请输入有效方位角，仰角范围为 −90° 到 90°。');
  const branches=rootedBranches(tree), item=branches.get(key);
  if(!item)throw Error(`找不到骨枝 ${key}，请重新选择。`);
  const {from,to}=item, {distance,azimuth:a,elevation:b}=direction(item);
  if(!distance)throw Error(`骨枝 ${key} 的两个节点重合，请先移动一个节点。`);
  if(elevation===b&&((azimuth-a)%360===0||Math.abs(elevation)===90))return tree;
  const yaw=(azimuth%360)*Math.PI/180, pitch=elevation*Math.PI/180;
  const planar=Math.abs(elevation)===90?0:distance*Math.cos(pitch);
  const end={...to,x:from.x+planar*Math.sin(yaw),y:from.y-distance*Math.sin(pitch),z:from.z+planar*Math.cos(yaw)};
  checkDirection(from,end);
  // BFS parent-first order allows a single pass to collect descendants.
  const moving=new Set([to.id]);
  for(const child of branches.values())if(moving.has(child.from.id))moving.add(child.to.id);
  return {...tree,nodes:tree.nodes.map(n=>{
    if(!moving.has(n.id))return n;
    const p=n===to?end:{...n,x:end.x+(n.x-to.x),y:end.y+(n.y-to.y),z:end.z+(n.z-to.z)};
    checkPoint(p);
    return p;
  })};
}
