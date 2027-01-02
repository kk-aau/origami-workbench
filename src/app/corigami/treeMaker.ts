import {designBuildFeedback, TREE_CP_STATUS, validateBaseDesign, type BaseDesignProject, type DesignResult, type TreeDesign, type XY} from '../baseDesign';
import type {CoTree} from './protocol';
import {initialPlane,project} from './tree';

type Project=Extract<BaseDesignProject,{kind:'tree'}>;
type Result=Extract<DesignResult,{kind:'tree'}>;
type Compute=(request:{kind:'tree';action:'optimize'|'build';project:TreeDesign},signal:AbortSignal)=>Promise<DesignResult>;
export type TreeMakerCopy={project:Project;paperWidth:number};
export type TreeMakerLayout=TreeMakerCopy & {result:Result};
export type TreeMakerSettings={projection:'auto'|'XY'|'XZ'|'ZY';angle:number;rotate:boolean};
export const defaultTreeMakerSettings:TreeMakerSettings={projection:'auto',angle:0,rotate:true};

// TreeMaker needs a 1-based tree on the unit sheet. Use the same projection
// as the skeleton editor, but never measure branch lengths on that projection.
function normalize(points:XY[],degrees:number):XY[]{
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  const positions=points.map(p=>{
    const x=p.x*c-p.y*s,y=p.x*s+p.y*c;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    return {x,y};
  });
  const width=right-left,height=bottom-top,span=Math.max(width,height);
  if(!Number.isFinite(span)||span<=0)throw Error('无法区分骨架上的点，请检查节点位置。');
  return positions.map(({x,y})=>({
    x:.5+.8*(x-left-width/2)/span,
    y:.5-.8*(y-top-height/2)/span,
  }));
}

export function treeMakerSeeds(tree:CoTree,name:string,settings=defaultTreeMakerSettings){
  if(!['auto','XY','XZ','ZY'].includes(settings.projection)||!Number.isFinite(settings.angle)||
    Math.abs(settings.angle)>180||typeof settings.rotate!=='boolean')throw Error('请检查树形布局的投影和起始角度。');
  const ids=new Map(tree.nodes.map(({id},i)=>[id,i+1]));
  if(ids.size!==tree.nodes.length)throw Error('骨架含有重复节点编号。');
  const degree=new Map<number,number>();
  let length=0;
  const edges:TreeDesign['edges']=tree.edges.map(({n1,n2,length:size},i)=>{
    const a=ids.get(n1),b=ids.get(n2);
    if(!a||!b)throw Error('分支引用了缺失的节点。');
    degree.set(n1,(degree.get(n1)??0)+1);degree.set(n2,(degree.get(n2)??0)+1);
    length+=size;
    return {id:i+1,label:'',nodes:[a,b],length:size,strain:0,stiffness:1};
  });
  const tips=tree.nodes.filter(p=>degree.get(p.id)===1);
  if(tips.length<3)throw Error('请先画出至少三个末端。');
  if(!tree.nodes.every(p=>[p.x,p.y,p.z].every(Number.isFinite)))throw Error('节点坐标无效。');
  const plane=settings.projection==='auto'?initialPlane(tree):settings.projection;
  const points=tree.nodes.map(node=>project(node,plane));
  // Coincident tips have no separation gradient. Distribute those initial
  // guesses on a circle, preserving the real connectivity and metric lengths.
  const seen=new Set<string>();
  const overlap=tips.some(({id})=>{
    const p=points[ids.get(id)!-1];
    const key=p.x+','+p.y;
    if(seen.has(key))return true;
    seen.add(key);return false;
  });
  if(overlap){
    for(const p of points){p.x=0;p.y=0;}
    tips.forEach(({id},i)=>{
      const a=i*2*Math.PI/tips.length;
      points[ids.get(id)!-1]={x:Math.cos(a),y:Math.sin(a)};
    });
  }
  return (angle:number):Project=>{
    const xy=normalize(points,settings.angle+angle);
    const model:TreeDesign={
      paper:{width:1,height:1,scale:.5/length,has_symmetry:false,sym_loc:{x:.5,y:0},sym_angle:90},
      nodes:tree.nodes.map((node,i)=>({id:i+1,label:node.name,loc:xy[i]})),
      edges,conditions:[],
    };
    const result:Project={format:'zhezhi-base-design',version:1,kind:'tree',name:name+' · TreeMaker',model};
    validateBaseDesign(result);
    return result;
  };
}

function checked(seed:Project,result:DesignResult):Project{
  if(result.kind!=='tree')throw Error('TreeMaker 返回了不匹配的设计类型。');
  const copy={...seed,model:result.project};
  validateBaseDesign(copy);
  const {nodes,edges}=seed.model;
  const after=copy.model;
  if(nodes.length!==after.nodes.length || edges.length!==after.edges.length ||
      nodes.some((node,i)=>node.label!==after.nodes[i].label) ||
      edges.some((edge,i)=>{
        const next=after.edges[i];
        return edge.length!==next.length||edge.nodes[0]!==next.nodes[0]||edge.nodes[1]!==next.nodes[1];
      }))throw Error('布局结果与原骨架的连接或枝长不一致。');
  return copy;
}

