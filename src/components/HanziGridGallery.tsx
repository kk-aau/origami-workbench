import {useLayoutEffect,useMemo,useRef,useState,type RefObject} from 'react';
import {gridCatalog,sampleCount,sampleGroups} from '../app/hanziGridCatalog';
import {gridInkPath,gridLines,hanziGridSizes,isGridChar,type GridSize} from '../app/hanziGrid';
import {mapGridGlyph} from '../app/hanziGridRaster';
import {glyphKey,type GlyphLibrary} from '../app/hanziGlyphLibrary';
import type {HanziLibrarySession,LibrarySnapshot} from '../app/hanziLibrarySession';
import type {HanziGridEditorProps} from './HanziGridEditor';
import type {CorrectionQueue} from './HanziGridStudio';
import {LibraryImport,LibraryWarning} from './HanziLibraryActions';
import './HanziGridGallery.css';

const pageSize=100;
const modes=['样字','字库','我的修改','已选'] as const;
type Mode=typeof modes[number];
export interface GalleryPosition {
  query:string;page:number;mode:Mode;showGrid:boolean;picked:Set<string>;chosenGroup:number;scroll:number;
  size:GridSize;multi:boolean;recent?:string;
}
function makePreview(char:string,n:GridSize,entries:GlyphLibrary){
  try{
    const {rows,source}=mapGridGlyph(char,n,entries);
    return {char,path:gridInkPath(rows),custom:source==='library'};
  }catch{return {char,path:null,custom:false};}
}
function SheetGroup({name,chars,size,showGrid,selected,onSelect,multi,entries,disabled,recent}:{
  name:string;chars:string;size:GridSize;showGrid:boolean;selected:Set<string>;onSelect:(c:string)=>void;
  multi:boolean;entries:GlyphLibrary;disabled:boolean;recent?:string;
}){
  const items=useMemo(()=>Array.from(chars,c=>makePreview(c,size,entries)),[chars,size,entries]);
  const lines=gridLines(size);
  return <section className="hg-sample-section" aria-label={name}>
    <h3>{name}<span>{items.length} 字</span></h3>
    <div className="hg-samples">
      {items.map(({char,path,custom})=><button key={char} type="button" aria-label={(multi?'选择 ':'修订 ')+char}
          disabled={disabled} data-current={recent===char} data-char={char}
          aria-pressed={multi?selected.has(char):undefined} data-custom={custom}
          title={char+' · '+(custom?'我的字库':path===null?'本机缺字，点击手绘':multi?'点击选择':'点击修订')}
          onClick={()=>onSelect(char)}>
          {path===null?<span className="hg-no-font">手绘补字</span>:<svg viewBox={'0 0 '+size+' '+size} role="img" aria-label={char+' 的字形'}>
            <path fill="#152f3a" transform="scale(.5)" d={path}/>
            {showGrid&&<path fill="none" stroke="#acbec0" strokeWidth=".035" d={lines}/>}
          </svg>}
          <span className="hg-sample-name">{char}{custom&&<small>已改</small>}</span>
        </button>)}
    </div>
  </section>;
}

