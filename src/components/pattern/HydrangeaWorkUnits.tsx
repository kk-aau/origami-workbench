import {useEffect,useMemo,useRef,useState} from 'react';
import {HydrangeaLibrary,workUnitSnapshot,type HydrangeaUnit,type HydrangeaWorkUnit} from '../../app/hydrangeaLibrary';
import {relationNames,unitRows} from '../../app/hydrangeaTree';
import {publicReference,referenceKeywords} from '../../app/hydrangeaReferences';
import AppDialog from '../AppDialog';
import HydrangeaPreview,{UnitThumbnail} from './HydrangeaPreview';
import {useHydrangeaFold} from './useHydrangeaFold';
import './HydrangeaWorkUnits.css';

type Props={required?:ReadonlySet<string>;units:HydrangeaWorkUnit[];disabled:boolean;onChange:(next:HydrangeaWorkUnit[])=>void};

function details(unit:HydrangeaUnit,category=unit.category){
  return [category,unit.family!==category&&unit.family,unit.depth!==null&&unit.depth+' 层',
    unit.relation?relationNames[unit.relation]:unit.parentId?'关系未标注':'顶层单元',
    {front:'正面',back:'背面',both:'双面'}[unit.side]].filter(Boolean).join(' · ');
}

function snapshotDetails(unit:HydrangeaWorkUnit){
  const {source}=unit;
  const category=source?source.category:unit.category;
  const parent=source?'上级「'+source.parentName+'」第 '+source.parentRevision+' 版':
    unit.parentId?'上级未存档':'';
  return [details(unit,category||(unit.parentId&&!source?'分类未存档':'未分类')),parent].filter(Boolean).join(' · ');
}

export function Snapshot({unit,close}:{unit:HydrangeaWorkUnit;close:()=>void}){
  const [index,setIndex]=useState(0);
  const {fold}=useHydrangeaFold(unit.cp,unit.solutions?.[index]);
  return <AppDialog title={'单元快照 · '+unit.name} size="large" onClose={close} bodyClassName="hwu-snapshot">
    <div className="hwu-heading">
      <span>第 {unit.revision} 版 · {snapshotDetails(unit)}</span>
      {!!unit.solutions?.length&&<select aria-label="查看层序方案" value={index} onChange={event=>setIndex(Number(event.target.value))}>
        {unit.solutions.map((solution,i)=><option key={i} value={i}>{solution.name}</option>)}
      </select>}
    </div>
    <HydrangeaPreview doc={unit.cp} side={unit.side} swapSides={unit.swapSides} fold={fold} busy={false}/>
    {unit.notes&&<div className="hwu-notes">{unit.notes}</div>}
  </AppDialog>;
}

