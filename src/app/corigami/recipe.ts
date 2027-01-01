import {edgeKey, type CoMesh, type CoOperation, type CoSelection, type CoTool, type CoTree} from './protocol';

export const shapingTools = {
  bend:    {name:'弯折', at:0.25, angle:45},
  narrow:  {name:'收窄', at:0, angle:45},
  crimp:   {name:'压褶', at:0.3, angle:35},
  reverse: {name:'反折', at:0.35, angle:60},
  pleat:   {name:'内褶', at:0.5, angle:90},
  curve:   {name:'弧弯', at:1/3, angle:75},
  pose:    {name:'自动姿态', at:0, angle:0},
} satisfies Record<CoTool,{name:string;at:number;angle:number}>;

export function createOperation(kind:CoTool,target='',operations:CoOperation[]=[]):CoOperation {
  const {at,angle}=shapingTools[kind];
  const ids=new Set(operations.map(op=>op.id));
  let n=operations.length+1;
  while(ids.has('op'+n)) n++;
  return {id:'op'+n,kind,target:kind==='pose'?'':target,at,angle,enabled:true};
}

/** Pose resets the upstream state. Keep all manual steps after it, including disabled ones. */
export function withPose(operations:CoOperation[]):CoOperation[] {
  const pose=operations.find(op=>op.kind==='pose'&&op.enabled)
    ??operations.find(op=>op.kind==='pose')??createOperation('pose','',operations);
  return [{...pose,enabled:true},...operations.filter(op=>op!==pose)];
}

/** A missing or ambiguous reference must never fall through to another branch. */
export function selectedStick(tree:CoTree,selection:CoSelection,mesh?:CoMesh):string|undefined {
  const {stick,region,face,edge,node}=selection;
  const existing=(id?:string)=>id&&tree.edges.some(e=>edgeKey(e)===id)?id:undefined;
  const regionStick=(index?:number|null)=>{
    const area=index==null?undefined:mesh?.regions[index];
    return area&&area.kind!=='reserved'&&area.sticks.length===1?area.sticks[0]:undefined;
  };
  if(stick!==undefined) return existing(stick);
  if(region!==undefined) return existing(regionStick(region));
  if(face!==undefined) return existing(regionStick(mesh?.faceRegions[face]));
  if(edge!==undefined) {
    if(!mesh?.edges[edge]) return;
    const [a,b]=mesh.edges[edge];
    const adjacent=new Set<string|undefined>();
    mesh.faces.forEach((vertices,i)=>{
      const at=vertices.indexOf(a),n=vertices.length;
      if(at>=0&&(vertices[(at+1)%n]===b||vertices[(at+n-1)%n]===b))
        adjacent.add(regionStick(mesh.faceRegions[i]));
    });
    return adjacent.size===1?existing([...adjacent][0]):undefined;
  }
  if(node!==undefined) {
    const adjacent=tree.edges.filter(edge=>edge.n1===node||edge.n2===node);
    if(adjacent.length===1) return edgeKey(adjacent[0]);
  }
}

export function operationError({kind,at,angle}:Pick<CoOperation,'kind'|'at'|'angle'>):string {
  if(kind==='pose') return '';
  const inclusive=kind==='curve'||kind==='pleat';
  if(!Number.isFinite(at)||at<0||at>1||(!inclusive&&at===1)||(kind==='crimp'&&at===0))
    return kind==='crimp'?'位置须大于 0% 且小于 100%。':inclusive?'位置范围为 0% 至 100%。':'位置须从 0% 起且小于 100%。';
  if(!Number.isFinite(angle)||angle===0||Math.abs(angle)>180||(!inclusive&&Math.abs(angle)===180))
    return inclusive?'角度须非零，幅度不超过 180°。':'角度须非零，幅度小于 180°。';
  return '';
}

export type ManualTool=Exclude<CoTool,'pose'>;
export const segments=(at:number)=>2+Math.round(3*at);
export const percentage=(at:number)=>Number((at*100).toPrecision(14));
export function draftFor(kind:ManualTool,source:Pick<CoOperation,'at'|'angle'>=shapingTools[kind]){
  return {kind,position:String(kind==='curve'?segments(source.at):percentage(source.at)),angle:String(source.angle)};
}

/** Each preview starts from committed history. Never append to a previous preview. */
export function planOperation(value:CoOperation[],target:string,draft:ReturnType<typeof draftFor>,editId?:string){
  const {kind,position,angle}=draft;
  const previous=editId===undefined?undefined:value.find(op=>op.id===editId);
  if(editId!==undefined&&(!previous||previous.kind==='pose'))return {error:'原步骤已失效，请重新选择。'};
  if(!position.trim()||!angle.trim())return {error:'请填完整参数。'};
  const curve=kind==='curve';
  if(curve&&(!Number.isInteger(+position)||+position<2||+position>5))return {error:'分段数须为 2 至 5 的整数。'};
  // Editing only the angle must not quantize an imported depth or curve position.
  const at=previous?.kind===kind&&position===draftFor(kind,previous).position
    ?previous.at:curve?(Number(position)-2)/3:Number(position)/100;
  const params={kind,target,at,angle:Number(angle)};
  const error=operationError(params);
  if(error||!target)return {error};
  const op={...(previous??createOperation(kind,target,value)),...params};
  const operations=previous?value.map(item=>item===previous?op:item):[...value,op];
  const changed=!previous||previous.kind!==kind||previous.target!==target||previous.at!==at||previous.angle!==op.angle;
  return {error:'',op,operations,changed};
}

type Action='toggle'|'up'|'down'|'delete';
export function changeStep(operations:CoOperation[],index:number,action:Action):CoOperation[]|null {
  const op=operations[index];
  if(!op) return null;
  const next=operations.slice();
  if(action==='delete') next.splice(index,1);
  else if(action==='toggle') next[index]={...op,enabled:!op.enabled};
  else {
    const to=index+(action==='up'?-1:1);
    if(!next[to]) return null;
    [next[index],next[to]]=[next[to],op];
  }
  const first=next.find(item=>item.enabled);
  return next.some(item=>item.enabled&&item.kind==='pose'&&item!==first)?null:next;
}
