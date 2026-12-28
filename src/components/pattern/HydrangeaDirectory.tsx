import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {relationNames,unitGroups,visibleRows,type UnitRow} from '../../app/hydrangeaTree';
import {categoryAncestors,categoryKey,categoryPaths} from '../../app/hydrangeaCategories';
import {publicReference,referenceLabel,referenceKeywords,type HydrangeaReference} from '../../app/hydrangeaReferences';
import './HydrangeaDirectory.css';
import type {HydrangeaCatalog,HydrangeaLibraryKind,HydrangeaUnit} from '../../app/hydrangeaLibrary';
import {UnitThumbnail} from './HydrangeaPreview';

interface Props {
  kind:HydrangeaLibraryKind;
  rows:UnitRow[];
  catalog:HydrangeaCatalog;
  selected?:HydrangeaUnit;
  selectedReference?:string;
  onReference?:(item:HydrangeaReference)=>void;
  parent?:HydrangeaUnit;
  busy:boolean;
  dirty:boolean;
  search:string;
  filter:(text:string)=>void;
  onChoose:(unit:HydrangeaUnit)=>void;
  onCreate:(category?:string)=>void;
  onChild:()=>void;
  onCategory:(previous?:string,parentKey?:string)=>void;
}
interface DirectoryNode {
  title:string;
  parts:string[];
  shown:UnitRow[];
  total:number;
  count:number;
  pending:string[];
  pendingTotal:number;
  pendingCount:number;
  children:DirectoryNode[];
  expanded:boolean;
  matched:boolean;
}
const nameOf=(category:string)=>category||'未分类';
const relationOf=(unit:HydrangeaUnit)=>unit.relation?relationNames[unit.relation]:unit.parentId?'未标注':'';
function toggle(items:Set<string>,id:string){
  const next=new Set(items);
  if(!next.delete(id))next.add(id);
  return next;
}
function Arrow(){
  return <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>;
}
function details(unit:HydrangeaUnit,category:string){
  if(unit.work)return [unit.work.author,unit.work.units.length?unit.work.units.length+' 种单元':'',
    unit.family!==category&&unit.family].filter(Boolean).join(' · ')||unit.cp.segments.length+' 条线段';
  return [unit.family!==category&&unit.family,unit.depth===null?'':unit.depth+' 层',
    {front:'正面',back:'背面',both:'双面'}[unit.side]].filter(Boolean).join(' · ');
}

