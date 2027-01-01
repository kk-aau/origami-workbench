import type {BaseDesignProject,BoxDesign} from '../baseDesign';
import {checkManualLines,matchesManualLines} from './manualLines';
import {meshQuality,validateMesh} from './mesh';
import {validateOptions} from './options';
import {shapingTools} from './recipe';
import {
  edgeKey,emptyCoTree,operationKey,sourceKey,stickId,
  type CoDocument,type CoLine,type CoMesh,type CoOperation,type CoOptions,type CoStrategy,type CoTree,
} from './protocol';

type BoxTree=Pick<BoxDesign['design']['tree'],'nodes'|'edges'>;
type TopologyCheck=(nodes:number[],edges:[number,number][])=>void;
export interface CoExtension extends Omit<CoDocument,'tree'> {
  root:number|null;
  nextId:number;
  z:Record<string,number>;
  width:Record<string,number>;
}

export function blankCoDocument():CoDocument {
  return {version:1,tree:emptyCoTree(),paperWidth:400,strategy:'auto',operations:[]};
}

// Only copies frozen here are eligible for a cached structural check. A JSON
// import, a worker reply and a library clone all start with a fresh identity.
const snapshots=new WeakSet<object>(),checkedWidths=new WeakMap<object,number>();
function freezeResult(value:unknown){
  if(!value||typeof value!=='object'||Object.isFrozen(value))return;
  Object.freeze(value);
  for(const child of Object.values(value))freezeResult(child);
}
function snapshot(mesh:CoMesh){
  if(snapshots.has(mesh))return mesh;
  const copy=structuredClone(mesh);
  freezeResult(copy);
  snapshots.add(copy);
  return copy;
}
function checkedSnapshot(value:unknown):value is CoMesh {
  return !!value&&typeof value==='object'&&checkedWidths.has(value);
}

// Share immutable meshes between undo steps and copy editable parameters.
function parameters(doc:Omit<CoDocument,'tree'>):Omit<CoDocument,'tree'> {
  const {version,paperWidth,strategy,operations,options,solution,manual}=doc;
  return {
    version,paperWidth,strategy,operations:operations.map(op=>({...op})),
    ...(options!==undefined&&{options:{...options}}),
    ...(solution&&{solution:{
      ...solution,warnings:[...solution.warnings],base:snapshot(solution.base),
      ...(solution.shaped&&{shaped:snapshot(solution.shaped)}),
      ...(solution.contours&&{contours:structuredClone(solution.contours)}),
      ...(solution.seams&&{seams:solution.seams.map(seam=>({...seam}))}),
      ...(solution.moves&&{moves:solution.moves.map(move=>({...move}))}),
    }}),
    ...(manual&&{manual:{
      ...manual,lines:structuredClone(manual.lines),...(manual.mesh&&{mesh:snapshot(manual.mesh)}),
    }}),
  };
}

/** The standard box tree owns the planar drawing and graph. No BP packing
 * is implied by the empty layout or the legacy sheet dimensions. */
export function toDesign(doc:CoDocument,name:string):Extract<BaseDesignProject,{kind:'box'}> {
  // Check the original descriptors before copying: spreading a malformed
  // override could invoke a getter or silently drop a hidden property.
  if(doc.options!==undefined)validateOptions(doc.options);
  const {nodes,edges,root,nextId}=doc.tree;
  return {
    format:'zhezhi-base-design',version:1,name,kind:'box',
    model:{version:'0.7',design:{
      title:name,mode:'tree',
      tree:{
        sheet:{type:'rect',width:20,height:20},
        nodes:nodes.map(({id,x,y,name})=>({id,x,y,name})),
        edges:edges.map(({n1,n2,length})=>({n1,n2,length})),
      },
      layout:{sheet:{type:'rect',width:16,height:16},flaps:[],stretches:[]},
    }},
    corigami:{
      ...parameters(doc),root,nextId,
      z:Object.fromEntries(nodes.map(n=>[n.id,n.z])),
      width:Object.fromEntries(edges.map(e=>[edgeKey(e),e.width])),
    },
  };
}

