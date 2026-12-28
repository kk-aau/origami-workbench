import type {HydrangeaRelation,HydrangeaUnit} from './hydrangeaLibrary';

export interface UnitRow {
  unit:HydrangeaUnit;
  /** Ancestry determines visibility and valid moves, even for same-column variants. */
  level:number;
  indent:number;
  parentName?:string;
  children:number;
  category:string;
}
export interface UnitGroup {title:string;rows:UnitRow[]}

export const relationNames={shape:'局部整形',expand:'结构扩充'} as const;

/** Only a suggestion for a new draft. A saved layer count belongs to its author. */
export function childDepth(depth:number|null,relation:HydrangeaRelation):number|null{
  if(depth===null||relation==='shape')return depth;
  return depth<Number.MAX_SAFE_INTEGER?depth+1:null;
}

// The persisted list is ordered by last edit. A parent can follow its children.
// Traverse iteratively so even a very deep branch can be opened and moved.
export function unitRows(units:HydrangeaUnit[]):UnitRow[]{
  const families=new Map<string|undefined,HydrangeaUnit[]>();
  for(const unit of units){
    const siblings=families.get(unit.parentId)??[];
    siblings.push(unit);
    families.set(unit.parentId,siblings);
  }
  const rows:UnitRow[]=[],pending:{unit:HydrangeaUnit;parent?:UnitRow}[]=[];
  function queue(children:HydrangeaUnit[],parent?:UnitRow){
    for(let i=children.length-1;i>=0;i--)pending.push({unit:children[i],parent});
  }
  queue(families.get(undefined)??[]);
  while(pending.length){
    const {unit,parent}=pending.pop()!,children=families.get(unit.id)??[];
    const row:UnitRow={unit,children:children.length,category:parent?.category??unit.category??'',
      level:parent?parent.level+1:0,parentName:parent?.unit.name,
      // Unlabelled children keep the old layout until the author classifies them.
      indent:parent?parent.indent+(unit.relation==='shape'?0:1):0};
    rows.push(row);
    queue(children,row);
  }
  return rows;
}

/** Group only after walking the tree. A child's own series may differ from
 * the root's, but its category always follows the entire branch. */
export function unitGroups(categories:string[],rows:UnitRow[]):UnitGroup[]{
  const groups=new Map<string,UnitRow[]>(categories.map(title=>[title,[]]));
  for(const row of rows){
    const items=groups.get(row.category)??[];
    items.push(row);
    groups.set(row.category,items);
  }
  return Array.from(groups,([title,rows])=>({title,rows}));
}

export function parentChoices(rows:UnitRow[],current?:string){
  if(!current)return rows;
  const start=rows.findIndex(row=>row.unit.id===current);
  if(start<0)return rows;
  let end=start+1;
  while(end<rows.length&&rows[end].level>rows[start].level)end++;
  return rows.slice(0,start).concat(rows.slice(end));
}

export function visibleRows(rows:UnitRow[],collapsed:Set<string>,matches?:(unit:HydrangeaUnit)=>boolean){
  if(matches){
    const keep=new Set<string>();
    for(let i=rows.length-1;i>=0;i--){
      const {unit}=rows[i];
      if(!keep.has(unit.id)&&!matches(unit))continue;
      keep.add(unit.id);
      if(unit.parentId)keep.add(unit.parentId);
    }
    return rows.filter(({unit})=>keep.has(unit.id));
  }
  let hiddenBelow=Infinity;
  return rows.filter(({unit,level})=>{
    if(level>hiddenBelow)return false;
    hiddenBelow=collapsed.has(unit.id)?level:Infinity;
    return true;
  });
}