export default function HanziGridGallery({initialSize,onEdit,onClose,position,session,snapshot,onCorrect,
  backup,pick,notice,onNotice,locked}:{
  initialSize:GridSize;onEdit:(text:string,n:GridSize)=>void;onClose:()=>void;
  position:RefObject<GalleryPosition|undefined>;session:HanziLibrarySession;snapshot:LibrarySnapshot;
  onCorrect:(queue:CorrectionQueue)=>void;backup:()=>void;pick:HanziGridEditorProps['pick'];
  notice:string;onNotice:(text:string)=>void;locked:boolean;
}){
  const [size,setSize]=useState(position.current?.size??initialSize);
  const [query,setQuery]=useState(position.current?.query??'');
  const [page,setPage]=useState(position.current?.page??0);
  const [mode,setMode]=useState<Mode>(position.current?.mode??'样字');
  const [showGrid,setGrid]=useState(position.current?.showGrid??true);
  const [picked,setPicked]=useState(position.current?.picked??new Set<string>());
  const [multi,setMulti]=useState(position.current?.multi??false);
  const [chosenGroup,setChosenGroup]=useState(position.current?.chosenGroup??-1);
  const list=useRef<HTMLDivElement>(null);
  const recent=position.current?.recent;
  const blocked=locked||snapshot.loading;
  const all=useMemo(()=>gridCatalog(),[]);
  const mine=useMemo(()=>Array.from(snapshot.entries.values()).filter(e=>e.size===size).sort((a,b)=>b.updated-a.updated).map(e=>e.char),[size,snapshot.entries]);
  const entered=Array.from(new Set(Array.from(query.normalize('NFC')).filter(isGridChar))).join('');
  const inPage=!query.trim()&&(mode==='字库'||mode==='我的修改'&&mine.length>pageSize);
  const source=mode==='我的修改'?mine:all;
  const last=Math.max(0,Math.ceil(source.length/pageSize)-1),shownPage=Math.min(page,last);
  const from=shownPage*pageSize;
  const groups:readonly (readonly [string,string])[]=query.trim()?(entered?[['输入的文字',entered]]:[]):
    mode==='已选'?(picked.size?[['已选字形',Array.from(picked).join('')]]:[]):
    inPage?[[mode+' '+(from+1)+'–'+Math.min(source.length,from+pageSize),source.slice(from,from+pageSize).join('')]]:
    mode==='我的修改'?(mine.length?[['我的修改 · '+size+' 格',mine.join('')]]:[]):
    chosenGroup<0?sampleGroups:[sampleGroups[chosenGroup]];
  const visible=groups.flatMap(([,chars])=>Array.from(chars));
  const sequence=inPage?source:visible;
  useLayoutEffect(()=>{
    const host=list.current;
    if(!host)return;
    host.scrollTop=position.current?.scroll??0;
    if(recent){
      const node=host.querySelector<HTMLButtonElement>('button[data-current=true]');
      if(node){
        const r=node.getBoundingClientRect(),parent=host.getBoundingClientRect();
        if(r.top<parent.top||r.bottom>parent.bottom)node.scrollIntoView({block:'center'});
      }
    }
  },[position,recent]);
  function remember(){
    position.current={query,page:shownPage,mode,showGrid,picked,chosenGroup,scroll:list.current?.scrollTop??0,multi,size};
  }
  function start(chars:readonly string[],index:number,title:string){
    if(!chars.length||index<0||blocked)return;
    remember();
    onCorrect({chars,index,title,size});
  }
  function switchSet(next:Mode){
    setQuery('');setPage(0);setMode(next);onNotice('');list.current?.scrollTo(0,0);
  }
  function flip(next:number){setPage(next);list.current?.scrollTo(0,0);}
  function select(char:string){
    if(!multi){
      start(sequence,sequence.indexOf(char),query.trim()?'搜索':mode);
      return;
    }
    setPicked(prior=>{
      const next=new Set(prior);
      if(next.has(char))next.delete(char);else next.add(char);
      return next;
    });
  }
  const libraryCount=snapshot.entries.size;
  return <>
    <div className="gen-actions hg-actions hg-gallery-actions">
      <button onClick={()=>{remember();onClose();}} disabled={locked}>网格编辑</button>
      <LibraryImport session={session} snapshot={snapshot} pick={pick} onNotice={onNotice} disabled={locked}/>
      <button onClick={backup} disabled={!libraryCount||locked} title="备份所有格数的自定义字形">导出字库{libraryCount?' ('+libraryCount+')':''}</button>
      <button aria-pressed={multi} disabled={blocked} onClick={()=>setMulti(!multi)}>{multi?'退出多选':'多选'}</button>
    </div>
    <section className="hg-gallery" aria-label="字形总表">
      <div className="hg-gallery-tools">
        <div className="hg-group-tabs">{modes.map((m,i)=>
          <button key={m} aria-pressed={mode===m&&!query.trim()} onClick={()=>switchSet(m)}>
            {m} {[sampleCount,all.length,mine.length,picked.size][i]}
          </button>)}</div>
        <input type="search" aria-label="输入要对照的字" placeholder="输入文字找字" value={query}
          onChange={e=>{setQuery(e.target.value);onNotice('');list.current?.scrollTo(0,0);}}/>
        {mode==='样字'&&!query.trim()&&<select aria-label="样字分类" value={chosenGroup} onChange={e=>{setChosenGroup(Number(e.target.value));list.current?.scrollTo(0,0);}}>
          <option value={-1}>全部分类</option>
          {sampleGroups.map(([name],i)=><option key={i} value={i}>{name}</option>)}
        </select>}
        <div className="hg-gallery-options">
          <select aria-label="对照格数" value={size} onChange={e=>{setSize(Number(e.target.value) as GridSize);if(mode==='我的修改')flip(0);}}>
            {hanziGridSizes.map(n=><option key={n} value={n}>{n} × {n}{Array.from(snapshot.entries.values()).some(x=>x.size===n)?' · 已改':''}</option>)}
          </select>
          <label><input type="checkbox" checked={showGrid} onChange={e=>setGrid(e.target.checked)}/>网格</label>
        </div>
      </div>
      <div className="hg-gallery-tip">
        {inPage?<div className="hg-pages">
          <button disabled={!shownPage} onClick={()=>flip(shownPage-1)}>上一页</button>
          <select value={shownPage} aria-label="字库页码" onChange={e=>flip(Number(e.target.value))}>
            {Array.from({length:last+1},(_,i)=><option key={i} value={i}>{i+1} / {last+1}　{source[i*pageSize]}～{source[Math.min(source.length-1,(i+1)*pageSize-1)]}</option>)}
          </select>
          <button disabled={shownPage===last} onClick={()=>flip(shownPage+1)}>下一页</button>
        </div>:<span>{multi?'点选一组字，按选择顺序逐字修改。':'点击任意字开始修订，修改自动保存在本机。'}</span>}
        {!multi&&<span className="hg-library-count" role="status">{snapshot.loading?'读取中…':snapshot.pending?'等待写入 '+snapshot.pending+' 字形':libraryCount?'本机共 '+libraryCount+' 个自定义字形':'可导入以前保存的网格'}</span>}
        {multi&&<div className="hg-multi-actions">
          <button disabled={!visible.length} onClick={()=>setPicked(new Set([...picked,...visible]))}>选择本页</button>
          <button disabled={!picked.size} onClick={()=>setPicked(new Set())}>清除选择</button>
          <button disabled={!picked.size||blocked} onClick={()=>{remember();onEdit(Array.from(picked).join(''),size);}}>编辑所选</button>
          <button disabled={!picked.size||blocked} className="hg-primary" onClick={()=>start(Array.from(picked),0,'已选')}>逐字修订 ({picked.size})</button>
        </div>}
      </div>
      {!!notice&&<div className="hg-gallery-notice" role="status">{notice}<button onClick={()=>onNotice('')} aria-label="关闭通知">×</button></div>}
      <LibraryWarning snapshot={snapshot} session={session} backup={backup}/>
      <div className="hg-gallery-scroll" ref={list}>
        <div className="hg-print-title">
          <h2>汉字网格对照表</h2>
          <span>{visible.length} 字　·　{size} × {size} 格　·　笔宽 1 格</span>
        </div>
        {!groups.length&&<p>{query.trim()?'请输入汉字、字母或数字。':mode==='我的修改'?size+' 格还没有修改。可切换格数，或从样字中选一个开始修订。':'点击多选，再从样字或字库中选择一组字。'}</p>}
        {groups.map(([name,chars])=><SheetGroup key={name} name={name} chars={chars} size={size}
          showGrid={showGrid} selected={picked} onSelect={select} multi={multi} entries={snapshot.entries} disabled={blocked} recent={recent}/>)}
      </div>
    </section>
  </>;
}