function projectTree({nodes,edges}:BoxTree,{root,nextId,z,width}:Pick<CoExtension,'root'|'nextId'|'z'|'width'>):CoTree {
  return {
    root,nextId,
    nodes:nodes.map(({id,x,y,name})=>({id,x,y,name,z:z[id]})),
    edges:edges.map(({n1,n2,length})=>({n1,n2,length,width:width[stickId(n1,n2)]})),
  };
}

/** Called on previously validated projects. Selection changes need no mesh check. */
export function fromDesign(project:BaseDesignProject):CoDocument|null {
  if(project.kind!=='box'||!project.corigami)return null;
  return {...parameters(project.corigami),tree:projectTree(project.model.design.tree,project.corigami)};
}

/** Called only within the same tab's undo/redo stack. A rename is also an
 * undoable edit, so the project name cannot be used as the document id. */
export function preserveNextId(next:BaseDesignProject,previous:BaseDesignProject):BaseDesignProject {
  if(!next.corigami||!previous.corigami||next.corigami.nextId>=previous.corigami.nextId)return next;
  return {...next,corigami:{...next.corigami,nextId:previous.corigami.nextId}};
}

/** Copy only the skeleton. Both legacy canvases measure Y upwards. Their layout,
 * strain, constraints and paper units continue to live in the original design. */
export function convertDesign(project:BaseDesignProject):CoDocument {
  const existing=fromDesign(project);
  if(existing)return existing;
  const nodes=project.kind==='tree'
    ?project.model.nodes.map(({id,label,loc})=>({id,name:label,x:loc.x,y:project.model.paper.height-loc.y,z:0}))
    :project.model.design.tree.nodes.map(({id,name,x,y})=>({id,name,x,y:project.model.design.tree.sheet.height-y,z:0}));
  const edges=project.kind==='tree'
    ?project.model.edges.map(({nodes:[n1,n2],length})=>({n1,n2,length,width:1}))
    :project.model.design.tree.edges.map(({n1,n2,length})=>({n1,n2,length,width:1}));
  const nextId=nodes.reduce((id,n)=>Math.max(id,n.id+1),0);
  // Neither legacy model specifies a root. Prefer a junction, breaking ties
  // by original node order without reversing any of the recorded edges.
  const degree=new Map<number,number>();
  for(const {n1,n2} of edges){
    degree.set(n1,(degree.get(n1)??0)+1);
    degree.set(n2,(degree.get(n2)??0)+1);
  }
  let root:number|null=null,highest=-1;
  for(const {id} of nodes){
    const count=degree.get(id)??0;
    if(count>highest){root=id;highest=count;}
  }
  return {...blankCoDocument(),tree:{root,nextId,nodes,edges}};
}

function check(valid:unknown,message:string):asserts valid {
  if(!valid)throw Error('立体骨架工程'+message+'。');
}
const fields=(v:unknown,allowed:string[]):v is Record<string,unknown>=>
  !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(key=>allowed.includes(key));
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v);
const positive=(v:unknown):v is number=>finite(v)&&v>0;
const numberMap=(v:unknown,count:number):v is Record<string,number>=>
  !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===count&&Object.values(v).every(finite);
const unit=(v:unknown):v is number=>finite(v)&&v>=0&&v<=1;
const degrees=(v:unknown):v is number=>finite(v)&&Math.abs(v)<=180;
const strategy=(v:unknown):v is CoStrategy=>v==='auto'||v==='pack'||v==='stack';
const index=(v:unknown):v is number=>finite(v)&&Number.isSafeInteger(v)&&v>=0&&v<=0xffffffff;
const point=(v:unknown)=>Array.isArray(v)&&v.length===2&&unit(v[0])&&unit(v[1]);

function json(value:unknown,label:string):unknown {
  check(typeof value==='string',label+'缺失');
  try{return JSON.parse(value);}catch{throw Error('立体骨架工程'+label+'不是有效 JSON。');}
}