// A native result contains a 2D TreeMaker FOLD. Its outer contour may be
// non-square, so applying the BP square mesh validator here would reject
// valid trees. Cross-check the indexed face and edge tables before adoption.
function checkTreeFold({snapshot,fold}:Result){
  const {vertices,creases,facets}=snapshot.summary as typeof snapshot.summary & {
    vertices:number;creases:number;facets:number;
  };
  function require(ok:unknown):asserts ok{
    if(!ok)throw Error('TreeMaker 没有返回完整、可编辑的折痕图。原骨架已保留。');
  }
  require(fold&&snapshot.cp_status_report.status==='has_full_cp');
  const {vertices_coords:xy,edges_vertices:edges,edges_assignment:types,edges_foldAngle:angles,
    edges_faces:owners,faces_vertices:faces,faces_edges:loops}=fold;
  const list=(items:unknown,count:number):items is unknown[]=>Array.isArray(items)&&items.length===count;
  require(list(xy,vertices)&&list(edges,creases)&&list(types,creases)&&list(angles,creases)&&
    list(owners,creases)&&list(faces,facets)&&list(loops,facets));
  require(types.includes('B')&&(types.includes('M')||types.includes('V')));
  require(xy.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&x>=0&&x<=1)));
  const vertexUses=new Uint8Array(vertices);
  const index=(n:unknown,max:number):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<max;
  const uses=new Uint8Array(creases);
  for(const [i,edge] of edges.entries()){
    require(Array.isArray(edge)&&edge.length===2&&edge[0]!==edge[1]&&edge.every(x=>index(x,vertices)));
    const a=xy[edge[0]],b=xy[edge[1]];
    require(Array.isArray(a)&&Array.isArray(b)&&(a[0]!==b[0]||a[1]!==b[1]));
    vertexUses[edge[0]]=vertexUses[edge[1]]=1;
    const side=owners[i],type=types[i],angle=angles[i];
    require(list(side,type==='B'?1:2)&&side.every(f=>index(f,facets))&&new Set(side).size===side.length);
    require(type==='M'?angle===-180:type==='V'?angle===180:
      (type==='B'||type==='F'||type==='U')&&(angle===0||angle===null));
  }
  for(const [f,face] of faces.entries()){
    const loop=loops[f];
    require(Array.isArray(face)&&face.length>=3&&new Set(face).size===face.length&&list(loop,face.length));
    for(const [j,i] of loop.entries()){
      require(index(i,creases));
      const edge=edges[i],side=owners[i];
      const a=face[j],b=face[(j+1)%face.length];
      require(Array.isArray(edge)&&Array.isArray(side)&&side.includes(f)&&
        (edge[0]===a&&edge[1]===b||edge[0]===b&&edge[1]===a));
      require(++uses[i]<=side.length);
    }
  }
  require(vertexUses.every(Boolean)&&uses.every((n,i)=>n===(types[i]==='B'?1:2)));
}

export function checkLayout(copy:TreeMakerCopy,result:DesignResult):TreeMakerLayout{
  const {paperWidth}=copy;
  const project=checked(copy.project,result);
  if(result.kind!=='tree'||result.snapshot.summary.is_feasible!==true)throw Error('路径约束未满足，原骨架已保留。');
  checkTreeFold(result);
  const feedback=designBuildFeedback(project,result,paperWidth);
  if(!feedback.doc)throw Error(feedback.message);
  return {project,paperWidth,result};
}

// Only these specific TreeMaker geometry failures can be local to a seed.
// Unknown kernel, transport, validation and cancellation errors must escape.
const retryable=new Map([
  ['optimizer failed to converge: ALM returned result code 1','布局优化未收敛'],
  ['invalid operation: crease endpoints must be distinct vertices','折痕两端重合'],
  ['invalid operation: polygon inset distance was not found','无法确定多边形内缩距离'],
]);

// Use the existing worker for both phases. Rotating a seed changes only the
// initial leaf positions. A feasible layout alone never certifies a complete CP.
export async function autoTreeMaker(tree:CoTree,name:string,paperWidth:number,
  compute:Compute,signal:AbortSignal,notify:(message:string)=>void,settings=defaultTreeMakerSettings):Promise<TreeMakerLayout>{
  signal.throwIfAborted();
  if(!Number.isFinite(paperWidth)||paperWidth<=0)throw Error('纸张宽度必须大于零。');
  const seed=treeMakerSeeds(tree,name,settings);
  // Refine a quarter-turn in two passes. Square-sheet rotations repeat at 90°.
  const angles=settings.rotate?[0,15,30,45,60,75,...Array.from({length:12},(_,i)=>3.75+i*7.5)]:[0];
  let reason='路径约束未满足';
  for(const [index,degrees] of angles.entries()){
    signal.throwIfAborted();
    const source=seed(degrees);
    let built:DesignResult,layout:Project;
    try{
      notify('TreeMaker 优化布局 · '+(index+1)+' / '+angles.length);
      const opt=await compute({kind:'tree',action:'optimize',project:source.model},signal);
      signal.throwIfAborted();
      layout=checked(source,opt);
      if(opt.kind!=='tree'||opt.snapshot.summary.is_feasible!==true)continue;
      notify('TreeMaker 构造折痕图 · '+(index+1)+' / '+angles.length);
      built=await compute({kind:'tree',action:'build',project:layout.model},signal);
    }catch(error){
      signal.throwIfAborted();
      const diagnostic=error instanceof Error&&error.name!=='AbortError'?retryable.get(error.message):null;
      if(!diagnostic)throw error;
      reason=diagnostic;
      continue;
    }
    signal.throwIfAborted();
    if(built.kind==='tree'&&built.snapshot.summary.is_feasible&&built.snapshot.cp_status_report.status==='has_full_cp'&&built.fold){
      return checkLayout({project:layout,paperWidth},built);
    }
    checked(layout,built);
    if(built.kind==='tree')reason=!built.snapshot.summary.is_feasible?'路径约束未满足':
      built.snapshot.cp_status_report.status==='has_full_cp'?'未返回折痕图':
        TREE_CP_STATUS[built.snapshot.cp_status_report.status]??'构造不完整';
  }
  throw Error('TreeMaker 这次未找到完整 CP，'+reason+'。请调整骨架或用树形副本手动布局。');
}

