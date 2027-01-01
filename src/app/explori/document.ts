import {validateBaseDesign} from '../baseDesign';
import {group22,type Branch22,type Candidate22,type Crease22,type Design22,type Sketch22,type Symmetry22} from './protocol';
import {branches22,checkCoordinates22,length22,unit22} from './sketch';
import {mergedEdges} from './spectral';

const symmetries:Symmetry22[]=['diag','book','none'];
const groupsFor=(n:number)=>symmetries.map(symmetry=>group22(n,symmetry));
const groups=new Set([2,3,4,5].flatMap(groupsFor));
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const integer=(x:unknown,min:number,max:number):x is number=>finite(x)&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const index=(x:unknown)=>integer(x,0,Number.MAX_SAFE_INTEGER-1);
function check(ok:unknown,message:string):asserts ok {
  if(!ok)throw new Error(message);
}

function singleNode(id:number):Sketch22 {
  return {nodes:[{id,x:400,y:280}],edges:[],nextId:id+1};
}
export function newDesign22():Design22 {
  return {
    format:'origami-explori',version:1,tree:singleNode(0),paperWidth:300,
    query:{groups:[2,3,4].flatMap(groupsFor),limit:8,pool:50},
  };
}

/** Keep the user's node order and sparse labels. Only the search uses dense indices. */
function sketch(value:unknown,upstream=false){
  check(object(value)&&Array.isArray(value.nodes)&&Array.isArray(value.edges),'树形图需要节点和树枝列表。');
  let next=0;
  const nodes=value.nodes.map((n:unknown)=>{
    check(object(n)&&index(n.id)&&finite(n.x)&&finite(n.y),'树形图节点编号或坐标无效。');
    next=Math.max(next,n.id+1);
    return {id:n.id,x:n.x,y:n.y};
  });
  const edges=value.edges.map((e:unknown)=>{
    check(object(e)&&index(e.u)&&index(e.v),'树枝端点编号无效。');
    // Like loadTreeState in ExplOri, the drawing owns distances, not the saved length cache.
    check(e.length===undefined||(finite(e.length)&&e.length>0),'树枝的长度须为有限正数。');
    if(!upstream&&e.sourceLength!==undefined){
      check(finite(e.sourceLength)&&e.sourceLength>0,'树枝来源长度须为有限正数。');
      return {u:e.u,v:e.v,sourceLength:e.sourceLength};
    }
    return {u:e.u,v:e.v};
  });
  const nextId=upstream?next:value.nextId;
  check(integer(nextId,next,Number.MAX_SAFE_INTEGER),'下一节点编号须大于全部现有节点编号。');
  const tree={nodes,edges,nextId};
  const branches=branches22(tree);
  for(const [u,v] of branches){
    check(nodes[u].x!==nodes[v].x||nodes[u].y!==nodes[v].y,'一条树枝的两个端点不能重合。');
  }
  return {tree,branches};
}

/** Compatible with the upstream editor's serializeTree, including its 1e-5 minimum weight. */
export function writeTree22(value:Sketch22):string {
  const {tree,branches}=sketch(value);
  // Dense indices still refer to the unsorted node list here.
  const edges=branches.map(([a,b])=>{
    const start=tree.nodes[a],end=tree.nodes[b];
    return {u:start.id,v:end.id,length:length22(start,end)};
  });
  const nodes=tree.nodes.sort((a,b)=>a.id-b.id);
  return JSON.stringify({nodes,edges},null,2);
}

