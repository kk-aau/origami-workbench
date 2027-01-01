import type {Branch22,Edge22,Node22,Point22,Sketch22} from './protocol';

/** Same world units and minimum query weight as the ExplOri editor. */
export const unit22=60;
export const minimum22=1e-5;
const minimumStep=minimum22*unit22;

/** A finite offset can still swallow a minimum-length edit, even on a one-node sketch. */
export function checkCoordinates22(x:number,y:number){
 if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('节点坐标必须是有限数。');
 if(Math.max(Math.abs(x),Math.abs(y))*Number.EPSILON>minimumStep){
  throw Error('节点坐标超出可编辑的数值范围，无法分辨最小枝长。请先将树形图平移到原点附近。');
 }
}

export function length22(a:Node22,b:Node22,sourceLength?:number){
 const distance=Math.hypot(b.x-a.x,b.y-a.y);
 if(!Number.isFinite(distance))throw Error('枝长超出数值范围。');
 if(sourceLength===undefined)return Math.max(minimum22,distance/unit22);
 // Even a one-ulp difference can change ceil(length / target) in the CWKS mesh.
 // Bound coordinate roundoff and also reject badly resolved short branches
 // at large offsets. This check never rounds the weight used in the query.
 const scale=Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(b.x),Math.abs(b.y),distance);
 const error=Math.abs(distance-sourceLength*unit22);
 if(!Number.isFinite(sourceLength)||sourceLength<=0||distance===0||
    error>16*Number.EPSILON*scale||error>distance*1e-7){
  throw Error('树枝来源长度与两端坐标不符，或超出画布精度。');
 }
 return sourceLength;
}

/** IDs in the editable tree never change. Only the query needs dense indices. */
export function branches22({nodes,edges}:Sketch22):Branch22[]{
 if(!nodes.length)throw Error('请先放置一个节点。');
 const indices=new Map<number,number>();
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 nodes.forEach(({id,x,y},i)=>{
  if(!Number.isSafeInteger(id)||id<0||indices.has(id))throw Error('节点编号无效或重复。');
  checkCoordinates22(x,y);
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y);bottom=Math.max(bottom,y);
  indices.set(id,i);
 });
 // Reject subnormal view extents before fitting the viewport. Tiny individual
 // edges within a larger drawing keep the upstream minimum query weight.
 const span=Math.max(right-left,bottom-top);
 if(span>0&&span<minimumStep*Number.EPSILON)throw Error('树形图跨度低于画布精度，请先按比例放大。');
 const groups=nodes.map((_,i)=>i);
 const root=(i:number)=>{
  while(groups[i]!==i)i=groups[i]=groups[groups[i]];
  return i;
 };
 const branches=edges.map(({u,v,sourceLength}):Branch22=>{
  const a=indices.get(u),b=indices.get(v);
  if(a===undefined||b===undefined)throw Error('树枝的端点不存在。');
  const left=root(a),right=root(b);
  if(left===right)throw Error('树形图中存在环路或重复树枝。');
  groups[left]=right;
  return [a,b,length22(nodes[a],nodes[b],sourceLength)];
 });
 if(edges.length!==nodes.length-1)throw Error('所有节点必须连成一棵树。');
 return branches;
}

function nodeAt(tree:Sketch22,id:number){
 const node=tree.nodes.find(n=>n.id===id);
 if(!node)throw Error('节点不存在。');
 return node;
}
function endpoints(tree:Sketch22,{u,v}:Edge22){
 const current=tree.edges.find(e=>e.u===u&&e.v===v);
 if(!current)throw Error('树枝不存在。');
 return [nodeAt(tree,u),nodeAt(tree,v),current] as const;
}
function checked(tree:Sketch22){
 for(const [u,v] of branches22(tree)){
  const a=tree.nodes[u],b=tree.nodes[v];
  if(a.x===b.x&&a.y===b.y)throw Error('一条树枝的两个端点不能重合。');
 }
 return tree;
}
function append(tree:Sketch22,[x,y]:Point22,edges:Edge22[]){
 const id=tree.nextId;
 if(!Number.isSafeInteger(id+1)||tree.nodes.some(n=>n.id>=id))throw Error('无法分配新的节点编号。');
 return checked({nodes:[...tree.nodes,{id,x,y}],edges,nextId:id+1});
}
export function grow22(tree:Sketch22,parent:number,point:Point22){
 nodeAt(tree,parent);
 return append(tree,point,[...tree.edges,{u:parent,v:tree.nextId}]);
}
export function split22(tree:Sketch22,edge:Edge22){
 const [a,b,current]=endpoints(tree,edge),id=tree.nextId;
 const half=current.sourceLength===undefined?{}:{sourceLength:current.sourceLength/2};
 const edges=tree.edges.flatMap(e=>e===current?[{u:e.u,v:id,...half},{u:id,v:e.v,...half}]:[e]);
 return append(tree,[a.x/2+b.x/2,a.y/2+b.y/2],edges);
}
export function prune22(tree:Sketch22,id:number){
 nodeAt(tree,id);
 if(tree.nodes.length===1)throw Error('请保留最后一个节点。');
 const edges=tree.edges.filter(e=>e.u!==id&&e.v!==id);
 if(edges.length!==tree.edges.length-1)throw Error('只能删除末端的叶节点。');
 return checked({...tree,nodes:tree.nodes.filter(n=>n.id!==id),edges});
}
export function move22(tree:Sketch22,id:number,[x,y]:Point22){
 const a=nodeAt(tree,id);
 if(a.x===x&&a.y===y)return tree;
 const edges=tree.edges.map(e=>e.u===id||e.v===id?{u:e.u,v:e.v}:e);
 return checked({...tree,edges,nodes:tree.nodes.map(n=>n===a?{id,x,y}:n)});
}

/** Translate the entire component on the far side of the selected edge.
 * Keep nodes[0] anchored even when an imported edge is directed towards it. */
export function resize22(tree:Sketch22,edge:Edge22,length:number){
 if(!Number.isFinite(length)||length<minimum22)throw Error('枝长请输入不小于 0.00001 的有限数。');
 const [a,b,current]=endpoints(tree,edge);
 const dx=b.x-a.x,dy=b.y-a.y,distance=Math.hypot(dx,dy);
 if((current.sourceLength??distance/unit22)===length)return tree;
 const adjacent=new Map(tree.nodes.map(n=>[n.id,[] as number[]]));
 for(const {u,v} of tree.edges){
  if(u===a.id&&v===b.id)continue;
  adjacent.get(u)!.push(v);
  adjacent.get(v)!.push(u);
 }
 const far=new Set([b.id]);
 for(const id of far)for(const next of adjacent.get(id)!)far.add(next);
 const reverse=far.has(tree.nodes[0].id);
 const shift=(length*unit22-distance)*(reverse?-1:1);
 const x=shift*(dx/distance),y=shift*(dy/distance);
 const edges=tree.edges.map(e=>e===current?{...e,sourceLength:length}:e);
 return checked({...tree,edges,nodes:tree.nodes.map(n=>far.has(n.id)===reverse?n:{...n,x:n.x+x,y:n.y+y})});
}
