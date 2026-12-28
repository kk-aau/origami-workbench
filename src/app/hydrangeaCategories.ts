import type {HydrangeaCatalog,HydrangeaUnit} from './hydrangeaLibrary';

export function categoryName(value:string):string {
  if(typeof value!=='string'||!value.trim()||value.trim().length>80||/\p{Cc}/u.test(value))
    throw Error('分类标题不能为空、包含控制字符或超过 80 字。');
  if(value.trim()==='未分类') throw Error('“未分类”是保留名称，请换一个分类标题。');
  return value.trim();
}

// Legacy titles may themselves contain the separator. Only explicit segments define ancestry.
export function categoryKey(parts:readonly string[]){return parts.join(' › ');}
export function categoryPaths(catalog:HydrangeaCatalog):string[][] {
  return catalog.categoryPaths?.map(parts=>[...parts])??catalog.categories.map(title=>[title]);
}
function same(a:string[],b:string[]){return a.length===b.length&&startsWith(a,b);}
function startsWith(path:string[],prefix:string[]){return prefix.every((part,i)=>path[i]===part);}
function location(catalog:HydrangeaCatalog,key:string){
  const index=catalog.categories.indexOf(key);
  if(index<0) throw Error('分类已被改名或删除，请刷新后重试。');
  return catalog.categoryPaths?.[index]??[key];
}
function prefixes(path:string[]){return path.map((_,i)=>path.slice(0,i+1));}
export function categoryAncestors(catalog:HydrangeaCatalog,key:string):string[]{
  return key?prefixes(location(catalog,key)).map(categoryKey):[];
}

export function validReferenceId(id:unknown):id is string {
  return typeof id==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(id);
}

export function catalogFromPaths(entries:HydrangeaUnit[],paths:string[][],slots:HydrangeaCatalog['referenceSlots']=[],
  joins?:HydrangeaCatalog['joins']):HydrangeaCatalog {
  const categories=paths.map(categoryKey);
  const known=new Map(paths.map((path,i)=>[categories[i],path]));
  if(known.size!==paths.length) throw Error('分类标题重复或路径冲突。');
  for(const path of paths){
    if(!Array.isArray(path)||!path.length||path.some(part=>categoryName(part)!==part)) throw Error('分类路径无效。');
    if(path.length>1){
      const parent=path.slice(0,-1);
      const found=known.get(categoryKey(parent));
      if(!found||!same(parent,found)) throw Error('分类路径缺少上级或路径冲突。');
    }
  }
  if(!Array.isArray(slots)) throw Error('图录分类列表无效。');
  const ids=new Set<string>();
  const referenceSlots=slots.map(slot=>{
    if(!slot||!validReferenceId(slot.referenceId)||ids.has(slot.referenceId)) throw Error('图录编号无效或重复。');
    if(slot.category!==''&&!known.has(slot.category)) throw Error('图录分类不存在。');
    ids.add(slot.referenceId);
    return {referenceId:slot.referenceId,category:slot.category};
  });
  return {entries,categories,...(referenceSlots.length?{referenceSlots}:{}),...(paths.some(path=>path.length>1)?{categoryPaths:paths}:{}),
    ...(joins?.length?{joins}:{})};
}
export function categorySubset(catalog:HydrangeaCatalog,entries:HydrangeaUnit[]):HydrangeaCatalog {
  const keys=new Set(entries.flatMap(entry=>categoryAncestors(catalog,entry.category??'')));
  return catalogFromPaths(entries,categoryPaths(catalog).filter(path=>keys.has(categoryKey(path))));
}

export function appendPaths(catalog:HydrangeaCatalog,additions:string[][]){
  const known=new Map(categoryPaths(catalog).map(path=>[categoryKey(path),path]));
  for(const path of additions){
    const key=categoryKey(path),old=known.get(key);
    if(old&&!same(old,path)) throw Error('分类路径与已有标题冲突。');
    known.set(key,path);
  }
  return known.size===catalog.categories.length?catalog:catalogFromPaths(catalog.entries,[...known.values()],catalog.referenceSlots,catalog.joins);
}
export function ensurePath(catalog:HydrangeaCatalog,parts:string[]){
  if(!Array.isArray(parts)||!parts.length) throw Error('分类路径不能为空。');
  return appendPaths(catalog,prefixes(parts.map(categoryName)));
}
export function addCategory(catalog:HydrangeaCatalog,name:string,parent?:string){
  const path=[...(parent===undefined?[]:location(catalog,parent)),categoryName(name)];
  return catalogFromPaths(catalog.entries,[...categoryPaths(catalog),path],catalog.referenceSlots,catalog.joins);
}

type Change={rename:string;move?:string|undefined}|{move:string|undefined}|{remove:true};
export function editCategory(catalog:HydrangeaCatalog,key:string,change:Change){
  const old=location(catalog,key);
  let parent=old.slice(0,-1);
  if('move' in change){
    const target=change.move===undefined?[]:location(catalog,change.move);
    if(startsWith(target,old)) throw Error('不能移动到自身或下级分类。');
    parent=target;
  }
  const replacement='remove' in change?parent:[...parent,'rename' in change?categoryName(change.rename):old[old.length-1]];
  if(same(old,replacement)) return catalog;
  const moved=new Map<string,string>();
  const paths=categoryPaths(catalog).flatMap(path=>{
    if(!startsWith(path,old)) return [path];
    const next=[...replacement,...path.slice(old.length)];
    moved.set(categoryKey(path),categoryKey(next));
    return 'remove' in change&&path.length===old.length?[]:[next];
  });
  const updated=new Date().toISOString();
  const entries=catalog.entries.map(unit=>{
    if(!unit.category||!moved.has(unit.category)) return unit;
    const {category,...rest}=unit,title=moved.get(category);
    return {...rest,...(title?{category:title}:{}),revision:unit.revision+1,updated};
  });
  const slots=catalog.referenceSlots?.map(slot=>({...slot,category:moved.get(slot.category)??slot.category}));
  return catalogFromPaths(entries,paths,slots,catalog.joins);
}
