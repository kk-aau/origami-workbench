import {useEffect,useMemo,useRef,useState} from 'react';
import type {Doc,Point} from '../core/types';
import {componentItem,cpModelGridStep,cpModelSources,currentSelectionSource,type CPInsertChoice,type CPModelContext,
  type CPModelItem,type CPModelSource,type CPModelVariant} from '../app/cpModelCatalog';
import {preparePlacementSource,type CPPlacement,type PlacementSource} from '../app/cpPlacement';
import {cpModelFile} from '../app/cpModelFiles';
import {selectProjectFile} from '../app/selectProjectFile';
import {PROJECT_FILE_ACCEPT} from '../app/projectFileRouting';
import AppDialog from './AppDialog';
import {Icon} from './Fields';
import CPComponentActions from './CPComponentActions';
import CPModelPreview,{CPModelThumb} from './CPModelPreview';
import './CPModelPicker.css';

type Props={context:CPModelContext;onBegin:(value:CPInsertChoice)=>void;onClose:()=>void};
type Row={item:CPModelItem;library:string;key:string};
type Listing={rows:Row[];error?:string;notice?:string};
type Loaded={item:CPModelItem;variants:CPModelVariant[];error?:string};
const message=(error:unknown)=>error instanceof Error?error.message:String(error);
const fmt=(n:number)=>String(Number(n.toFixed(3)));
const hasMain=(doc:Doc)=>doc.segments.some(s=>!s.localCPFrame&&s.assignment!=='B'&&s.assignment!=='A');
const hasAux=(doc:Doc)=>doc.segments.some(s=>s.assignment==='A')||!!doc.objects?.some(o=>o.kind==='circle');
const rowsFor=(id:string,label:string,items:CPModelItem[])=>items.map(item=>({item,library:label,key:id+'/'+item.id}));
let lastLibrary='components';

async function browse(sources:CPModelSource[],tab:string,signal:AbortSignal):Promise<Listing>{
  if(tab!=='all'){
    const source=sources.find(s=>s.id===tab)!;
    const {items,notice}=await source.list(signal);
    return {rows:rowsFor(source.id,source.label,items),notice};
  }
  // Reading the index must never load individual projects or run design jobs.
  const results=await Promise.allSettled(sources.map(source=>source.list(signal)));
  signal.throwIfAborted();
  const failed:string[]=[];
  const rows=results.flatMap((result,i)=>{
    const {id,label}=sources[i];
    if(result.status==='rejected'){failed.push(label);return [];}
    return rowsFor(id,label,result.value.items);
  });
  return {rows,notice:failed.length?'以下来源未能读取，请在对应库中刷新查看。'+failed.join('、'):undefined};
}

function paperCenter(doc:Doc):Point{
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
  for(const s of doc.segments)if(s.assignment==='B'&&!s.localCPFrame){
    x=Math.min(x,s.a[0],s.b[0]);y=Math.min(y,s.a[1],s.b[1]);
    r=Math.max(r,s.a[0],s.b[0]);b=Math.max(b,s.a[1],s.b[1]);
  }
  return x===Infinity?[doc.paper.width/2,doc.paper.height/2]:[(x+r)/2,(y+b)/2];
}

function prepare(variant?:CPModelVariant):{source?:PlacementSource;error?:string}{
  if(!variant)return {};
  try{return {source:preparePlacementSource(variant.doc)};}
  catch(error){return {error:message(error)};}
}

