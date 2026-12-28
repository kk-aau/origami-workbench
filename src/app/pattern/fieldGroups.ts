import type {Mesh,PatternDocument,Variable} from './model';
import {dependencies,evaluateScalar,evaluateVariables} from './expressions';
import {compileDesign,faceId,readFaceRule,setFaceRules} from './fieldCommands';
import {createVariable,updateVariable} from './nodeCommands';

export type GroupKey='angle'|'scale';
export interface GroupSpec {
  key:GroupKey;
  mode:'same'|'alternate'|'mirror'|'series';
  start?:number;
  step?:number;
  name?:string;
}

function ring(mesh:Mesh,index:number){
  const face=mesh.faces[index];
  if(!Number.isInteger(index)||!face||face.length<3||new Set(face).size!==face.length)
    throw Error('母面已失效或轮廓不完整，请重新选择。');
  return face;
}

export function sourceFaces(mesh:Mesh,seed:number):number[]{
  ring(mesh,seed);
  const source=mesh.sourceIds[seed];
  if(!source||mesh.sourceIds.length!==mesh.faces.length)throw Error('母面缺少来源，请刷新母网。');
  return [seed,...mesh.faces.flatMap((_,i)=>i!==seed&&mesh.sourceIds[i]===source?[i]:[])];
}

// Keep the order of sides and signed turns. Normalizing the winding preserves
// reentrant corners in a reflected polygon. Side lengths alone miss shears.
function shape(mesh:Mesh,face:number[]){
  const points=face.map(i=>mesh.vertices[i]);
  if(points.some(p=>!p||!p.every(Number.isFinite)))throw Error('母面有缺失或无效的顶点。');
  const [x0,y0]=points[0];
  let area=0;
  const edges=points.map(([x,y],i)=>{
    const [u,v]=points[(i+1)%points.length];
    area+=(x-x0)*(v-y0)-(y-y0)*(u-x0);
    const length=Math.hypot(u-x,v-y);
    if(!(length>0&&Number.isFinite(length)))throw Error('母面有零长边或无效边。');
    return {x:(u-x)/length,y:(v-y)/length,length};
  });
  if(!area||!Number.isFinite(area))throw Error('母面面积退化，无法比较形状。');
  const longest=Math.max(...edges.map(e=>e.length));
  return edges.map(({x,y,length},i)=>{
    const next=edges[(i+1)%edges.length];
    return {length:length/longest,cos:x*next.x+y*next.y,sin:Math.sign(area)*(x*next.y-y*next.x)};
  });
}

function matches(a:ReturnType<typeof shape>,b:ReturnType<typeof shape>){
  return b.some((_,start)=>a.every((u,i)=>{
    const v=b[(start+i)%b.length];
    return Math.abs(u.length-v.length)<=1e-8*Math.max(u.length,v.length)&&
      Math.hypot(u.cos-v.cos,u.sin-v.sin)<=1e-8;
  }));
}

export function similarFaces(mesh:Mesh,seed:number):number[]{
  const ref=shape(mesh,ring(mesh,seed)),indices=[seed];
  for(const [i,face] of mesh.faces.entries()){
    if(i===seed||face.length!==ref.length)continue;
    if(matches(ref,shape(mesh,face))||matches(ref,shape(mesh,[...face].reverse())))indices.push(i);
  }
  return indices;
}

function nextName(doc:PatternDocument,key:GroupKey){
  const prefix=key==='angle'?'联动角度':'联动缩放';
  const used=new Set(doc.variables.map(v=>v.name));
  let i=1;
  while(used.has(prefix+i))i++;
  return prefix+i;
}

function checked(doc:PatternDocument,mesh:Mesh){
  const values=evaluateVariables(doc.variables);
  compileDesign(doc,mesh,value=>evaluateScalar(value,values));
  return doc;
}

/** One ordinary variable and one expression per member. No persisted
 * selection or parallel group state. setFaceRules clones every selected rule. */
