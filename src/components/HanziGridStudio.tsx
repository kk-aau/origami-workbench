import {useEffect,useMemo,useState} from 'react';
import {blankRows,hanziGridSizes,isGridChar,type GridBrush,type GridGlyph,type GridSize} from '../app/hanziGrid';
import type {GlyphTransfer} from './GenerationWorkspace';
import {glyphKey} from '../app/hanziGlyphLibrary';
import {mapGridGlyph} from '../app/hanziGridRaster';
import {measuredBox,structuralGrid} from '../app/hanziGridCenter';
import {flipShape,shiftShape,type MirrorMode} from '../app/hanziGridTransform';
import {sameShape,type GridShape} from '../app/hanziGridShape';
import {formatArea,shapeArea} from '../app/hanziGridPaint';
import {usePolygonDraft} from './HanziPolygon';
import {TraceOptions,useTrace} from './HanziTraceOptions';
import type {HanziLibrarySession,LibrarySnapshot} from '../app/hanziLibrarySession';
import {brushes,Ink,Mark,Paper} from './HanziGridCanvas';
import {LibraryWarning} from './HanziLibraryActions';
import './HanziGridStudio.css';

export interface CorrectionQueue {
  chars:readonly string[];
  index:number;
  size:GridSize;
  title:string;
}
type Version=GridShape|null;
type UndoList={past:Version[];current:Version;future:Version[]};
export type GlyphHistories=Map<string,UndoList>;
const mirrors:[MirrorMode,string][]=[['none','关闭'],['x','左右'],['y','上下'],['xy','双轴']];
const directions:[string,number,number,string][]=[
  ['向左',-1,0,'M20 12H4m7-7-7 7 7 7'],['向上',0,-1,'M12 20V4m-7 7 7-7 7 7'],
  ['向下',0,1,'M12 4v16m-7-7 7 7 7-7'],['向右',1,0,'M4 12h16m-7-7 7 7-7 7'],
];

export function SendGlyph({transfer,glyph,size,ink,pending}:{
  transfer?:GlyphTransfer;glyph?:GridGlyph;size:GridSize;ink:number;pending:boolean;
}){
  if(!transfer)return null;
  const blocked=transfer.blocked||(pending?'请先闭合或取消当前轮廓。':!ink||!glyph?'请先画出字形。':'');
  return <div className="hg-transfer">
    <button type="button" className="hg-primary" disabled={!!blocked}
      title={blocked||'复制当前字形到立方体凸出，可在立方体凸出中撤销。'}
      onClick={()=>{if(!blocked&&glyph)transfer.send(glyph,size);}}>送到立体凸出</button>
    {blocked&&<p role="status">{blocked}</p>}
  </div>;
}

