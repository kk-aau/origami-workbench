import type {Condition} from '../contracts';

// Shared by draft editing and subflow expansion. These traversals must not
// load the command registry (which in turn compiles subflows).
export function conditionIds(c:Condition):string[]{
  return c.op==='leaf'?[c.moduleId]:c.children.flatMap(conditionIds);
}
export function mapCondition(c:Condition,map:(id:string)=>string):Condition{
  return c.op==='leaf'?{...c,moduleId:map(c.moduleId)}:{...c,children:c.children.map(n=>mapCondition(n,map))};
}
