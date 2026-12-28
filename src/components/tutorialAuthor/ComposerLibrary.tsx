import {useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import type {Draft} from '../../tutorial/author/draft';
import {builtinSources,type Verified} from '../../tutorial/author/sources';
import {builtins,builtinEntry,type GuideAsset} from '../../tutorial/library/builtins';
import {parseProgress,practiceId,progressKey} from '../../tutorial/library/learning';
import {Repository,type Entry,type Release} from '../../tutorial/library/repository';
import {confirmWorkbench} from '../../ui/decisions';
import {Icon} from '../Fields';
import {builtinCopy,importLibraryDraft,libraryArea,libraryContents,openLibraryDraft} from './composerLibraryData';
import './ComposerLibrary.css';

interface Props {
  online:boolean;
  onNew:()=>void;
  onClose:()=>void;
  onManage:()=>void;
  onOpen:(draft:Draft,entry?:Entry,verified?:Verified)=>void;
  onLearn:(entry:Entry,release:Release,resume:boolean)=>void;
  busy?:boolean;
  notice?:string;
  connectionActions?:ReactNode;
  refreshKey?:unknown;
  children?:ReactNode;
}

const modified=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const errorMessage=(error:unknown)=>error instanceof Error?error.message:String(error);
const recentLimit=4;

export function ComposerLibrary({online,onNew,onClose,onManage,onOpen,onLearn,busy,notice,connectionActions,refreshKey,children}:Props){
  const [entries,setEntries]=useState<Entry[]>([]);
  const [query,setQuery]=useState(''),[area,setArea]=useState(''),[expanded,setExpanded]=useState(false);
  const [catalogError,setCatalogError]=useState(''),[loading,setLoading]=useState(true),[revision,reload]=useState(0);
  const [error,setError]=useState(''),[pending,setPending]=useState('');
  const file=useRef<HTMLInputElement>(null),operation=useRef<AbortController|null>(null);
  const message=useRef<HTMLParagraphElement>(null);
  const managing=!!children;
  const disabled=!!busy||!!pending||managing;
  useEffect(()=>{
    if(managing)return;
    let live=true;
    setLoading(true);
    setCatalogError('');
    void Repository.open().then(repo=>repo.list()).then(rows=>{
      if(live)setEntries(rows);
    }).catch(reason=>{
      if(live){setEntries([]);setCatalogError(errorMessage(reason));}
    }).finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;};
  },[revision,refreshKey,managing]);

  // A slow storage or asset read must not re-open the editor after dismissal.
  useLayoutEffect(()=>()=>operation.current?.abort(),[]);
  useEffect(()=>{if(error)message.current?.scrollIntoView({block:'nearest'});},[error]);
  async function open(label:string,read:(signal:AbortSignal)=>Promise<void>){
    if(disabled||operation.current)return;
    const request=new AbortController();
    operation.current=request;
    setPending(label);
    setError('');
    try{await read(request.signal);}
    catch(reason){if(!request.signal.aborted)setError(label+'失败。'+errorMessage(reason));}
    finally{operation.current=null;if(!request.signal.aborted)setPending('');}
  }
  function edit(entry:Entry){
    void open('打开草稿',async signal=>{
      const {draft,verified}=await openLibraryDraft(await Repository.open(),entry);
      if(!signal.aborted)onOpen(draft,entry,verified);
    });
  }
  function copy(guide:GuideAsset){
    void open('读取内置教程',async signal=>{
      const repo=await Repository.open(),{e,r}=await builtinEntry(repo,guide);
      const draft=builtinCopy(await repo.draft(e));
      const sources=await builtinSources(draft,r);
      if(!signal.aborted)onOpen(draft,undefined,sources);
    });
  }
  function learn(row:GuideAsset|Entry){
    void open('打开学习版本',async signal=>{
      const repo=await Repository.open();
      const {e,r}='releases' in row?{e:row,r:row.releases.at(-1)!}:await builtinEntry(repo,row);
      const practice=practiceId(e,r);
      const raw=await repo.head(await progressKey(e,r,practice));
      const progress=raw?parseProgress(raw,e,r,practice,await repo.definition(r)):undefined;
      const resume=!!progress?.step&&!r.restartOnly;
      if(signal.aborted)return;
      if(progress&&!resume&&!await confirmWorkbench('将从头开始本次练习，保留上次学习记录。',{title:'重新学习？',accept:'重新学习'}))return;
      if(!signal.aborted)onLearn(e,r,resume);
    });
  }

  const {areas,local,builtin,archived}=useMemo(()=>libraryContents(entries,builtins,query,area),[entries,query,area]);
  const filtered=!!query.trim()||!!area;
  const recent=expanded||filtered?local:local.slice(0,recentLimit);
  const status=error||pending&&pending+'…'||notice;
  return <main className="composer-library" aria-label="教学编排器" data-tutorial-author-input="">
    <div className="composer-library-page" inert={managing}>
      <header className="composer-library-bar">
        <strong>教学编排器</strong>
        <div className="composer-library-connection">{online?'工作台已连接':'工作台已断开'}{connectionActions}</div>
        <button onClick={()=>{operation.current?.abort();setPending('');onClose();}}>关闭编排器</button>
      </header>
      <div className="composer-library-body">
        <div className="composer-library-heading">
          <h1>教程库</h1>
          <div className="composer-library-actions">
            <button disabled={disabled} onClick={onManage}>本地教程管理</button>
            <button className="outline" disabled={disabled} onClick={()=>file.current?.click()}>导入草稿</button>
            <input hidden ref={file} aria-label="导入教程文件" type="file" accept=".json" onChange={event=>{
              const selected=event.target.files?.[0];event.target.value='';
              if(selected)void open('导入草稿',async signal=>{
                const draft=await importLibraryDraft(selected);
                if(!signal.aborted)onOpen(draft);
              });
            }}/>
            <button className="primary" disabled={disabled} onClick={onNew}>
              <svg className="icon" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 4v16M4 12h16"/></svg>
              新建教程
            </button>
          </div>
        </div>
        <div className="composer-library-tools" role="search">
          <label><Icon name="search"/><input type="search" placeholder="搜索教程或标签" aria-label="搜索教程" value={query} onChange={e=>setQuery(e.target.value)}/></label>
          <select aria-label="筛选工作区" value={area} onChange={e=>setArea(e.target.value)}>
            <option value="">所有工作区</option>
            {areas.map(id=><option key={id} value={id}>{libraryArea(id)}</option>)}
          </select>
          {filtered&&<button onClick={()=>{setArea('');setQuery('');}}>清除筛选</button>}
        </div>
        {status&&<p ref={message} className="composer-library-message" role={error?'alert':'status'}>{status}</p>}
        <section aria-label="我的教程" aria-busy={loading}>
          <div className="composer-library-group">
            <h2>我的教程</h2>
            {!loading&&!catalogError&&<small>{local.length} 份{archived>0?' · 已归档 '+archived+' 份':''}</small>}
            {local.length>recentLimit&&!filtered&&<button aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'只看最近修改':'查看全部 '+local.length+' 份'}</button>}
          </div>
          {loading?<p className="composer-library-empty" role="status">正在读取本地教程…</p>:
            catalogError?<div className="composer-library-message" role="alert">本地教程读取失败。{catalogError}<button className="outline" onClick={()=>reload(n=>n+1)}>重试</button></div>:
            !recent.length?<p className="composer-library-empty">{filtered?'没有匹配的个人教程。':archived?'所有教程都已归档，可在“本地教程管理”中恢复。':'还没有保存的教程。新建教程或编辑内置副本，保存后就能在这里继续编辑。'}</p>:
            <ul className="composer-library-list">{recent.map(entry=>{
              const release=entry.releases.at(-1),date=new Date(entry.updated);
              return <li key={entry.id}>
                <div><h3>{entry.title.trim()||'未命名教程'}</h3>
                  <p>{entry.compatibility?'兼容记录 · 只读':release?'已有学习版本 '+release.number:'草稿'}
                    {Number.isFinite(date.getTime())&&<time dateTime={entry.updated}> · {modified.format(date)} 修改</time>}
                    {entry.tags.length>0&&' · '+entry.tags.join('、')}</p>
                </div>
                <span>{entry.workspaces.map(libraryArea).join('、')||'未指定工作区'}</span>
                <span>{entry.steps} 步</span>
                <div className="composer-library-actions">
                  {entry.compatibility?<button disabled={disabled} onClick={onManage}>查看管理选项</button>:<>
                    {release&&<button disabled={!online||disabled} onClick={()=>learn(entry)}>学习</button>}
                    <button className="outline" disabled={disabled} onClick={()=>edit(entry)}>继续编辑</button>
                  </>}
                </div>
              </li>;
            })}</ul>}
        </section>
        <section aria-label="内置教程">
          <div className="composer-library-group">
            <h2>内置教程</h2>
            <small>{builtin.length} 份 · 原件只读，副本需手动保存</small>
          </div>
          {!builtin.length?<p className="composer-library-empty">{filtered?'没有匹配的内置教程。':'当前没有内置教程。'}</p>:
            <ul className="composer-library-list">{builtin.map(guide=>
              <li key={guide.id}>
                <div><h3>{guide.title}</h3><p>{guide.summary}</p></div>
                <span>{libraryArea(guide.workspace)}</span>
                <span>{guide.steps} 步</span>
                <div className="composer-library-actions">
                  <button disabled={disabled||!online} onClick={()=>learn(guide)}>开始学习</button>
                  <button className="outline" disabled={disabled} onClick={()=>copy(guide)}>编辑副本</button>
                </div>
              </li>)}</ul>}
        </section>
      </div>
    </div>
    {children}
  </main>;
}