export default function HanziGridStudio({queue,session,snapshot,active,locked,onClose,backup,feedback,histories,glyphTransfer}:{
  queue:CorrectionQueue;session:HanziLibrarySession;snapshot:LibrarySnapshot;
  histories:GlyphHistories;
  glyphTransfer?:GlyphTransfer;
  active:boolean;locked:boolean;onClose:(size:GridSize,char:string)=>void;
  backup:()=>void;feedback:string;
}){
  const [index,setIndex]=useState(queue.index);
  const [size,setSize]=useState(queue.size);
  const [brush,setBrush]=useState<GridBrush>('cell');
  const [mirror,setMirror]=useState<MirrorMode>('none');
  const trace=useTrace();
  const [message,setMessage]=useState('');
  const [jump,setJump]=useState('');
  const [extra,setExtra]=useState('');
  const char=extra||queue.chars[index];
  const key=glyphKey(char,size);
  const entry=snapshot.entries.get(key);
  const original=useMemo(()=>{
    try{return mapGridGlyph(char,size);}catch{return undefined;}
  },[char,size]);
  const system=useMemo(()=>original??{rows:blankRows(2*size)},[original,size]);
  const shape=entry??system;
  const dimensions=measuredBox({...shape,char,source:'pattern'},size);
  const ink=useMemo(()=>shapeArea(shape),[shape]);
  const last=histories.get(key),current=entry??null;
  const history:UndoList=last&&sameShape(last.current,current)?last:{past:[],current,future:[]};
  const disabled=locked||snapshot.loading;
  const draft=usePolygonDraft(key,shape,brush==='polygon',commit,mirror);
  const count=queue.chars.length;
  const visibleStart=Math.max(0,Math.min(count-12,index-5));
  const mark=brushes.find(([id])=>id===brush)!;
  const saveLabel=snapshot.loading?'正在读取字库':snapshot.error?'请检查字库存储':draft.pending?'轮廓未闭合，闭合后自动保存':
    snapshot.pending?'正在保存到字库…':entry?'已保存到我的字库':'使用默认字形';

  function commit(value:Version){
    if(disabled||sameShape(value,current))return;
    const next=value&&original&&sameShape(value,original)?null:value;
    if(sameShape(next,current))return;
    histories.set(key,{past:[...history.past,current],current:next,future:[]});
    setMessage('');
    session.put(char,size,next);
  }
  function travel(undo:boolean){
    if(disabled)return;
    if(draft.pending){if(undo)draft.back();return;}
    const next=undo?history.past.at(-1):history.future[0];
    if(next===undefined)return;
    histories.set(key,undo?{past:history.past.slice(0,-1),current:next,future:[current,...history.future]}:
      {past:[...history.past,current],current:next,future:history.future.slice(1)});
    setMessage('');
    session.put(char,size,next);
  }
  function shift(dx:number,dy:number){
    const next=shiftShape(shape,dx,dy);
    if(next)commit(next);else setMessage('已到边界，移动会裁掉笔画。');
  }
  function go(i:number){
    if(i<0||i>=count||disabled)return;
    setIndex(i);setMessage('');setExtra('');setJump('');
  }
  function seek(){
    const c=jump.trim();
    if(!isGridChar(c)){setMessage('请输入一个汉字、字母或数字。');return;}
    const i=queue.chars.indexOf(c);
    if(i>=0)go(i);
    else{setExtra(c);setMessage('');setJump('');}
  }
  useEffect(()=>{
    if(!active||disabled)return;
    const handle=(event:KeyboardEvent)=>{
      if(event.isComposing||event.altKey||
        event.target instanceof HTMLSelectElement||document.querySelector('dialog[open],[aria-modal="true"]'))return;
      if(event.target instanceof HTMLInputElement&&!['checkbox','range'].includes(event.target.type))return;
      if(draft.shortcut(event))return;
      if(event.target instanceof HTMLInputElement)return;
      const code=event.key.toLowerCase();
      if(event.ctrlKey||event.metaKey){
        if(code!=='z'&&code!=='y')return;
        travel(code==='z'&&!event.shiftKey);
      }else if(code==='pageup'||code==='[')go(index-1);
      else if(code==='pagedown'||code===']')go(index+1);
      else if(/^[1-7]$/.test(code))setBrush(brushes[Number(code)-1][0]);
      else if(code==='escape'&&!(event.target instanceof SVGElement))onClose(size,char);
      else return;
      event.stopPropagation();event.preventDefault();
    };
    window.addEventListener('keydown',handle,true);
    return ()=>window.removeEventListener('keydown',handle,true);
  });

  return <>
    <div className="gen-actions hg-actions hg-fix-actions" aria-label="修字操作">
      <button onClick={()=>onClose(size,char)} disabled={locked}><Mark d="M20 12H4m7-7-7 7 7 7"/>返回总表</button>
      <button onClick={backup} disabled={locked||!snapshot.entries.size}>导出字库</button>
      <span className="hg-rule"/>
      <button onClick={()=>go(index-1)} disabled={disabled||index===0} title="PageUp 或 [">上一字</button>
      <button className="hg-export" onClick={()=>go(index+1)} disabled={disabled||index+1>=count} title="PageDown 或 ]">下一字<Mark d="M4 12h16m-7-7 7 7-7 7"/></button>
    </div>
    <div className="hg-body hg-fix">
      <aside className="hg-config">
        <div className="hg-block hg-fix-nav">
          <div className="hg-split"><h3>逐字修订</h3><span>{extra?'临时定位':queue.title+' · '+(index+1)+' / '+count}</span></div>
          <form className="hg-jump" onSubmit={e=>{e.preventDefault();seek();}}>
            <input type="text" value={jump} onChange={e=>setJump(e.target.value)} aria-label="定位字符" disabled={disabled} placeholder="输入一个字"/>
            <button disabled={disabled||!jump.trim()}>定位</button>
          </form>
          {extra&&<button className="hg-quiet" onClick={()=>go(index)}>回到「{queue.chars[index]}」</button>}
          <div className="hg-near" aria-label="附近字形">
            {queue.chars.slice(visibleStart,visibleStart+12).map((value,i)=>
              <button key={i} aria-pressed={index===i+visibleStart&&!extra} disabled={disabled}
                data-custom={snapshot.entries.has(glyphKey(value,size))}
                onClick={()=>go(i+visibleStart)}>{value}</button>)}
          </div>
        </div>
        <div className="hg-block hg-resolution">
          <div className="hg-split"><h3>修订「{char}」</h3><span>{size} × {size} 格</span></div>
          <div className="hg-sizes">{hanziGridSizes.map(n=><button key={n} disabled={disabled}
            title={n+' 格'+(snapshot.entries.has(glyphKey(char,n))?' · 已修改':'')}
            aria-label={n+' × '+n} aria-pressed={size===n} data-custom={snapshot.entries.has(glyphKey(char,n))}
            onClick={()=>{setSize(n);setMessage('');}}>{n}</button>)}</div>
          <p>每个格数独立保存。画完一笔自动更新总表。</p>
        </div>
        {dimensions&&<div className="hg-block hg-frame" role="group" aria-label="调整字框">
          {(['width','height'] as const).map(field=>{
            const width=field==='width',label=width?'字框宽':'字框高';
            const resize=(step:number)=>commit({rows:structuralGrid(char,size,{...dimensions,[field]:dimensions[field]+step})!});
            return <div key={field}>
              <span>{label}</span>
              <button disabled={disabled||dimensions[field]<=(width?dimensions.minWidth:dimensions.minHeight)} aria-label={'减小'+label} onClick={()=>resize(-1)}>−</button>
              <output aria-label={label}>{dimensions[field]} 格</output>
              <button disabled={disabled||dimensions[field]>=(width?dimensions.maxWidth:dimensions.maxHeight)} aria-label={'增大'+label} onClick={()=>resize(1)}>＋</button>
            </div>;
          })}
        </div>}
        <div className="hg-block hg-fix-guide">
          <h3>画笔</h3>
          <p>1 整格　2 一格笔　3 半格<br/>4 三角区　5 橡皮　6 细修<br/>7 连点成面</p>
          <p>{brush==='polygon'?'点回起点闭合，右键退一点，Esc 取消。':'右键擦除整格，Ctrl+Z 撤销。'}<br/>用 [ 和 ] 逐字切换。</p>
          <p>从总表导出字库，可在另一台设备导入。</p>
        </div>
      </aside>
      <section className="hg-stage" aria-label="修字画布">
        <div className="hg-tools" role="group" aria-label="修字工具">
          {brushes.map(([id,label,d,tip],i)=><button key={id} disabled={disabled} aria-pressed={brush===id} title={(i+1)+' · '+tip} onClick={()=>setBrush(id)}><Mark d={d}/>{label}</button>)}
          <span className="hg-rule"/>
          <button aria-label="撤销" title="撤销 Ctrl+Z" disabled={disabled||!draft.pending&&!history.past.length} onClick={()=>travel(true)}><Mark d="M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-3"/></button>
          <button aria-label="重做" title="重做 Ctrl+Y" disabled={disabled||draft.pending||!history.future.length} onClick={()=>travel(false)}><Mark d="M16 4l5 5-5 5M21 9H10a6 6 0 0 0 0 12h3"/></button>
        </div>
        <div className="hg-fix-status">
          <b>{char}</b><span role="status" className={snapshot.error?'hg-warn':''}>{saveLabel}</span>
          <TraceOptions trace={trace} hasDefault={!!original}/>
        </div>
        <Paper shape={shape} locked={!active||disabled} brush={brush} commit={commit} draft={draft}
          trace={trace.overlay(char)} reference={trace.reference?original:undefined}/>
        <div className="hg-footer">
          <span>{message||(!original?'本机缺少该字，已提供空白网格。':mark[3])}</span>
          <div>
            <button disabled={disabled||!ink} onClick={()=>commit({rows:blankRows(2*size)})}>清空本字</button>
            <button disabled={disabled||!entry} onClick={()=>commit(null)} title="删除这个格数的自定义字形，可撤销">恢复默认</button>
          </div>
        </div>
      </section>
      <aside className="hg-review" aria-label="修订预览">
        <div className="hg-compare">
          <div><h3>原字</h3><div className="hg-original">{char}</div></div>
          <div><h3>默认字形</h3><svg viewBox={'0 0 '+size+' '+size} role="img" aria-label={char+' 的默认字形'}><Ink shape={system}/></svg></div>
        </div>
        <div className="hg-reference hg-edited">
          <div className="hg-split"><h3>当前效果</h3><span>{formatArea(ink)}</span></div>
          <svg viewBox={'0 0 '+size+' '+size} aria-label={char+' 的修订效果'} role="img"><Ink shape={shape}/></svg>
          <SendGlyph transfer={glyphTransfer} glyph={entry?{...entry,source:'library'}:original} size={size} ink={ink} pending={draft.pending}/>
        </div>
        <div className="hg-block hg-fix-adjust">
          <h3>对称绘制</h3>
          <div className="hg-sizes">{mirrors.map(([id,label])=><button key={id} aria-pressed={id===mirror} disabled={disabled} onClick={()=>setMirror(id)}>{label}</button>)}</div>
          <h3>移动半格</h3>
          <div className="hg-sizes">{directions.map(([label,x,y,d])=><button aria-label={label+'移半格'} title={label+'移半格'} key={label} disabled={disabled||!ink} onClick={()=>shift(x,y)}><Mark d={d}/></button>)}</div>
          <div className="hg-sizes">
            <button disabled={disabled||!ink} onClick={()=>commit(flipShape(shape,'horizontal'))}>左右翻转</button>
            <button disabled={disabled||!ink} onClick={()=>commit(flipShape(shape,'vertical'))}>上下翻转</button>
          </div>
        </div>
        <div className="hg-note" aria-live="polite">{feedback}</div>
      </aside>
      <LibraryWarning snapshot={snapshot} session={session} backup={backup}/>
    </div>
  </>;
}
