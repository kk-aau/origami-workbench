import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {mergeLibrary,parseLibrary,type GlyphLibrary} from '../app/hanziGlyphLibrary';
import type {HanziLibrarySession,LibrarySnapshot} from '../app/hanziLibrarySession';
import type {HanziGridEditorProps} from './HanziGridEditor';

export function LibraryWarning({session,snapshot,backup}:{
  session:HanziLibrarySession;snapshot:LibrarySnapshot;backup:()=>void;
}){
  if(!snapshot.error)return null;
  return <div className="hg-library-warning" role="alert">
    <span>{snapshot.error} {snapshot.pending?'还有 '+snapshot.pending+' 个字形未写入，请先导出备份。':'可重试或导入备份。'}</span>
    {snapshot.conflict&&snapshot.pending?<div>
      <button disabled={snapshot.loading} onClick={()=>void session.retry('remote')}>冲突字全部用已存版</button>
      <button disabled={snapshot.loading} onClick={()=>void session.retry('local')}>冲突字全部用本次修改</button>
    </div>:<button disabled={snapshot.loading} onClick={()=>void session.retry()}>重试</button>}
    {snapshot.entries.size>0&&<button onClick={backup}>导出备份</button>}
  </div>;
}

export function LibraryImport({session,snapshot,pick,onNotice,disabled}:{
  session:HanziLibrarySession;snapshot:LibrarySnapshot;pick:HanziGridEditorProps['pick'];
  onNotice:(msg:string)=>void;disabled:boolean;
}){
  const input=useRef<HTMLInputElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const [incoming,setIncoming]=useState<GlyphLibrary|null>(null);
  const [reading,setReading]=useState(false);
  const [fileName,setFileName]=useState('');
  const result=useMemo(()=>incoming?mergeLibrary(snapshot.entries,incoming,false):null,[incoming,snapshot.entries]);
  useLayoutEffect(()=>{
    const d=dialog.current;
    if(!d||!incoming)return;
    d.showModal();
    return ()=>d.close();
  },[incoming]);
  async function read(file?:File){
    if(reading)return;
    setReading(true);onNotice('');
    try{
      const source=file??await pick(input.current);
      if(!source)return;
      const lib=parseLibrary(await source.text());
      if(!lib.size)throw Error('这个备份是空的，原字库保持不变。');
      setFileName(source.name);
      setIncoming(lib);
    }catch(e){onNotice(e instanceof Error?e.message:String(e));}
    finally{setReading(false);}
  }
  function apply(overwrite:boolean){
    if(!incoming||snapshot.loading)return;
    const {added,replaced,conflicts}=session.merge(incoming,overwrite);
    setIncoming(null);
    onNotice('已合并 '+(added+replaced)+' 个字形。'+(conflicts&&!overwrite?'保留了已有的 '+conflicts+' 个同名字形。':''));
  }
  return <>
    <input type="file" accept=".json,.hanzi-library.json,.hanzi-grid.json" hidden ref={input} aria-label="字库备份文件"
      onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void read(f);}}/>
    <button disabled={disabled||snapshot.loading||reading} onClick={()=>void read()} title="支持整库备份及已保存的汉字网格">导入字库</button>
    {incoming&&result&&<dialog ref={dialog} className="hg-import" aria-label="导入字库" onCancel={()=>setIncoming(null)}>
      <h2>导入字库</h2>
      <p className="hg-import-file">{fileName}</p>
      <p>共 {incoming.size} 个字形，新增 {result.added} 个，已有 {result.conflicts} 个同字同格数的不同版本。</p>
      <p className="hg-import-example">{Array.from(incoming.values()).slice(0,25).map(e=>e.char).join('　')}{incoming.size>25?' …':''}</p>
      {!!result.conflicts&&<p>选“只加新字”会保留你已修改的版本。选“覆盖冲突字”会同时导入新字。</p>}
      <div>
        <button onClick={()=>setIncoming(null)}>取消</button>
        {!!result.conflicts&&<button disabled={disabled||snapshot.loading} onClick={()=>apply(true)}>覆盖冲突字</button>}
        <button className="hg-export" disabled={disabled||snapshot.loading||!result.added} onClick={()=>apply(false)}>{result.conflicts?'只加新字':result.added?'确认导入':'字形全部相同'}</button>
      </div>
    </dialog>}
  </>;
}