export default function HydrangeaDirectory({kind,rows,catalog,selected,selectedReference,onReference,parent,busy,dirty,search,filter,onChoose,onCreate,onChild,onCategory}:Props){
  const {categories}=catalog;
  const works=kind==='work',noun=works?'作品':'单元';
  const [closedGroups,setClosedGroups]=useState(new Set<string>());
  const [closedUnits,setClosedUnits]=useState(new Set<string>());
  const container=useRef<HTMLDivElement>(null);
  const match=search.trim().toLocaleLowerCase();
  const slots=useMemo(()=>{
    const byCategory=new Map<string,string[]>();
    const linked=new Set(rows.map(row=>row.unit.referenceId));
    for(const {referenceId,category} of catalog.referenceSlots??[]){
      if(linked.has(referenceId))continue;
      const ids=byCategory.get(category)??[];
      ids.push(referenceId);
      byCategory.set(category,ids);
    }
    return byCategory;
  },[catalog.referenceSlots,rows]);
  const groups=useMemo(()=>unitGroups([...categories,...slots.keys()],rows),[categories,slots,rows]);
  const visible=useMemo(()=>{
    // Attach after indexing so an imported child can precede its parent.
    const paths=new Map(categoryPaths(catalog).map(parts=>[categoryKey(parts),parts]));
    const nodes=new Map<string,DirectoryNode>();
    for(const {title,rows} of groups){
      const parts=paths.get(title)??[nameOf(title)];
      const titleMatch=!!match&&nameOf(title).toLocaleLowerCase().includes(match);
      const shown=titleMatch?rows:visibleRows(rows,closedUnits,match?u=>
        [u.name,u.family,details(u,title),relationOf(u),u.notes,u.work?.units.map(item=>item.name).join(' '),
          u.referenceId,...referenceKeywords(publicReference(u.referenceId))]
          .join(' ').toLocaleLowerCase().includes(match):undefined);
      const ids=slots.get(title)??[];
      const pending=!match||titleMatch?ids:ids.filter(id=>
        [id,'待补 CP',...referenceKeywords(publicReference(id))].join(' ').toLocaleLowerCase().includes(match));
      nodes.set(title,{title,parts,shown,total:rows.length,count:shown.length,children:[],
        pending,pendingTotal:ids.length,pendingCount:pending.length,
        expanded:!!match||!closedGroups.has(title),matched:!match||titleMatch||!!shown.length||!!pending.length});
    }
    const roots:DirectoryNode[]=[];
    for(const node of nodes.values()){
      const owner=node.parts.length>1?nodes.get(categoryKey(node.parts.slice(0,-1))):undefined;
      (owner?.children??roots).push(node);
    }
    function include(node:DirectoryNode){
      node.children=node.children.filter(include);
      for(const child of node.children){
        node.total+=child.total;
        node.count+=child.count;
        node.pendingTotal+=child.pendingTotal;
        node.pendingCount+=child.pendingCount;
      }
      return node.matched||!!node.children.length;
    }
    return roots.filter(include);
  },[catalog,groups,slots,closedGroups,closedUnits,match]);
  const someClosed=groups.some(g=>closedGroups.has(g.title))||rows.some(r=>r.children&&closedUnits.has(r.unit.id));

  // A newly stored unit may be inside a collapsed branch. Search, on the
  // other hand, is transient and must leave the user's previous folds alone.
  const referenceCategory=selectedReference?catalog.referenceSlots?.find(slot=>slot.referenceId===selectedReference)?.category:undefined;
  useLayoutEffect(()=>{
    if(!selectedReference&&(!selected||match))return;
    const byId=new Map(rows.map(row=>[row.unit.id,row]));
    const category=selectedReference?referenceCategory
      :selected&&byId.get(selected.id)?.category;
    if(category===undefined)return;
    setClosedGroups(old=>{
      const next=new Set(old);
      for(const key of categoryAncestors(catalog,category))next.delete(key);
      return next.size===old.size?old:next;
    });
    setClosedUnits(old=>{
      if(!old.size)return old;
      const next=new Set(old);
      for(let id=selected?.parentId;id;id=byId.get(id)?.unit.parentId)next.delete(id);
      return next.size===old.size?old:next;
    });
    const handle=requestAnimationFrame(()=>container.current?.querySelector(':is([data-unit-id],[data-work-id],[data-hy-pending])[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'}));
    return ()=>cancelAnimationFrame(handle);
  },[selected,selectedReference,referenceCategory]);
  const previousCategories=useRef(categories);
  useLayoutEffect(()=>{
    const previous=previousCategories.current;
    previousCategories.current=categories;
    if(categories===previous)return;
    const existing=new Set(previous);
    const fresh=categories.find(title=>!existing.has(title));
    setClosedGroups(old=>{
      const keep=new Set(categories);
      if(fresh)for(const key of categoryAncestors(catalog,fresh))keep.delete(key);
      return new Set([...old].filter(key=>!key||keep.has(key)));
    });
    if(fresh&&categories.length>previous.length&&!rows.some(row=>row.category===fresh)){
      const handle=requestAnimationFrame(()=>{
        const headers=container.current?.querySelectorAll<HTMLElement>('[data-hy-category]');
        Array.from(headers??[]).find(el=>el.dataset.hyCategory===fresh)?.scrollIntoView({block:'nearest'});
      });
      return ()=>cancelAnimationFrame(handle);
    }
  },[categories]);

  function renderCategory({title,parts,expanded,shown,total,count,pending,pendingTotal,pendingCount,children}:DirectoryNode):React.ReactElement{
    const depth=parts.length-1;
    const addLabel='在'+title+'下新建子分类';
    return <div key={title} role="listitem" data-hy-category={title} data-category-depth={depth}
        style={{marginInlineStart:depth&&depth<=4?9:0}}>
        <div className="hy-category">
          <button className="hy-toggle" aria-label={(expanded?'收起分类 ':'展开分类 ')+nameOf(title)}
            aria-expanded={expanded} title={nameOf(title)+' · 共 '+total+(works?' 件作品':' 个单元')+(pendingTotal?' · 待补 CP '+pendingTotal:'')} disabled={!!match}
            onClick={()=>setClosedGroups(old=>toggle(old,title))}>
            <Arrow/><strong>{parts[depth]}</strong><span>{match?count+' / ':''}{total}
              {pendingTotal>0&&<small>待补 {match?pendingCount+'/':''}{pendingTotal}</small>}
            </span>
          </button>
          <button title={'在此分类新建'+noun} aria-label={'在'+nameOf(title)+'中新建'+noun} disabled={busy}
            onClick={()=>onCreate(title)}>
            <svg viewBox="0 0 16 16" width="15" height="15" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden="true"><path d="M2 8h12M8 2v12"/></svg>
          </button>
          {title&&<button title={addLabel} aria-label={addLabel} disabled={busy} onClick={()=>onCategory(undefined,title)}>
            <svg viewBox="0 0 16 16" width="16" height="16" stroke="currentColor" fill="none" strokeWidth="1.4" aria-hidden="true">
              <path d="M1.5 13V3h5l2 2h6v8zM8 6.5v5M5.5 9h5"/>
            </svg>
          </button>}
          {title&&<button aria-label={'管理分类 '+title} title={dirty?'请先保存或撤销修改':'修改标题或删除分类'} disabled={busy||dirty} onClick={()=>onCategory(title)}>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="3" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="13" cy="8" r="1.3"/></svg>
          </button>}
        </div>
        {expanded&&!total&&!pendingTotal&&!children.length&&<p className="hy-empty-category">点标题旁的加号录入{noun}</p>}
        {expanded&&<div role="list" aria-label={nameOf(title)}>
          {shown.map(({unit:item,level,indent,children,parentName})=><div key={item.id} className="hy-branch" role="listitem"
            style={{marginInlineStart:indent*16}} data-level={level} data-indent={indent}
            data-relation={item.relation} data-parent={item.id===parent?.id||undefined}>
            {children>0?<button className="hy-toggle" type="button" aria-expanded={!!match||!closedUnits.has(item.id)}
              aria-label={(match||!closedUnits.has(item.id)?'收起 ':'展开 ')+item.name} disabled={!!match}
              title={match?'搜索时自动显示匹配路径':children+' 个直接下级'} onClick={()=>setClosedUnits(old=>toggle(old,item.id))}>
              <Arrow/>
            </button>:!works&&<span className="hy-leaf" aria-hidden="true"/>}
            <button data-unit-id={works?undefined:item.id} data-work-id={works?item.id:undefined} aria-pressed={!selectedReference&&item.id===selected?.id} disabled={busy}
              title={item.name+' · '+details(item,title)+(parentName?'\n'+relationOf(item)+' · 源自「'+parentName+'」':'')}
              onClick={()=>{if(item.id!==selected?.id)onChoose(item);}}>
              <span className="hy-thumb"><UnitThumbnail doc={item.cp}/></span>
              <span className="hy-caption">
                <span className="hy-name"><strong>{item.name}</strong>
                  {parentName&&item.depth!==null&&<span>{item.depth} 层</span>}
                </span>
                {parentName?<small className="hy-lineage"><span>{relationOf(item)}</span><span>源自 {parentName}</span></small>
                  :<small>{details(item,title)}</small>}
              </span>
            </button>
          </div>)}
          {pending.map(id=>{
            const item=publicReference(id);
            const name=item?.name??'未知图录编号 '+id;
            return <div role="listitem" key={'pending:'+id}>
              <button type="button" data-hy-pending={id} aria-pressed={selectedReference===id}
                title={[name,item?.original,'待补 CP'].filter(Boolean).join(' · ')}
                disabled={busy||!item||!onReference} onClick={()=>item&&onReference?.(item)}>
                <strong>{name}</strong>
                <small>{item&&referenceLabel(item)+' · '}待补 CP</small>
              </button>
            </div>;
          })}
          {children.map(renderCategory)}
        </div>}
      </div>;
  }

  return <>
    <div className="hy-row"><strong>{noun}目录 · {rows.length}
      {!!slots.size&&<small className="hy-pending-total">待补 {Array.from(slots.values()).reduce((count,ids)=>count+ids.length,0)}</small>}
    </strong>
      <button disabled={busy||!!match||!groups.length} onClick={()=>{
        setClosedGroups(someClosed?new Set():new Set(groups.map(g=>g.title)));
        setClosedUnits(new Set());
      }}>{someClosed?'全部展开':'全部收起'}</button>
    </div>
    <div className={works?'hy-new hy-work-new':'hy-new'}>
      <button disabled={busy} onClick={()=>onCategory()}>新建分类</button>
      <button disabled={busy} onClick={()=>onCreate()}>新建{noun}</button>
      {!works&&<button disabled={busy||!selected} aria-haspopup="dialog" title={selected?'基于「'+selected.name+'」局部整形或扩充结构':'先选择一个已保存的单元'}
        onClick={onChild}>添加下级</button>}
    </div>
    <input type="search" aria-label={'搜索'+noun} placeholder={works?'搜索作品、作者或所用单元':'搜索单元、分类或关系'} value={search} onChange={e=>filter(e.target.value)}/>
    <div className="hy-items" ref={container} aria-label={noun+'目录'} role="list">
      {visible.map(renderCategory)}
      {!busy&&!visible.length&&<p>{match?'没有匹配的分类或'+noun+'。':'可以先建分类，也可以直接录入'+noun+'。'}</p>}
    </div>
  </>;
}