export function createFaceGroup(doc:PatternDocument,mesh:Mesh,indices:number[],spec:GroupSpec):PatternDocument{
  if(doc.fold.method!=='local')throw Error('请先选择局部扭转。');
  if(indices.length<2||new Set(indices).size!==indices.length)throw Error('请明确选择至少两个不同的母面，不能重复选择。');
  const {key,mode,step}=spec;
  if(!['angle','scale'].includes(key)||!['same','mirror','alternate','series'].includes(mode))
    throw Error('请选择有效的联动参数与方式。');
  if(key==='scale'&&(mode==='mirror'||mode==='alternate'))throw Error('缩放仅支持统一或按比例递推。');
  if(mode==='series'&&(step===undefined||!Number.isFinite(step)||key==='scale'&&step<=0))
    throw Error(key==='scale'?'递推公比须为正有限数。':'递推步角须为有限数。');
  for(const i of indices){
    ring(mesh,i);
    if(typeof readFaceRule(doc,mesh,i)[key]==='string')
      throw Error(`母面 ${i+1} 的${key==='angle'?'角度':'缩放'}已有公式，请先解除该项或调整选区。`);
  }
  const name=spec.name??nextName(doc,key);
  const first=readFaceRule(doc,mesh,indices[0])[key]??doc.fold[key];
  const value=spec.start??evaluateScalar(first,evaluateVariables(doc.variables));
  if(!Number.isFinite(value))throw Error('联动起始值须为有限数。');
  const base=createVariable(doc,{name,value});
  const next=setFaceRules(base,mesh,indices,{[key]:name},mode==='alternate'?'alternate':'same');
  if(mode==='mirror'||mode==='series'){
    for(let i=1;i<indices.length;i++){
      const rule=next.fold.design!.faces[faceId(mesh,indices[i])];
      rule[key]=mode==='mirror'?'-('+name+')':
        key==='angle'?`${name}+(${step})*${i}`:`${name}*(${step})^${i}`;
    }
  }
  return checked(next,mesh);
}

// Only invert the expressions this tool creates. Handwritten expressions
// retain all graph semantics without guessing a valid slider interval.
function domain(variable:Variable,key:GroupKey,formulas:string[]){
  let min=variable.min??-Infinity,max=variable.max??Infinity;
  const [lo,hi]=key==='angle'?[-80,80]:[.1,.85];
  for(const expression of formulas){
    let offset=0,factor=1;
    if(expression==='-('+variable.name+')')factor=-1;
    else if(expression!==variable.name){
      if(!expression.startsWith(variable.name))return;
      const suffix=expression.slice(variable.name.length);
      const m=(key==='angle'?/^\+\(([^()]+)\)\*(\d+)$/:/^\*\(([^()]+)\)\^(\d+)$/).exec(suffix);
      if(!m||!Number.isFinite(Number(m[1]))||!Number.isSafeInteger(Number(m[2])))return;
      if(key==='angle')offset=Number(m[1])*Number(m[2]);
      else factor=Number(m[1])**Number(m[2]);
    }
    if(!factor||!Number.isFinite(factor)||!Number.isFinite(offset))return;
    const a=(lo-offset)/factor,b=(hi-offset)/factor;
    min=Math.max(min,Math.min(a,b));
    max=Math.min(max,Math.max(a,b));
  }
  if(min<=max&&Number.isFinite(min)&&Number.isFinite(max))return {min,max};
}

export interface SharedFaceGroup {
  name:string;
  value:number;
  indices:number[];
  readonly:boolean;
  min?:number;
  max?:number;
}

export function sharedFaceGroup(doc:PatternDocument,mesh:Mesh,index:number,key:GroupKey):SharedFaceGroup|undefined{
  if(doc.fold.method!=='local')return;
  try{
    const expression=readFaceRule(doc,mesh,index)[key];
    if(typeof expression!=='string')return;
    const deps=dependencies(expression);
    if(deps.length!==1)return;
    const name=deps[0],variable=doc.variables.find(v=>v.name===name);
    if(!variable)return;
    const indices:number[]=[],formulas:string[]=[];
    for(let i=0;i<mesh.faces.length;i++){
      const formula=readFaceRule(doc,mesh,i)[key];
      if(typeof formula==='string'&&dependencies(formula).includes(name)){
        indices.push(i);formulas.push(formula);
      }
    }
    if(indices.length<2)return;
    const value=evaluateVariables(doc.variables)[name];
    return {name,value,indices,readonly:typeof variable.value!=='number',...domain(variable,key,formulas)};
  }catch{
    // A preview may have lost its selected face or have unresolved variables.
    return;
  }
}

export function updateFaceGroup(doc:PatternDocument,mesh:Mesh,index:number,key:GroupKey,value:number):PatternDocument{
  const group=sharedFaceGroup(doc,mesh,index,key);
  if(!group)throw Error('该母面没有可唯一识别的共享参数，请检查节点连线。');
  if(group.readonly)throw Error('共享参数由公式驱动，请在节点中修改上游变量。');
  if(!Number.isFinite(value))throw Error('共享参数须为有限数。');
  const variable=doc.variables.find(v=>v.name===group.name)!;
  return checked(updateVariable(doc,{...variable,value}),mesh);
}