export default function CPModelPicker({context,onBegin,onClose}:Props){
  // Freeze inputs while the modal is open. Unrelated app rerenders must not
  // reset a chosen variant or trigger a second project read.
  const [initial]=useState(()=>context);
  const selection=useMemo(()=>currentSelectionSource(initial),[initial]);
  const gridStep=useMemo(()=>cpModelGridStep(initial),[initial]);
  const sources=useMemo(()=>cpModelSources(initial,selection),[initial,selection]);
  const [tab,setTab]=useState(()=>selection?'current':sources.some(s=>s.id===lastLibrary)?lastLibrary:'components');
  const [version,reload]=useState(0);
  const [listing,show]=useState<Listing>();
  const [selected,select]=useState<string>();
  const [query,search]=useState('');
  const [category,group]=useState<string>();
  const [loaded,display]=useState<Loaded>();
  const [variantIndex,setIndex]=useState(0);
  const [fileError,report]=useState('');
  const picker=useRef<HTMLInputElement>(null),filter=useRef<HTMLInputElement>(null);
  const refreshed=useRef(false);
  const [mark,setMark]=useState<Point>();
  const [edge,setEdge]=useState<CPPlacement['boundary']>('omit');
  const [aux,include]=useState(initial.layers.auxiliary);
  const [limit,setLimit]=useState(50);
  const at=useMemo(()=>paperCenter(initial.doc),[initial]);
  const sourceLabel=tab==='all'?'所有来源':tab==='file'?'本地文件':sources.find(s=>s.id===tab)?.label;
  const categories=useMemo(()=>tab==='all'?[]:Array.from(new Set(
    listing?.rows.flatMap(({item})=>item.category===undefined?[]:[item.category])??[]
  )).sort((a,b)=>a.localeCompare(b,'zh-Hans-CN')),[tab,listing]);
  const rows=useMemo(()=>{
    const q=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const all=listing?.rows??[];
    if(!q.length&&category===undefined)return all;
    return all.filter(({library,item})=>{
      if(category!==undefined&&item.category!==category)return false;
      const words=[library,item.name,item.category,item.detail,...item.keywords??[]].join(' ').toLocaleLowerCase();
      return q.every(word=>words.includes(word));
    });
  },[listing,query,category]);
  const row=selected?rows.find(r=>r.key===selected):undefined;
  const item=row?.item;
  const result=item&&loaded?.item===item?loaded:undefined;
  const variant=result?.variants[variantIndex];
  const {source,error}=useMemo(()=>prepare(variant),[variant]);
  const anchor=mark??source?.center;
  const main=useMemo(()=>source&&hasMain(source.doc),[source]);
  const auxiliary=useMemo(()=>source&&hasAux(source.doc),[source]);
  const boundary=useMemo(()=>source?.doc.segments.some(s=>s.assignment==='B'),[source]);
  const width=source?source.bounds.maxX-source.bounds.minX:0,height=source?source.bounds.maxY-source.bounds.minY:0;
  const reason=!source||!anchor?'':
    !main&&!(edge!=='omit'&&boundary)&&!(aux&&auxiliary)?'没有可放置的内容，请选择纸边或辅助对象。':
    !initial.layers.main&&(main||boundary&&edge==='keep')?'请先在画布显示主线层。':
    !initial.layers.auxiliary&&(aux&&auxiliary||boundary&&edge==='auxiliary')?'请先显示辅助层或取消插入辅助对象。':'';

  function clearMark(){setMark(undefined);}
  function pick(key?:string){
    select(key);setIndex(0);clearMark();
  }
  function switchTo(id:string){
    if(id===tab)return;
    show(undefined);pick();report('');search('');group(undefined);setLimit(50);setTab(id);
    if(id!=='file'&&id!=='all')lastLibrary=id;
  }
  useEffect(()=>{
    if(tab==='file')return;
    if(tab==='components'&&refreshed.current){
      refreshed.current=false;
      return;
    }
    const ticket=new AbortController();
    browse(sources,tab,ticket.signal).then(data=>{
      if(ticket.signal.aborted)return;
      show(data);
      const first=data.rows[0];
      if(tab!=='all'&&first?.item.thumbnail)pick(first.key);
    },error=>{if(!ticket.signal.aborted)show({rows:[],error:message(error)});});
    return ()=>ticket.abort();
  },[tab,version,sources]);
  useEffect(()=>{
    display(undefined);
    if(!item)return;
    const ticket=new AbortController();
    item.load(ticket.signal).then(variants=>{
      if(ticket.signal.aborted)return;
      // Composite documents may start with an empty editor and usable models.
      setIndex(Math.max(0,variants.findIndex(v=>hasMain(v.doc)||hasAux(v.doc))));
      clearMark();display({item,variants});
    },error=>{if(!ticket.signal.aborted)display({item,variants:[],error:message(error)});});
    return ()=>ticket.abort();
  },[item]);
  function fileSelected(file:File){
    switchTo('file');report('');search('');
    const fileItem:CPModelItem={id:'file',name:file.name,detail:'本地文件',load:signal=>cpModelFile(file,signal)};
    show({rows:rowsFor('file','本地文件',[fileItem])});pick('file/file');
  }
  async function chooseFile(){
    try{report('');const file=await selectProjectFile(picker.current,'project');if(file)fileSelected(file);}
    catch(error){report(message(error));}
  }
  function begin(){
    if(!source||!anchor||reason)return;
    onBegin({source,pose:{at,anchor,scale:1,rotation:0,swap:false,boundary:edge,includeAuxiliary:aux},
      autoFit:true,gridStep});
  }
  const status=error||result?.error||(!listing?'正在读取目录…':item?'正在读取折痕图…':
    tab==='components'&&!listing.rows.length?'选择其他库的模型或拖入 SVG 折痕图，点「收藏当前」即可存入我的元件。':'从左侧选择模型，或直接拖入 SVG 折痕图。');
  return <AppDialog title="插入模型" size="workspace" className="cp-picker" data-cp-model-picker="" data-svg-crease-drop=""
    onDrop={e=>{
      const file=e.dataTransfer.files[0];
      if(file&&/\.svg$/i.test(file.name)){e.preventDefault();e.stopPropagation();fileSelected(file);}
    }}
    bodyClassName="cp-picker-body" onClose={onClose} initialFocusRef={filter} footer={<>
      <CPComponentActions selection={selection} current={variant?.doc===selection?undefined:source?.doc} component={item?.component}
        showLibrary={tab==='components'} disabled={false} onUpdated={(items,id)=>{
          // Switch to a fresh library snapshot even when the edit came from a global search.
          switchTo('components');search('');group(undefined);report('');setLimit(50);
          const rows=rowsFor('components','我的元件',items.map(componentItem));
          if(tab!=='components')refreshed.current=true;
          show({rows});pick((rows.find(r=>r.item.id===id)??rows[0])?.key);
        }}/>
      <button type="button" onClick={onClose}>取消</button>
      <button type="button" className="primary" disabled={!source||!!reason} onClick={begin}>预放到画布</button>
    </>}>
    <nav className="cp-picker-nav" aria-label="模型来源">
      <select aria-label="切换模型来源" value={tab} onChange={e=>switchTo(e.target.value)}>
        <option value="all">跨库搜索</option>
        {sources.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}
        {tab==='file'&&<option value="file">本地文件</option>}
      </select>
      <button type="button" aria-pressed={tab==='all'} onClick={()=>{switchTo('all');filter.current?.focus();}}><Icon name="search"/>跨库搜索</button>
      {sources.map(s=><button type="button" key={s.id} data-cp-source={s.id} aria-pressed={tab===s.id}
        onClick={()=>switchTo(s.id)}>{s.label}</button>)}
      <input ref={picker} type="file" hidden accept={PROJECT_FILE_ACCEPT} onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file)fileSelected(file);
      }}/>
      <button type="button" className="cp-picker-file" aria-pressed={tab==='file'} onClick={chooseFile}><Icon name="folder"/>从文件选择…</button>
      {fileError&&<span role="alert">{fileError}</span>}
    </nav>
    <section className="cp-picker-index" aria-label="模型列表">
      <div className="cp-picker-search">
        <strong>{sourceLabel}{listing?' · '+rows.length:''}</strong>
        {tab!=='file'&&<button type="button" disabled={!listing} onClick={()=>{
          pick();search('');group(undefined);setLimit(50);show(undefined);reload(v=>v+1);
        }}>刷新</button>}
        <input ref={filter} type="search" aria-label="搜索模型" placeholder="名称、分类或关键词" value={query}
          title="回车选中首个结果，再按回车预放到画布" onKeyDown={e=>{
            if(e.key!=='Enter'||e.nativeEvent.isComposing||e.repeat||!rows.length)return;
            e.preventDefault();
            if(item)begin();else pick(rows[0].key);
          }} onChange={e=>{search(e.target.value);setLimit(50);}}/>
        {categories.length>1&&<select aria-label="筛选分类" value={category===undefined?'-1':categories.indexOf(category)}
          onChange={e=>{group(categories[Number(e.target.value)]);setLimit(50);}}>
          <option value="-1">全部分类</option>
          {categories.map((name,i)=><option key={i} value={i}>{name||'未分类'}</option>)}
        </select>}
      </div>
      <div className="cp-picker-list" key={tab}>
        {listing?.error&&<p role="alert">{listing.error}</p>}
        {listing?.notice&&<p>{listing.notice}</p>}
        {!listing?<p>正在读取目录…</p>:!listing.error&&!rows.length&&<p>{query?'没有匹配项。':tab==='components'?'尚未收藏元件。':'此来源暂无记录。'}</p>}
        {rows.slice(0,limit).map(({key,item,library})=><button type="button" key={key} data-cp-item={key} aria-pressed={selected===key}
          title={[item.name,item.detail].filter(Boolean).join(' · ')} onClick={()=>{if(key!==selected)pick(key);}}
          onDoubleClick={()=>{if(key===selected)begin();}}
          onKeyDown={e=>{if(e.key==='Enter'&&key===selected&&!e.repeat&&!e.nativeEvent.isComposing){e.preventDefault();begin();}}}>
          {item.thumbnail&&<CPModelThumb doc={item.thumbnail}/>}
          <span><strong>{item.name}</strong><small>{[tab==='all'?library:'',item.detail].filter(Boolean).join(' · ')}</small></span>
        </button>)}
        {rows.length>limit&&<button type="button" onClick={()=>setLimit(v=>v+50)}>显示更多</button>}
      </div>
    </section>
    <section className="cp-picker-detail" aria-label="模型预览">
      {item&&<div className="cp-picker-head">
        <strong title={item.name}>{item.name}</strong>
        {result&&result.variants.length>1&&<select aria-label="选择折痕图" value={variantIndex}
          onChange={e=>{clearMark();setIndex(Number(e.target.value));}}>
          {result.variants.map((v,i)=><option key={v.id} value={i}>{v.name}</option>)}
        </select>}
        {source&&<small>{fmt(width)} × {fmt(height)} mm · {source.doc.segments.length} 条线</small>}
      </div>}
      {source&&anchor?<><div className="cp-picker-view">
        <CPModelPreview source={source} anchor={anchor} onAnchor={setMark} swap={false} rotation={0} boundary={edge} includeAuxiliary={aux}/>
      </div>
      <div className="cp-picker-options">
        {variant?.note&&<small>{variant.note}</small>}
        <small>预放后可在画布上移动、缩放和旋转，确认后才写入。</small>
        <div>
          <label>来源纸边<select aria-label="来源纸边" value={edge} onChange={e=>setEdge(e.target.value as CPPlacement['boundary'])}>
            <option value="omit">忽略</option><option value="auxiliary">转辅助线</option><option value="keep">保留纸边</option>
          </select></label>
          <label><input type="checkbox" checked={aux} onChange={e=>include(e.target.checked)}/>带辅助线和圆</label>
        </div>
        {reason&&<small role="status">{reason}</small>}
      </div></>:<div className="cp-picker-empty" role={error||result?.error?'alert':'status'}>{status}</div>}
    </section>
  </AppDialog>;
}
