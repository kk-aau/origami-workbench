import {edgeKey,type CoEdge,type CoNode,type CoTree} from './protocol';

const rad=Math.PI/180;
function record(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('骨架与每条骨枝应为 JSON 对象。');
  return value as Record<string,unknown>;
}
function label(value:unknown,field:string){
  if(typeof value!=='string'||!value.trim())throw new Error(field+'不能为空。');
  return value;
}
function angle(value:unknown,bound:number,field:string){
  if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>bound)
    throw new Error(field+'应在 −'+bound+'° 到 '+bound+'° 之间。');
  return value*rad;
}
function dimension(value:unknown,field:string,fractional=false){
  if(typeof value!=='number'||!(value>0)||!(Number.isSafeInteger(value)||(fractional&&value<1)))
    throw new Error(field+'应为正整数'+(fractional?'，也可小于 1':'')+'。');
  return value;
}

/** COrigami StickFigure.from_dict uses the name of a stick as root. Joints
 * are identified by name. Stick order and direction need not follow the tree. */
export function readStickFigure(value:unknown):CoTree{
  const figure=record(value);
  if(!Array.isArray(figure.children)||!figure.children.length)
    throw new Error('找不到 stick_figure.json 的骨架 children，无法从折痕推断骨架。');
  const rootName=label(figure.root,'根枝名');
  const names=new Set<string>(),joints=new Map<string,number>(),nodes:CoNode[]=[],edges:CoEdge[]=[];
  type Step={to:number;dx:number;dy:number;dz:number};
  const links:Step[][]=[];
  function joint(name:string){
    const existing=joints.get(name);
    if(existing!==undefined)return existing;
    const id=nodes.length;
    joints.set(name,id);
    nodes.push({id,name,x:0,y:0,z:0});
    links.push([]);
    return id;
  }
  let root:number|null=null;
  for(const item of figure.children){
    const branch=record(item),name=label(branch.name,'骨枝名');
    if(names.has(name))throw new Error('骨枝重名 · '+name);
    names.add(name);
    const n1=joint(label(branch.start,name+' 的起点')),n2=joint(label(branch.end,name+' 的终点'));
    if(n1===n2)throw new Error(name+' 的起点与终点相同。');
    if(name===rootName)root=n1;
    const length=dimension(branch.length,name+' 的长度');
    const width=dimension(branch.width===undefined?1:branch.width,name+' 的宽度',true);
    const az=angle(branch.azimuth_angle,360,name+' 的方位角');
    const el=angle(branch.elevation_angle===undefined?0:branch.elevation_angle,90,name+' 的仰角');
    const horizontal=length*Math.cos(el);
    const dx=horizontal*Math.sin(az),dy=-length*Math.sin(el),dz=horizontal*Math.cos(az);
    links[n1].push({to:n2,dx,dy,dz});
    links[n2].push({to:n1,dx:-dx,dy:-dy,dz:-dz});
    edges.push({n1,n2,length,width});
  }
  if(root===null)throw new Error('不存在根枝 · '+rootName);
  const queue=[root],seen=new Set(queue);
  for(const id of queue){
    const base=nodes[id];
    for(const {to,dx,dy,dz} of links[id]){
      if(seen.has(to))continue;
      const node=nodes[to];
      node.x=base.x+dx;node.y=base.y+dy;node.z=base.z+dz;
      seen.add(to);queue.push(to);
    }
  }
  if(seen.size!==nodes.length)throw new Error('骨架未连通，请检查节点 '+nodes.find(n=>!seen.has(n.id))!.name+'。');
  if(edges.length!==nodes.length-1)throw new Error('骨架含环或重复骨枝。');
  return {root,nodes,edges,nextId:nodes.length};
}

/** Only the graph and direction are exchanged. The standard format fixes
 * metric length independently of the projected distance in our editor. */
export function writeStickFigure(tree:CoTree,name:string):object{
  const nodes=new Map<number,CoNode>(),labels=new Map<number,string>(),taken=new Set<string>();
  for(const node of tree.nodes){
    if(nodes.has(node.id)||!Number.isSafeInteger(node.id)||node.id<0)throw new Error('节点编号无效或重复。');
    nodes.set(node.id,node);
    const base=node.name.trim()||'n'+node.id;
    let unique=base;
    for(let i=2;taken.has(unique);i++)unique=base+'_'+i;
    taken.add(unique);labels.set(node.id,unique);
  }
  const first=tree.edges.find(e=>e.n1===tree.root||e.n2===tree.root);
  if(!first)throw new Error('请先选择根节点并连接骨枝。');
  const children=tree.edges.map(edge=>{
    const reverse=edge===first&&edge.n2===tree.root;
    const a=nodes.get(reverse?edge.n2:edge.n1),b=nodes.get(reverse?edge.n1:edge.n2);
    if(!a||!b)throw new Error('骨枝引用了不存在的节点。');
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    if(!Math.hypot(dx,dy,dz))throw new Error(edgeKey(edge)+' 的端点重合或坐标无效。');
    return {name:edgeKey(edge),start:labels.get(a.id),end:labels.get(b.id),length:edge.length,width:edge.width,
      azimuth_angle:Math.atan2(dx,dz)/rad,elevation_angle:Math.atan2(-dy,Math.hypot(dx,dz))/rad};
  });
  const figure={name:name.trim()||'骨架',category:'origami',complexity:1,root:edgeKey(first),children};
  if(readStickFigure(figure).nodes.length!==nodes.size)throw new Error('骨架包含孤立节点。');
  return figure;
}
