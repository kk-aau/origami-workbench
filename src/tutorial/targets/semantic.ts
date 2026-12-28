import type {Fields,TargetRef} from '../contracts';
export const semanticRoles=['control','menu-item','parameter','container','list-item'] as const;
export type SemanticRole=typeof semanticRoles[number];
export interface SemanticSpec {anchor:string;role:SemanticRole;label:string;itemKey?:string}
export function validSemantic(l:Fields){
  return l.locatorVersion===2&&l.windowRole==='workbench'&&semanticRoles.some(r=>r===l.role)&&
    typeof l.anchor==='string'&&/^[a-z][a-zA-Z0-9_.:-]{1,127}$/.test(l.anchor)&&
    (l.itemKey===undefined||typeof l.itemKey==='string'&&l.itemKey.length>0&&l.itemKey.length<=256)&&
    (l.role!=='list-item'||typeof l.itemKey==='string')&&
    Object.keys(l).every(k=>['locatorVersion','windowRole','anchor','role','itemKey'].includes(k));
}
export function semanticLocator(spec:SemanticSpec):Fields{
  return {locatorVersion:2,windowRole:'workbench',anchor:spec.anchor,role:spec.role,...spec.itemKey===undefined?{}:{itemKey:spec.itemKey}};
}
export const activationAllowed=(ref:TargetRef)=>ref.locator.locatorVersion!==2||ref.locator.role==='control'||ref.locator.role==='menu-item';
export function compatibleUI(type:string,ref:TargetRef){
  if(ref.kind==='region'&&ref.locator.shape==='guide-point')return type==='core.mouseGuide';
  if(ref.kind!=='ui'||ref.locator.locatorVersion!==2)return true;
  if(type==='core.clickCheck')return activationAllowed(ref);
  if(type==='core.toolState')return activationAllowed(ref)&&['edit.tool.line','edit.tool.select','edit.rail.select','command.execute.line','command.execute.select'].includes(String(ref.locator.anchor));
  return true;
}
