import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {publicReferences,referenceKeywords,referenceLinks,referenceLabel,type HydrangeaReference} from '../../app/hydrangeaReferences';
import type {HydrangeaUnit} from '../../app/hydrangeaLibrary';
import type {UnitRow} from '../../app/hydrangeaTree';
import {UnitThumbnail} from './HydrangeaPreview';
import AppDialog from '../AppDialog';
import './HydrangeaReferences.css';

type Props={
  selected?:string;busy:boolean;
  linked:Map<string,HydrangeaUnit[]>;
  onChoose:(entry:HydrangeaReference)=>void;
  onCategories:()=>void;
};
const titles=Array.from(new Set(publicReferences.map(item=>item.path[0])));
const parts=(value:string)=>value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
const match=(keywords:string[],words:string[])=>{
  const text=keywords.join(' ').toLocaleLowerCase();
  return words.every(word=>text.includes(word));
};

export function ReferenceDirectory({selected,linked,busy,onChoose,onCategories}:Props){
  const [query,search]=useState(''),[onlyPending,pending]=useState(false);
  const [closed,collapse]=useState<Set<string>>(()=>new Set());
  const list=useRef<HTMLDivElement>(null);
  const done=publicReferences.filter(r=>linked.has(r.id)).length;
  const code=query.match(/\bcfw\s*#?\s*(\d+)\b/i);
  const words=parts(code?query.replace(code[0],''):query);
  function toggle(title:string){
    collapse(previous=>{const next=new Set(previous);if(!next.delete(title))next.add(title);return next;});
  }
  useEffect(()=>{
    const row=list.current?.querySelector<HTMLElement>('[data-hy-reference][aria-pressed=true]');
    row?.scrollIntoView({block:'nearest'});
  },[selected]);
  const present=publicReferences.filter(item=>(!code||item.cfw===Number(code[1]))&&(!onlyPending||!linked.has(item.id))&&
    match([...referenceKeywords(item),...(linked.get(item.id)??[]).map(u=>u.name)],words));
  return <>
    <div className="hy-row hy-ref-count">
      <strong>已录入 {done} / {publicReferences.length}</strong>
      <button type="button" aria-pressed={onlyPending} onClick={()=>pending(!onlyPending)}>只看待补</button>
    </div>
    <input type="search" aria-label="搜索公开图录" placeholder="名称、原名、CFW 编号" value={query}
      onChange={e=>search(e.target.value)}/>
    <div className="hy-items hy-ref-tree" ref={list} role="list" aria-label="公开图录目录">
      {titles.map(title=>{
        const rows=present.filter(item=>item.path[0]===title);
        const expanded=!!query.trim()||!closed.has(title);
        if(!rows.length)return null;
        return <div role="listitem" key={title}>
          <button type="button" aria-expanded={expanded} className="hy-ref-group" disabled={!!query.trim()}
            onClick={()=>toggle(title)}><span aria-hidden="true">{expanded?'▾':'▸'}</span>{title}<small>{rows.length}</small></button>
          {expanded&&rows.map(item=>{
            const count=linked.get(item.id)?.length??0;
            return <button type="button" key={item.id} data-hy-reference={item.id}
              data-variant={item.group==='基本形变体'||undefined} disabled={busy}
              aria-pressed={selected===item.id} title={item.original+' · '+(count?'已录入 '+count+' 份':'待补 CP')}
              onClick={()=>onChoose(item)}>
              <span>{item.name}</span>
              <small><span>{referenceLabel(item)}</span><span className={count?'hy-has-cp':''}>{count?'已录入':'待补 CP'}</span></small>
            </button>;
          })}
        </div>;
      })}
      {!present.length&&<p>{onlyPending&&done===publicReferences.length?'所有条目都已关联 CP。':'没有匹配的条目。'}</p>}
    </div>
    <button type="button" disabled={busy} className="hy-ref-create" title="在我的单元中收录未归类的图录名称，保留已有分类和折痕" onClick={onCategories}>收录全部名称与分类</button>
  </>;
}

function SourceLink({url,label}:{url:string;label:string}){
  const input=useRef<HTMLInputElement>(null);
  const [state,set]=useState('');
  async function copy(){
    try{await navigator.clipboard.writeText(url);set('已复制');}
    catch{input.current?.focus();input.current?.select();set('按 Ctrl+C 复制');}
  }
  return <div className="hy-ref-link">
    <label>{label}<input readOnly ref={input} value={url} title={url} onFocus={e=>e.target.select()}/></label>
    <button type="button" onClick={copy} aria-label={'复制'+label}>{state||'复制链接'}</button>
  </div>;
}

export function ReferenceInfo({item}:{item:HydrangeaReference}){
  return <div className="hy-reference-source" key={item.id}>
    <SourceLink url={referenceLinks[item.link]} label="图文资料"/>
    <SourceLink url={item.cfw?referenceLinks.cfw:referenceLinks.album} label={item.cfw?'藤本作品目录':'改作图集'}/>
  </div>;
}

export function ReferenceCard({item,buttons,associate}:{item:HydrangeaReference;buttons:ReactNode;associate?:()=>void}){
  return <article className="hy-reference" aria-label="图录资料">
    <div className="hy-ref-intro">
      <div className="hy-ref-crumb">{item.path.join('  ›  ')}<span>待补 CP</span></div>
      <h3>{item.name}</h3>
      <p lang={item.cfw?'ja':'en'} className="hy-ref-name">{item.original}</p>
      <p className="hy-ref-note">{item.note}</p>
      {item.cfw&&<p className="hy-ref-edition"><b>CFW {item.cfw}</b>　Project F《あじさい折りおりがみ》2017 年版 · 第 {item.pages} 页</p>}
    </div>
    <div className="hy-ref-input">
      <strong>补充折痕图</strong>
      <p>拖入 SVG 或导入完整 CP，预览平折后保存。已有对应折痕时可以直接关联。</p>
      <div className="hy-row">{buttons}{associate&&<button type="button" onClick={associate}>关联已有单元</button>}</div>
    </div>
    <ReferenceInfo item={item}/>
    <p className="hy-ref-legend">中文为检索译名。CFW 是 Michał Kosmulski 整理的作品编号。图录只收录名称及出处，不推定不同条目拥有独立的 CP。</p>
  </article>;
}

export function LinkUnitDialog({item,rows,close,apply}:{item:HydrangeaReference;rows:UnitRow[];close:()=>void;apply:(unit:HydrangeaUnit)=>void}){
  const [query,search]=useState('');
  const input=useRef<HTMLInputElement>(null);
  const visible=useMemo(()=>rows.filter(({unit,category})=>match([unit.name,unit.family,unit.notes,category],parts(query))),[rows,query]);
  return <AppDialog title="关联已有单元" size="medium" initialFocusRef={input} onClose={close} bodyClassName="hy-link-body"
    footer={<button type="button" onClick={close}>取消</button>}>
    <p>关联「{item.name}」后，原单元的名称、分类、CP 和层序都会保留。点「保存修改」后生效。</p>
    <input ref={input} type="search" aria-label="查找已有单元" placeholder="搜索已有单元或分类" value={query} onChange={e=>search(e.target.value)}/>
    <div className="hy-link-choices">
      {visible.map(({unit,category})=><button type="button" className="ui-button" data-hy-link-unit={unit.id} key={unit.id}
        onClick={()=>apply(unit)} disabled={!!unit.referenceId} title={unit.referenceId?'该单元已有图录关联，请先在单元资料中解除关联。':unit.name}>
        <span className="hy-thumb"><UnitThumbnail doc={unit.cp}/></span>
        <span><strong>{unit.name}</strong><small>{category||'未分类'} · {unit.cp.segments.length} 条线{unit.referenceId?' · 已关联':''}</small></span>
      </button>)}
      {!visible.length&&<p>没有匹配的单元。</p>}
    </div>
  </AppDialog>;
}