// Endpoints in the library are converted from Q(sqrt(2)) into unit-square doubles.
// A point on the right side may e.g. have x=0.9999999999999999.
const on=(x:number,side:number)=>Math.abs(x-side)<=1e-12;
function segment(line:unknown,offset:0|1){
  check(Array.isArray(line)&&line.length===offset+4,'候选线段格式无效。');
  const [x,y,a,b]=line.slice(offset);
  for(const v of [x,y,a,b])check(finite(v)&&v>=0&&v<=1,'候选线段坐标必须位于单位方纸内。');
  check(x!==a||y!==b,'候选线段的端点重合。');
  return [x,y,a,b];
}
function validateCP(value:unknown){
  check(Array.isArray(value),'候选缺少折痕图。');
  const sides:[number,number][][]=[[],[],[],[]];
  for(const line of value){
    const [x,y,a,b]=segment(line,1);
    check(integer(line[0],0,4),'候选折痕线型无效。');
    const side=on(x,0)&&on(a,0)?0:on(x,1)&&on(a,1)?1:on(y,0)&&on(b,0)?2:on(y,1)&&on(b,1)?3:-1;
    check((line[0]===1)===(side>=0),'候选纸边与折痕线型不符。');
    if(side<0)continue;
    const [u,v]=side<2?[y,b]:[x,a];
    check(u!==v,'候选纸边长度无效。');
    sides[side].push([Math.min(u,v),Math.max(u,v)]);
  }
  for(const side of sides){
    let end=0;
    for(const [a,b] of side.sort(([x],[y])=>x-y)){
      check(on(a,end),'候选纸边存在缺口或重叠。');
      end=b;
    }
    check(on(end,1),'候选必须完整覆盖方纸的四条边。');
  }
}
export function validateCandidate22(x:unknown):asserts x is Candidate22 {
  check(object(x)&&typeof x.id==='string'&&/^[A-Za-z0-9_-]+$/.test(x.id),'候选编号无效。');
  check(integer(x.n,2,5)&&symmetries.some(s=>s===x.symmetry),'候选网格或对称组无效。');
  check(Array.isArray(x.tree)&&x.tree.length,'候选缺少树形图。');
  // Check the actual preview conversion up front. Even a finite branch length
  // can overflow after conversion, or leave no representable next node ID.
  layoutTree22(x.tree);
  validateCP(x.cp);
  check(Array.isArray(x.tiles),'候选缺少铺砌线段列表。');
  for(const line of x.tiles)segment(line,0);
}

function assignedCopy(value:unknown,choice?:Candidate22):Crease22[] {
  check(choice&&Array.isArray(value)&&value.length===choice.cp.length,'山谷副本缺少对应的候选或线段。');
  return choice.cp.map(([original,...xy],i):Crease22=>{
    const line=value[i];
    check(Array.isArray(line)&&line.length===5&&xy.every((v,j)=>v===line[j+1]),'山谷副本与原图线段位置不一致。');
    const type=line[0];
    check(original===1||original===4?type===original:type===2||type===3,'山谷副本只能为折线指定山折或谷折。');
    return [type,...xy];
  });
}
function project(raw:unknown):Design22 {
  check(object(raw)&&raw.format==='origami-explori'&&raw.version===1,'不支持的 22.5° 设计格式或版本。');
  const {paperWidth,query,choice,assigned}=raw;
  check(finite(paperWidth)&&paperWidth>0&&paperWidth<=1_000_000,'纸宽须大于 0 且不超过 1,000,000 毫米。');
  check(object(query)&&Array.isArray(query.groups)&&query.groups.every(key=>groups.has(key))&&
    new Set(query.groups).size===query.groups.length,'检索分组无效或重复。');
  check(integer(query.limit,1,100)&&integer(query.pool,1,1000),'结果数量须为 1 至 100，精排数量须为 1 至 1000。');
  const design:Design22={
    format:raw.format,version:raw.version,tree:sketch(raw.tree).tree,paperWidth,
    query:{groups:query.groups,limit:query.limit,pool:query.pool},
  };
  // Restore just the drawing and editable data. No old score, shape, or layer verdict is evidence.
  if(choice!==undefined){
    validateCandidate22(choice);
    const {id,n,symmetry,tree,cp,tiles}=choice;
    design.choice={id,n,symmetry,tree,cp,tiles};
  }
  if(assigned!==undefined)design.assigned=assignedCopy(assigned,design.choice);
  return design;
}

