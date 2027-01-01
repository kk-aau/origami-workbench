import {forwardRef,useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {
  blankRows,gridDocument,gridSheet,gridText,hanziGridSizes,readHanziGrid,
  type GridBrush,type GridSize,type HanziGridDoc,
} from '../app/hanziGrid';
import {copyShape,sameShape,type GridShape} from '../app/hanziGridShape';
import {formatArea,shapeStats} from '../app/hanziGridPaint';
import {usePolygonDraft} from './HanziPolygon';
import {TraceOptions,useTrace} from './HanziTraceOptions';
import {mapGridGlyph,mapGridText} from '../app/hanziGridRaster';
import {measuredBox,structuralGrid} from '../app/hanziGridCenter';
import type {GenerationHandle,GlyphTransfer} from './GenerationWorkspace';
import HanziGridGallery,{type GalleryPosition} from './HanziGridGallery';
import {brushes,Ink,Mark,Paper} from './HanziGridCanvas';
import {HanziLibrarySession,type LibraryStorage} from '../app/hanziLibrarySession';
import {glyphKey,serializeLibrary,type GlyphLibrary} from '../app/hanziGlyphLibrary';
import HanziGridStudio,{SendGlyph,type CorrectionQueue,type GlyphHistories} from './HanziGridStudio';
import {LibraryWarning} from './HanziLibraryActions';
import './HanziGridEditor.css';
import './HanziGridStudio.css';

export type HanziGridEditorHandle=GenerationHandle;
export interface HanziGridEditorProps {
  active:boolean;
  startGallery?:boolean;
  storage?:LibraryStorage;
  glyphTransfer?:GlyphTransfer;
  onStatus:()=>void;
  pick:(input:HTMLInputElement|null)=>Promise<File|null>;
  saveFile:(file:{name:string;text:string;mime:string},owner:string,design:boolean)=>Promise<'saved'|'cancelled'|'browser'>;
  confirmReplace:()=>Promise<boolean>;
}
type Frame={doc:HanziGridDoc;index:number};
type Timeline={past:Frame[];frame:Frame;future:Frame[]};
const initial=(library?:GlyphLibrary):Frame=>({doc:mapGridText('明',12,undefined,library),index:0});
const timeline=(frame:Frame):Timeline=>({past:[],frame,future:[]});
const sources={pattern:'一格字形',bitmap:'本机点阵',outline:'轮廓取样',manual:'已手绘',library:'我的字库'};
const problem=(e:unknown)=>e instanceof Error?e.message:String(e);

const HanziGridEditor=forwardRef<HanziGridEditorHandle,HanziGridEditorProps>(function HanziGridEditor(
  {active,pick,saveFile,confirmReplace,onStatus,startGallery=false,storage,glyphTransfer},ref,
){
  const [session]=useState(()=>new HanziLibrarySession(storage));
  const snapshot=useSyncExternalStore(session.subscribe,session.get);
  const [queue,setQueue]=useState<CorrectionQueue>();
  const [histories]=useState<GlyphHistories>(()=>new Map());
  const [notice,setNotice]=useState('');
  const starter=useRef(true);
  const [gallery,setGallery]=useState(startGallery);
  const galleryPosition=useRef<GalleryPosition|undefined>(undefined);
  const [history,setHistory]=useState(()=>timeline(initial()));
  const {past,frame,future}=history,{doc,index}=frame;
  const text=gridText(doc),glyph=doc.glyphs[index],size=doc.size;
  const [raw,setRaw]=useState(text),[inputProblem,setInputProblem]=useState('');
  const [brush,setBrush]=useState<GridBrush>('cell');
  const [note,setNote]=useState(''),[error,setError]=useState('');
  const [withGrid,setWithGrid]=useState(true);
  const [busy,setBusy]=useState(false);
  const [saved,setSaved]=useState(()=>JSON.stringify(doc));
  const owner=useRef(''),working=useRef(false),composing=useRef(false);
  if(!owner.current)owner.current=crypto.randomUUID();
  const picker=useRef<HTMLInputElement>(null);
  const documentDirty=saved!==JSON.stringify(doc);
  const dirty=documentDirty||snapshot.pending>0;
  const saving=busy||snapshot.pending>0&&!snapshot.error;
  const transfer=glyphTransfer&&(saving||snapshot.loading||!active?
    {...glyphTransfer,blocked:'汉字网格正在处理，请稍后再送入。'}:glyphTransfer);
  const custom=snapshot.entries.get(glyphKey(glyph.char,size));
  const matchesCustom=sameShape(custom,glyph);
  const trace=useTrace();
  const original=useMemo(()=>{
    if(!trace.reference||gallery)return;
    try{return mapGridGlyph(glyph.char,size);}catch{return;}
  },[trace.reference,gallery,glyph.char,size]);
  const aligned=raw.normalize('NFC').replace(/\s+/gu,'')===text&&!inputProblem;
  const draft=usePolygonDraft([owner.current,index,size,glyph.char].join(':'),glyph,!gallery&&aligned&&brush==='polygon',replaceShape);
  const clearStatus=()=>{setError('');setNote('');};
  useEffect(()=>{
    if(!active)return;
    const refresh=()=>{void session.refresh();};
    refresh();window.addEventListener('focus',refresh);
    return ()=>window.removeEventListener('focus',refresh);
  },[session,active]);
  useEffect(()=>{
    // A saved or edited document keeps its own masks, even if the shared
    // library changes while it is open. Only the untouched example follows it.
    if(!starter.current||snapshot.loading)return;
    const next=initial(snapshot.entries);
    setHistory(timeline(next));setSaved(JSON.stringify(next.doc));
  },[snapshot.entries,snapshot.loading]);
  const reset=(next:Frame,isStarter=false)=>{
    setGallery(false);setQueue(undefined);starter.current=isStarter;
    owner.current=crypto.randomUUID();
    setHistory(timeline(next));setSaved(JSON.stringify(next.doc));
    setRaw(gridText(next.doc));setInputProblem('');clearStatus();
  };
  function change(next:Frame){
    if(working.current)return;
    starter.current=false;
    clearStatus();setInputProblem('');setRaw(gridText(next.doc));
    if(JSON.stringify(next.doc)===JSON.stringify(doc)){
      if(next.index!==index)setHistory({...history,frame:next});
      return;
    }
    setHistory({past:[...past.slice(-99),frame],frame:next,future:[]});
  }
  function travel(back:boolean){
    if(working.current)return;
    if(draft.pending){if(back)draft.back();return;}
    const next=back?past.at(-1):future[0];
    if(!next)return;
    setHistory(back?{past:past.slice(0,-1),frame:next,future:[frame,...future]}:
      {past:[...past,frame],frame:next,future:future.slice(1)});
    setRaw(gridText(next.doc));setInputProblem('');clearStatus();
  }
  function map(value:string,n:GridSize=size,fromGallery=false,caret?:number){
    if(working.current)return;
    clearStatus();setRaw(value);
    try{
      const next=mapGridText(value,n,fromGallery||starter.current?undefined:doc,snapshot.entries,caret);
      const i=next.glyphs.findIndex((g,j)=>caret===undefined?g.char!==doc.glyphs[j]?.char:g!==doc.glyphs[j]);
      change({doc:next,index:fromGallery?0:i>=0?i:Math.min(index,next.glyphs.length-1)});
    }catch(e){setInputProblem(problem(e));}
  }
  function replaceShape(shape?:GridShape){
    if(working.current||!aligned||sameShape(shape,glyph))return;
    try{
      const glyphs=doc.glyphs.slice();
      glyphs[index]=shape?{char:glyph.char,...copyShape(shape),source:'manual'}:mapGridGlyph(glyph.char,size);
      change({doc:gridDocument(size,glyphs),index});
    }catch(e){setError(problem(e));}
  }
  async function run(task:()=>Promise<void>){
    if(working.current)return;
    working.current=true;setBusy(true);clearStatus();
    try{await task();}catch(e){setError(problem(e));}
    finally{working.current=false;setBusy(false);}
  }
  const open=(file?:File)=>run(async()=>{
    const selected=file??await pick(picker.current);
    if(!selected)return;
    const next=readHanziGrid(await selected.text());
    if(documentDirty&&!await confirmReplace())return;
    reset({doc:next,index:0});setNote('已打开 '+next.glyphs.length+' 个字形。');
  });
  const newDesign=()=>run(async()=>{
    if(!documentDirty||await confirmReplace())reset(initial(snapshot.entries),true);
  });
  const backup=()=>run(async()=>{
    setNotice('');
    const library=session.get().entries;
    if(!library.size){setNotice('还没有自定义字形。');return;}
    try{
      const name='我的汉字字库-'+new Date().toISOString().slice(0,10)+'.hanzi-library.json';
      const result=await saveFile({name,mime:'application/json',text:serializeLibrary(library)},owner.current,false);
      const msg=result==='saved'?'已备份 '+library.size+' 个字形。':result==='cancelled'?'已取消备份。':'已发起字库下载，请在浏览器中核对文件。';
      setNotice(msg);setNote(msg);
    }catch(e){setNotice(problem(e));setError(problem(e));}
  });
  const save=(design:boolean)=>run(async()=>{
    if(gallery&&!documentDirty)return;
    if(!aligned)throw Error('请先确认当前输入。');
    const base='汉字网格-'+Array.from(text).slice(0,12).join('')+'-'+size+'格';
    const content=JSON.stringify(doc);
    const file=design?{name:base+'.hanzi-grid.json',text:content,mime:'application/json'}:
      {name:base+'.svg',text:gridSheet(doc,withGrid),mime:'image/svg+xml'};
    const result=await saveFile(file,owner.current,design);
    if(result==='cancelled'){setNote('已取消保存。');return;}
    if(design)setSaved(content);
    setNote(result==='saved'?'已保存 '+file.name:'已发起下载，请在浏览器中核对文件。');
  });
  useImperativeHandle(ref,()=>({
    status:()=>({name:gallery?'汉字网格 · '+(queue?'逐字修订':'字形总表'):'汉字网格 · '+Array.from(text).slice(0,10).join(''),dirty,busy:saving,present:aligned&&!gallery}),
    pending:()=>({count:Number(documentDirty)+snapshot.pending,canSaveOnClose:documentDirty&&!saving&&!snapshot.pending&&aligned}),
    saveOwner:()=>owner.current,save:()=>gallery&&!documentDirty?backup():save(true),exportCP:()=>gallery?backup():save(false),newDesign,open,
  }));
  useLayoutEffect(()=>onStatus(),[active,dirty,saving,aligned,text,gallery,queue]);
  useEffect(()=>{
    if(!active||gallery)return;
    const handle=(e:globalThis.KeyboardEvent)=>{
      if(e.altKey||e.isComposing||e.target instanceof HTMLSelectElement||
        document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]'))return;
      if(e.target instanceof HTMLInputElement&&!['checkbox','range'].includes(e.target.type))return;
      if(draft.shortcut(e))return;
      if(e.target instanceof HTMLInputElement)return;
      if(!e.ctrlKey&&!e.metaKey){
        if(/^[1-7]$/.test(e.key)&&aligned&&!busy){e.preventDefault();e.stopPropagation();setBrush(brushes[Number(e.key)-1][0]);}
        return;
      }
      const key=e.key.toLowerCase();
      if(key==='z'||key==='y'){
        e.preventDefault();e.stopPropagation();travel(key==='z'&&!e.shiftKey);
      }
    };
    window.addEventListener('keydown',handle,true);
    return ()=>window.removeEventListener('keydown',handle,true);
  });
  const {area:ink,thick}=useMemo(()=>shapeStats(glyph),[glyph]);
  const dimensions=measuredBox(glyph,size);
  const resizable=aligned&&dimensions;
  const adjusted=dimensions&&structuralGrid(glyph.char,size)?.join('')!==glyph.rows.join('');
  function resizeBox(key:'width'|'height',amount:number){
    if(!dimensions||busy)return;
    const next=structuralGrid(glyph.char,size,{...dimensions,[key]:dimensions[key]+amount});
    if(!next)return;
    const glyphs=doc.glyphs.slice();
    glyphs[index]={...glyph,rows:next};
    change({doc:gridDocument(size,glyphs),index});
  }
  const mark=brushes.find(([b])=>brush===b)!;
  const fileInput=<input ref={picker} hidden type="file" aria-label="打开汉字网格文件" accept=".json,.hanzi-grid.json"
    onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void open(file);}}/>;
  if(gallery&&queue)return <>{fileInput}<HanziGridStudio active={active} queue={queue} session={session} glyphTransfer={transfer}
    snapshot={snapshot} histories={histories} locked={busy} feedback={notice} backup={backup}
    onClose={(n,char)=>{
      const position=galleryPosition.current;
      if(position){
        position.size=n;
        position.recent=char;
        if(position.mode==='字库'&&!position.query.trim()){
          const i=queue.chars.indexOf(char);if(i>=0)position.page=Math.floor(i/100);
        }
      }
      setQueue(undefined);
    }}/></>;
  if(gallery)return <>{fileInput}<HanziGridGallery initialSize={size} position={galleryPosition} onClose={()=>setGallery(false)}
    session={session} snapshot={snapshot} locked={busy} backup={backup} pick={pick} notice={notice} onNotice={setNotice}
    onCorrect={q=>{setNotice('');setQueue(q);}}
    onEdit={(chosen,n)=>{map(chosen,n,true);setGallery(false);}}/></>;
  return <>
    <div className="gen-actions hg-actions" role="group" aria-label="网格文件">
      {fileInput}
      <button disabled={busy} onClick={()=>{setNotice('');setGallery(true);}}><Mark d="M3 3h18v18H3ZM9 3v18M15 3v18M3 9h18M3 15h18"/>字形总表</button>
      <button disabled={busy} onClick={()=>void newDesign()} title="新建网格" aria-label="新建网格"><Mark d="M4 12h16M12 4v16"/></button>
      <button disabled={busy} onClick={()=>void open()}><Mark d="M3 19V5h6l2 3h10v3M3 19l3-8h16l-3 8Z"/>打开</button>
      <button disabled={busy||!aligned} onClick={()=>void save(true)}><Mark d="M4 4h12l4 4v12H4ZM8 4v6h7V4M8 20v-6h8v6"/>保存网格</button>
      <button disabled={busy||!aligned} className="hg-export" onClick={()=>void save(false)}><Mark d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>导出 SVG</button>
    </div>
    <div className="hg-body">
      <LibraryWarning snapshot={snapshot} session={session} backup={backup}/>
      <aside className="hg-config">
        <div className="hg-block">
          <label htmlFor="hg-text">输入文字</label>
          <input id="hg-text" type="text" spellCheck={false} autoComplete="off" placeholder="输入一个或多个字" value={raw}
            disabled={busy} aria-invalid={!!inputProblem}
            onCompositionStart={()=>{composing.current=true;}}
            onCompositionEnd={e=>{composing.current=false;map(e.currentTarget.value,size,false,e.currentTarget.selectionStart??undefined);}}
            onChange={e=>{if(composing.current)setRaw(e.target.value);else map(e.target.value,size,false,e.target.selectionStart??undefined);}}
            onKeyDown={e=>{if(e.key==='Escape'){setRaw(text);setInputProblem('');}}}/>
          <div className="hg-examples" aria-label="示例文字">
            {['明','主','甲','凯','洛','依','入'].map(ch=><button key={ch} aria-pressed={aligned&&text===ch} disabled={busy} onClick={()=>map(ch)}>{ch}</button>)}
          </div>
          {inputProblem&&<p role="alert" className="hg-warn">{inputProblem} <button onClick={()=>{setRaw(text);setInputProblem('');}}>返回上次输入</button></p>}
        </div>
        {aligned&&doc.glyphs.length>1&&<div className="hg-block hg-letter-list">
          <h3>逐字编辑</h3>
          <div className="hg-items">{doc.glyphs.map((g,i)=><button key={i} disabled={busy}
            aria-label={'第 '+(i+1)+' 个字 '+g.char} aria-pressed={index===i}
            onClick={()=>{setHistory({...history,frame:{doc,index:i}});clearStatus();}}>{g.char}</button>)}</div>
        </div>}
        <div className="hg-block hg-resolution">
          <h3>每字网格　{size} × {size}</h3>
          <div className="hg-sizes">{hanziGridSizes.map(n=><button key={n} disabled={busy||!aligned}
            aria-label={n+' × '+n} aria-pressed={n===size} onClick={()=>{if(n!==size)map(text,n);}}>{n}</button>)}</div>
          <p>笔宽 1 格，中心笔画可跨两格。更换格数会重新映射，可撤销。</p>
        </div>
        {resizable&&<div className="hg-block hg-frame" role="group" aria-label="调整字框">
          {(['width','height'] as const).map(key=>{
            const width=key==='width',label=width?'字框宽':'字框高';
            return <div key={key}>
              <span>{label}</span>
              <button disabled={busy||dimensions[key]<=(width?dimensions.minWidth:dimensions.minHeight)}
                aria-label={'减小'+label} onClick={()=>resizeBox(key,-1)}>−</button>
              <output aria-label={label}>{dimensions[key]} 格</output>
              <button disabled={busy||dimensions[key]>=(width?dimensions.maxWidth:dimensions.maxHeight)}
                aria-label={'增大'+label} onClick={()=>resizeBox(key,1)}>＋</button>
            </div>;
          })}
        </div>}
        <div className="hg-block hg-tips">
          <h3>字形调整</h3>
          <p>此处只改当前网格。要让同一格数下的「{glyph.char}」都使用这个字形，可存入字库。</p>
          <label><input type="checkbox" checked={withGrid} onChange={e=>setWithGrid(e.target.checked)}/>导出 SVG 时保留网格</label>
          <p>网格文件保留所有字及修改，重新打开后可继续编辑。</p>
        </div>
      </aside>
      <section className="hg-stage hg-edit-grid" aria-label="网格编辑">
        <div className="hg-tools" role="group" aria-label="编辑工具">
          {brushes.map(([id,label,d,tip])=><button key={id} disabled={busy||!aligned} aria-pressed={brush===id} title={tip} onClick={()=>setBrush(id)}><Mark d={d}/>{label}</button>)}
          <span className="hg-rule"/>
          <button title="撤销 Ctrl+Z" aria-label="撤销" disabled={busy||!draft.pending&&!past.length} onClick={()=>travel(true)}><Mark d="M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3"/></button>
          <button title="重做 Ctrl+Y" aria-label="重做" disabled={busy||draft.pending||!future.length} onClick={()=>travel(false)}><Mark d="M16 4l5 5-5 5M21 9H10a6 6 0 0 0 0 12h3"/></button>
        </div>
        <div className="hg-fix-status">
          <b>{aligned?glyph.char:''}</b>
          {draft.pending&&<span>轮廓未闭合，闭合后计入文稿</span>}
          <TraceOptions trace={trace} hasDefault={aligned&&(!trace.reference||!!original)}/>
        </div>
        {aligned?<Paper shape={glyph} brush={brush} commit={replaceShape} locked={busy||!active} draft={draft}
          trace={trace.overlay(glyph.char)} reference={original}/>:<div className="hg-empty">输入文字后显示网格</div>}
        <div className="hg-footer"><span>{mark[3]}</span>
          <div><button disabled={busy||!aligned||!ink} onClick={()=>replaceShape({rows:blankRows(2*size)})}>清空本字</button>
          <button disabled={busy||!aligned||glyph.source!=='manual'&&!adjusted} onClick={()=>replaceShape()}>还原字形</button></div>
        </div>
      </section>
      <aside className="hg-review" aria-label="字形对照">
        {aligned&&<>
          <div className="hg-reference">
            <h3>原字</h3><div className="hg-original">{glyph.char}</div>
          </div>
          <div className="hg-reference">
            <h3>网格效果</h3>
            <svg viewBox={'0 0 '+size+' '+size} aria-label={glyph.char+' 的网格效果'} role="img"><Ink shape={glyph}/></svg>
            <SendGlyph transfer={transfer} glyph={glyph} size={size} ink={ink} pending={draft.pending}/>
          </div>
          <div className="hg-facts">
            <div><span>当前字形</span><b>{sources[glyph.source]}</b></div>
            <div><span>着色面积</span><b>{formatArea(ink)}</b></div>
            <div><span>基本笔宽</span><b>1 格</b></div>
            {thick>0&&<p className="hg-warn">有相邻两行两列都填满的区域，可用三角区修整或增加格数。</p>}
          </div>
          <div className="hg-doc-library">
            <button className="hg-primary" disabled={busy||snapshot.loading||matchesCustom}
              onClick={()=>{session.put(glyph.char,size,glyph);setNote('请在字形总表的「我的修改」中查看。');}}>
              {matchesCustom?snapshot.pending?'保存中…':snapshot.error?'本次修改未写入':'已存入字库':custom?'更新字库中的「'+glyph.char+'」':'存入我的字库'}
            </button>
            {custom&&!matchesCustom&&<button disabled={busy} onClick={()=>{
              const glyphs=doc.glyphs.slice();
              glyphs[index]=mapGridGlyph(glyph.char,size,snapshot.entries);
              change({doc:gridDocument(size,glyphs),index});
            }}>使用字库版</button>}
          </div>
        </>}
        <div className={error?'hg-warn':'hg-note'} role="status">{error||note}</div>
      </aside>
    </div>
  </>;
});
export default HanziGridEditor;