function isOperation(op:unknown,nextId:number):op is CoOperation {
  if(!fields(op,['id','kind','target','at','angle','enabled'])||
    typeof op.id!=='string'||!op.id.trim()||typeof op.kind!=='string'||!Object.hasOwn(shapingTools,op.kind)||
    typeof op.target!=='string'||!unit(op.at)||!degrees(op.angle)||typeof op.enabled!=='boolean')return false;
  if(op.kind==='pose')return op.target==='';
  // A removed or split branch may still be mentioned by an editable step.
  // Keep its old id, but never accept a reference to a future node.
  const match=/^s(\d+)_(\d+)$/.exec(op.target);
  if(!match)return false;
  const a=Number(match[1]),b=Number(match[2]);
  return a<b&&b<nextId&&op.target===stickId(a,b);
}

function isLine(line:unknown):line is CoLine {
  return fields(line,['a','b','angle','border'])&&point(line.a)&&point(line.b)&&
    typeof line.border==='boolean'&&degrees(line.angle)&&(!line.border||line.angle===0);
}

/** Prior inputs are untrusted even when the visible parameters are valid.
 * The caller re-encodes via the protocol to check group, ordering and shape. */
function savedOptions(entries:unknown):CoOptions {
  check(Array.isArray(entries)&&entries.length,'旧参数列表为空或格式无效');
  const pairs=entries.map((pair:unknown):[string,unknown]=>{
    check(Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string','旧参数条目格式无效');
    return [pair[0],pair[1]];
  });
  const options=Object.fromEntries(pairs);
  check(Object.keys(options).length===pairs.length,'旧参数键重复');
  validateOptions(options);
  return options;
}

/** A saved result may be stale. Validate its own source graph, leaving the key
 * intact for currentSolution to decide whether the result can be shown. */
function resultSource(key:unknown,tree:CoTree,request:CoStrategy,options:CoOptions|undefined,topology:TopologyCheck){
  if(key===sourceKey(tree,request,options))return {tree,request,options,current:true};
  const data=json(key,'求解来源');
  check(Array.isArray(data)&&(data.length===5||data.length===6)&&data[0]===1&&strategy(data[1])&&
    Array.isArray(data[3])&&Array.isArray(data[4]),'求解来源版本或结构无效');
  const [,prior,root,points,branches]=data;
  const priorOptions=data.length===6?savedOptions(data[5]):undefined;
  const nodes=points.map((p:unknown)=>{
    check(Array.isArray(p)&&p.length===4&&index(p[0])&&p[0]<tree.nextId&&
      finite(p[1])&&finite(p[2])&&finite(p[3]),'旧骨架节点无效');
    return {id:p[0],x:p[1],y:p[2],z:p[3],name:''};
  });
  const edges=branches.map((b:unknown)=>{
    check(Array.isArray(b)&&b.length===4&&index(b[0])&&index(b[1])&&positive(b[2])&&positive(b[3]),'旧骨架分支无效');
    return {n1:b[0],n2:b[1],length:b[2],width:b[3]};
  });
  const old:CoTree={nodes,edges,root,nextId:tree.nextId};
  topology(old.nodes.map(n=>n.id),old.edges.map(e=>[e.n1,e.n2]));
  check((old.nodes.length?old.nodes.some(n=>n.id===root):root===null)&&key===sourceKey(old,prior,priorOptions),'旧骨架来源不匹配');
  return {tree:old,request:prior,options:priorOptions,current:false};
}

function checkOperationSource(key:unknown,tree:CoTree,sticks:Set<string>){
  const data=json(key,'整形来源');
  check(Array.isArray(data)||fields(data,['actions','shaping']),'整形来源格式无效');
  const actions=Array.isArray(data)?data:data.actions;
  const shaping=Array.isArray(data)?undefined:savedOptions(data.shaping);
  check(Array.isArray(actions),'整形来源缺少步骤');
  const history=actions.map((action:unknown,i:number)=>{
    check(Array.isArray(action)&&action.length===4,'整形来源结构无效');
    const [kind,target,at,angle]=action;
    const op={id:String(i),kind,target,at,angle,enabled:true};
    check(isOperation(op,tree.nextId)&&(kind==='pose'?i===0:sticks.has(target)),'整形来源引用的分支、顺序或参数无效');
    return op;
  });
  check(key===operationKey(history,shaping),'整形来源与步骤或姿态参数不匹配');
}

function checkResultMesh(value:unknown,sticks:Set<string>|null,paperWidth:number):asserts value is CoMesh {
  if(!checkedSnapshot(value)){
    validateMesh(value);
    check(fields(value,['xy','xyz','edges','angles','assignments','faces','faceRegions','regions','grid','baseAngles','shaping'])&&
      value.regions.every(region=>fields(region,['kind','sticks','rects'])),'网格包含未知字段');
  }
  // Finite coordinates can still overflow in differences, unit conversion,
  // or the sum of edge residuals. Use the preview's actual arithmetic.
  if(checkedWidths.get(value)!==paperWidth){
    meshQuality(value,paperWidth);
    if(snapshots.has(value))checkedWidths.set(value,paperWidth);
  }
  if(sticks)for(const area of value.regions)for(const id of area.sticks)
    check(sticks.has(id),'图面引用了来源骨架中不存在的分支 '+id);
}

function checkLayoutRecords(records:unknown,kind:'seams'|'moves',sticks:Set<string>|null,grid:number,hasState:boolean){
  if(records===undefined)return;
  check(sticks&&Array.isArray(records),'布局分界或调整记录缺少有效的求解来源');
  const move=kind==='moves';
  if(move&&records.length)check(hasState,'布局调整缺少恢复参数');
  const allowed=['first','second','axis','position',...(move?['delta']:['start','end','min','max'])];
  for(const [i,entry] of records.entries()){
    const label=(move?'布局调整':'布局分界')+' #'+(i+1);
    check(fields(entry,allowed),label+' 字段无效');
    const {first,second,axis,position}=entry;
    check(typeof first==='string'&&typeof second==='string'&&first!==second&&sticks.has(first)&&sticks.has(second),
      label+' 须对应来源骨架的两个不同分支');
    check((axis==='x'||axis==='y')&&integer(position)&&position>0&&position<grid,label+' 轴向或位置无效');
    if(move){
      // A move describes the packing *before* its step. Its seam may have
      // moved again or disappeared in the final snapshot. Replay checks it.
      const {delta}=entry;
      check(integer(delta)&&delta!==0&&position+delta>0&&position+delta<grid,label+' 移动格数无效或超出纸内范围');
    }else{
      const {start,end,min,max}=entry;
      check(integer(start)&&integer(end)&&start>=0&&start<end&&end<=grid&&
        integer(min)&&integer(max)&&min>=0&&min<=position&&position<=max&&max<=grid&&min<max,
        label+' 起止位置或移动范围无效');
    }
  }
}

function checkResults(ext:Record<string,unknown>,doc:Pick<CoDocument,'tree'|'strategy'|'options'|'operations'|'paperWidth'>,topology:TopologyCheck){
  const {tree,strategy:request,operations,paperWidth,options}=doc;
  const {solution:s,manual}=ext;
  if(s===undefined){
    check(manual===undefined,'手改图缺少求解来源');
    return;
  }
  check(fields(s,['sourceKey','operationKey','base','shaped','contours','strategy','global','warnings','state','seams','moves'])&&
    (s.strategy==='pack'||s.strategy==='stack'||s.strategy==='import')&&
    (s.global===null||typeof s.global==='boolean')&&Array.isArray(s.warnings)&&
    s.warnings.every((w:unknown)=>typeof w==='string'),'求解记录无效');
  const source=resultSource(s.sourceKey,tree,request,options,topology);
  const imported=s.strategy==='import';
  if(imported)check(s.state===undefined&&s.global===null&&s.shaped===undefined&&
    s.sourceKey===sourceKey(source.tree,source.request)&&s.operationKey===operationKey([]),
    '外部图面不能携带求解记录、整形步骤或验证标记');
  else check(source.tree.edges.length&&(source.request==='auto'||source.request===s.strategy),'求解策略或来源骨架不匹配');
  if(s.state!==undefined){
    const state=json(s.state,'恢复参数');
    check(fields(state,['version','strategy','request','guided','asymmetric'])&&state.version===1&&
      (!Object.hasOwn(state,'asymmetric')||(state.asymmetric===true&&state.strategy==='pack'))&&
      state.strategy===s.strategy&&state.request===source.request&&typeof state.guided==='boolean','恢复参数无效或策略不匹配');
  }
  const sticks=imported?null:new Set(source.tree.edges.map(edgeKey));
  if(sticks){
    // Explicit stack requests preserve inactive packing overrides for later
    // editing. The engine only resolves a start branch for auto and pack.
    const start=source.request==='stack'?undefined:source.options?.['packing.start_stick_name'];
    check(start===undefined||typeof start==='string'&&sticks.has(start),'布局起始分支与求解来源不匹配');
    checkOperationSource(s.operationKey,source.tree,sticks);
  }
  checkResultMesh(s.base,sticks,paperWidth);
  if(s.contours!==undefined){
    // Contour endpoints always index the original base, even if shaping
    // changed its topology. Heights are signed grid values, not millimetres.
    check(!imported&&Array.isArray(s.contours)&&s.contours.length,'等高线缺失或没有对应的原始基形');
    const count=s.base.xy.length;
    for(const [i,line] of s.contours.entries()){
      check(Array.isArray(line)&&line.length===3&&index(line[0])&&line[0]<count&&
        index(line[1])&&line[1]<count&&line[0]!==line[1]&&finite(line[2]),
        '第 '+(i+1)+' 条等高线的基形顶点或高度无效');
    }
  }
  checkLayoutRecords(s.seams,'seams',sticks,s.base.grid,s.state!==undefined);
  checkLayoutRecords(s.moves,'moves',sticks,s.base.grid,s.state!==undefined);
  if(s.shaped!==undefined)checkResultMesh(s.shaped,sticks,paperWidth);
  if(manual===undefined)return;
  check(fields(manual,['source','lines','mesh','issue'])&&source.current&&
    (manual.source==='base'||(manual.source==='shaped'&&s.shaped&&s.operationKey===operationKey(operations,options))),
    '手改图引用了缺失或过期的来源');
  check(Array.isArray(manual.lines)&&manual.lines.every(isLine),'手改线段或折角无效');
  if(manual.issue!==undefined)check(typeof manual.issue==='string'&&manual.issue.trim()&&manual.mesh===undefined,
    '手改失败时不能沿用旧姿态');
  if(manual.mesh!==undefined){
    checkResultMesh(manual.mesh,sticks,paperWidth);
    check(matchesManualLines(manual.mesh,manual.lines),'手改线段与姿态网格不匹配');
  }else checkManualLines(manual.lines);
}

/** validateBaseDesign has already checked standard box node/edge fields and
 * connectivity. Check the one-to-one extension maps before projecting them. */
export function validateCoExtension(value:unknown,base:BoxTree,topology:TopologyCheck):asserts value is CoExtension {
  check(fields(value,['version','root','nextId','z','width','paperWidth','strategy','options','operations','solution','manual'])&&
    value.version===1,'扩展结构或版本不支持');
  const {root,nextId,z,width,paperWidth,strategy:request,operations,options}=value;
  if(options!==undefined)validateOptions(options);
  // Same millimetre range as validateDocHeader in core/projectValidation.mjs.
  check(positive(paperWidth)&&paperWidth<=1_000_000,'纸宽须大于 0 且不超过 1,000,000 毫米');
  check(strategy(request),'布局策略无效');
  check(finite(nextId)&&Number.isSafeInteger(nextId)&&nextId>=0&&nextId<=0x100000000&&
    base.nodes.every(n=>n.id<nextId),'下一节点编号无效');
  check(root===null||index(root),'根节点编号无效');
  check(root===null?!base.nodes.length:base.nodes.some(n=>n.id===root),'根节点不存在');
  check(numberMap(z,base.nodes.length),'节点高度记录不完整');
  check(numberMap(width,base.edges.length),'分支宽度记录不完整');
  for(const n of base.nodes)check(Object.hasOwn(z,n.id),'节点 #'+n.id+' 高度无效');
  for(const e of base.edges){
    const key=stickId(e.n1,e.n2);
    check(Object.hasOwn(width,key)&&positive(width[key]),'分支 '+key+' 宽度无效');
  }
  check(Array.isArray(operations)&&operations.every((op:unknown)=>isOperation(op,nextId)),'整形操作参数或目标无效');
  check(new Set(operations.map((op:CoOperation)=>op.id)).size===operations.length,'整形操作编号重复');
  checkResults(value,{tree:projectTree(base,{root,nextId,z,width}),strategy:request,operations,paperWidth,options},topology);
}