function fromBase(value:unknown){
  const base=validateBaseDesign(value);
  const nodes=base.kind==='tree'?base.model.nodes:base.model.design.tree.nodes;
  check(nodes.length,'基础形工程中还没有骨架节点。');
  const edges:Branch22[]=base.kind==='tree'
    ?base.model.edges.map(({nodes:[u,v],length})=>[u,v,length])
    :base.model.design.tree.edges.map(({n1,n2,length})=>[n1,n2,length]);
  const design=newDesign22();
  // The legacy drawing and the COrigami 3D pose do not encode nominal branch lengths.
  design.tree=edges.length?layoutTree22(edges):singleNode(nodes[0].id);
  if(base.corigami){
    design.tree.nextId=base.corigami.nextId;
    design.paperWidth=base.corigami.paperWidth;
  }
  return design;
}

export function readDesign22(text:string):Design22 {
  let raw:unknown;
  try{raw=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw new Error('22.5° 设计或树形图文件不是有效的 JSON。');}
  check(object(raw),'文件缺少 22.5° 设计或树形图。');
  if(raw.format==='zhezhi-base-design')return fromBase(raw);
  if(raw.format===undefined)return {...newDesign22(),tree:sketch(raw,true).tree};
  return project(raw);
}
export function writeDesign22(design:Design22):string {
  return JSON.stringify(project(design));
}

/** Partition directions by descendant leaf count. Each root sector spans at most
 * pi, so sums of descendant vectors stay in that branch's disjoint convex cone.
 * Iterate both passes to support long chains without consuming the JS stack. */
export function layoutTree22(edges:Branch22[]):Sketch22 {
  if(edges.length===0)return singleNode(0);
  mergedEdges(edges);
  const links=new Map<number,Map<number,number>>();
  function link(a:number,b:number,length:number){
    if(!links.has(a))links.set(a,new Map());
    links.get(a)!.set(b,length);
  }
  for(const [u,v,length] of edges){
    link(u,v,length);
    link(v,u,length);
  }
  const ids=[...links.keys()].sort((a,b)=>a-b);
  const nextId=ids.at(-1)!+1;
  check(Number.isSafeInteger(nextId),'节点编号过大，无法分配新的节点。');
  const root=ids.reduce((best,id)=>links.get(id)!.size>links.get(best)!.size?id:best);
  const order=[root],leaves=new Map<number,number>();
  for(const id of order){
    for(const child of links.get(id)!.keys()){
      links.get(child)!.delete(id);
      order.push(child);
    }
  }
  for(let i=order.length-1;i>=0;i--){
    const id=order[i];
    let total=0;
    for(const child of links.get(id)!.keys())total+=leaves.get(child)!;
    leaves.set(id,total||1);
  }
  const positions=new Map([[root,{x:400,y:280,start:-Math.PI,span:2*Math.PI}]]);
  for(const id of order){
    const {x,y,start,span}=positions.get(id)!;
    const children=[...links.get(id)!.keys()].sort((a,b)=>a-b);
    const total=leaves.get(id)!;
    const heavy=id===root&&children.length>1?children.find(c=>leaves.get(c)!>total/2):undefined;
    let angle=start;
    for(const child of children){
      const width=heavy===undefined?span*leaves.get(child)!/total:
        child===heavy?Math.PI:Math.PI*leaves.get(child)!/(total-leaves.get(heavy)!);
      const length=unit22*links.get(id)!.get(child)!;
      const a=x+length*Math.cos(angle+width/2),b=y+length*Math.sin(angle+width/2);
      checkCoordinates22(a,b);
      const actual=Math.hypot(a-x,b-y);
      check(finite(actual)&&actual>0&&Math.abs(actual/length-1)<1e-7,'树枝长度比例超出坐标精度，无法按原长度排布。');
      positions.set(child,{x:a,y:b,start:angle,span:width});
      angle+=width;
    }
  }
  const nodes=ids.map(id=>{
    const {x,y}=positions.get(id)!;
    return {id,x,y};
  });
  return {nodes,edges:edges.map(([u,v,sourceLength])=>({u,v,sourceLength})),nextId};
}