function Picker({units,required,disabled,onChange,close}:Props&{close:()=>void}){
  const search=useRef<HTMLInputElement>(null);
  const [query,setQuery]=useState('');
  const [entries,setEntries]=useState<HydrangeaUnit[]>();
  const [error,setError]=useState('');
  const [selected,setSelected]=useState(()=>new Set(units.map(unit=>unit.id)));
  useEffect(()=>{
    let active=true;
    new HydrangeaLibrary().catalog().then(catalog=>{
      if(active)setEntries(catalog.entries);
    }).catch(reason=>{
      if(active)setError('读取单元库失败。'+String(reason));
    });
    return ()=>{active=false;};
  },[]);
  const choices=useMemo(()=>{
    // 快照可能缺少上级，不参与库内树形遍历。同一编号始终保留作品版本。
    const archived=new Set(units.map(unit=>unit.id));
    const rows=unitRows(entries??[]);
    const current=new Map(rows.map(row=>[row.unit.id,row]));
    return [
      ...units.map(unit=>{
        const row=current.get(unit.id);
        const parent=unit.parentId?current.get(unit.parentId)?.unit:undefined;
        const same=row&&row.unit.revision===unit.revision&&row.unit.updated===unit.updated&&
          (!unit.source||(unit.source.parentRevision===parent?.revision&&unit.source.parentName===parent.name&&
            (unit.source.category??'')===row.category));
        return {unit,info:snapshotDetails(unit),snapshot:()=>unit,
          note:!row?'仅存于作品':same?'作品快照':'库中版本不同，保留作品快照'};
      }),
      ...rows.filter(row=>!archived.has(row.unit.id)).map(({unit,category,parentName})=>({
        unit,info:details(unit,category||'未分类'),note:parentName?'上级 · '+parentName:'',
        snapshot:()=>workUnitSnapshot(unit,unit.parentId?current.get(unit.parentId)?.unit:undefined,category)
      }))
    ];
  },[entries,units]);
  const terms=query.trim().toLowerCase().split(/\s+/);
  const visible=choices.filter(({unit,info,note})=>{
    const text=[unit.name,info,note,...referenceKeywords(publicReference(unit.referenceId))].join(' ').toLowerCase();
    return terms.every(term=>text.includes(term));
  });
  function toggle(id:string){
    setSelected(previous=>{
      const next=new Set(previous);
      if(!next.delete(id))next.add(id);
      return next;
    });
  }
  function apply(){
    if(selected.size!==units.length||units.some(unit=>!selected.has(unit.id))){
      onChange(choices.filter(({unit})=>selected.has(unit.id)).map(choice=>choice.snapshot()));
    }
    close();
  }
  return <AppDialog title="选择单元" onClose={close} initialFocusRef={search} bodyClassName="hwu-picker"
    footer={<>
      <span className="hwu-count" aria-live="polite">已选 {selected.size} 个</span>
      <button type="button" onClick={close}>取消</button>
      <button type="button" className="primary" disabled={disabled||!entries} onClick={apply}>应用选择</button>
    </>}>
    <input type="search" ref={search} aria-label="搜索单元" placeholder="搜索名称、系列、关系或分类" value={query} onChange={event=>setQuery(event.target.value)}/>
    {error?<div role="alert">{error}</div>:!entries?<div role="status">正在读取单元库…</div>:
      <div className="hwu-list">
        {!entries.length&&<div role="status">单元库尚未录入单元。可以先保存作品，稍后再关联。</div>}
        {!visible.length&&!!choices.length&&<div role="status">没有匹配的单元</div>}
        {visible.map(({unit,info,note})=><label key={unit.id} className="hwu-option">
          <input type="checkbox" aria-label={'选择 '+unit.name} checked={selected.has(unit.id)} disabled={required?.has(unit.id)} title={required?.has(unit.id)?'花阵正在使用此单元':undefined} onChange={()=>toggle(unit.id)}/>
          <UnitThumbnail doc={unit.cp}/>
          <span><strong>{unit.name}</strong><small>{info}</small>{note&&<small>{note}</small>}</span>
        </label>)}
      </div>}
  </AppDialog>;
}

export default function HydrangeaWorkUnits({units,required,disabled,onChange}:Props){
  const [picking,setPicking]=useState(false);
  const [snapshot,setSnapshot]=useState<HydrangeaWorkUnit>();
  return <section className="hwu-units" aria-label="所用单元">
    <div className="hwu-heading">
      <strong>所用单元</strong>
      <button type="button" disabled={disabled} aria-label="选择单元" aria-haspopup="dialog" onClick={()=>setPicking(true)}>选择单元</button>
    </div>
    {!units.length&&<small>选填。选中的单元会随作品保存独立快照。</small>}
    {units.map(unit=><div key={unit.id} className="hwu-item">
      <button type="button" disabled={disabled} aria-label={'查看 '+unit.name} title={'查看单元快照 · '+snapshotDetails(unit)} aria-haspopup="dialog" onClick={()=>setSnapshot(unit)}>
        <UnitThumbnail doc={unit.cp}/>
        <span><strong>{unit.name}</strong><small>{snapshotDetails(unit)}</small></span>
      </button>
      <button type="button" disabled={disabled||required?.has(unit.id)} title={required?.has(unit.id)?'请在继续设计中调整花位':undefined} aria-label={'移除 '+unit.name} onClick={()=>onChange(units.filter(item=>item.id!==unit.id))}>{required?.has(unit.id)?'在用':'移除'}</button>
    </div>)}
    {picking&&<Picker units={units} required={required} disabled={disabled} onChange={onChange} close={()=>setPicking(false)}/>}
    {snapshot&&<Snapshot unit={snapshot} close={()=>setSnapshot(undefined)}/>}
  </section>;
}
