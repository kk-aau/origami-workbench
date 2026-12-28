import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {DIAGRAM_LESSONS,type DiagramGuideTarget} from '../../app/diagramLearning';
import type {Repository,Entry,Release} from '../../tutorial/library/repository';
import {builtins,builtinEntry} from '../../tutorial/library/builtins';
import {openAppDialog} from '../AppDialog';
import {GuideArtwork} from './GuideArtwork';
import {areaLabel,filterGuides,listTopics,systemGuides,type GuideFilter,type GuideRow} from './guideCatalog';
import {readDirectory} from './guideReadings';
import './GuideDirectory.css';

const system=systemGuides(builtins,DIAGRAM_LESSONS);
const icons={
  book:'M12 6C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2Zm0 0v15',
  all:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  started:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l3 2',
  done:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 12l3 3 5-6',
  local:'M3 5h7l2 3h9v12H3z',
  diagram:'M4 3h6v6H4zM14 15h6v6h-6zM14 5h4v6M10 19H6v-6',
  edit:'M3 3h18v18H3zM3 3l18 18M3 21 21 3M12 3v18',
  other:'M12 2 2 8l10 6 10-6zM2 13l10 6 10-6M2 17l10 6 10-6',
  down:'m6 9 6 6 6-6',arrow:'M4 12h16m-6-6 6 6-6 6',close:'m6 6 12 12M6 18 18 6',
  list:'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
};
function Icon({name}:{name:keyof typeof icons}){
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>;
}
const sections={all:'全部教程',started:'学习中',done:'已完成',local:'本地教程'};
type Section=keyof typeof sections;
const sectionIds=Object.keys(sections) as Section[];
export type GuideView={filter:GuideFilter;layout:'grid'|'list';expanded:string;scroll:number};
type Props={
  repo:Repository;workspace:string;current:boolean;learn:(e:Entry,r:Release,resume:boolean,view:GuideView)=>void;
  close:()=>void;openGuide:(target:DiagramGuideTarget)=>Promise<void>;initial?:GuideView;
};
function progressText(row:GuideRow){
  const p=row.reading;
  if(!p)return '';
  if(p.state==='started')return (p.resume?'学习中':'从头重练')+' · '+p.completed+'/'+row.count;
  if(p.state==='done')return p.note?'已走完 · '+p.note:'已完成';
  return p.note;
}
function actionText(row:GuideRow){
  const p=row.reading;
  if(p?.resume)return '继续学习';
  if(row.kind==='classic'&&p?.state==='done')return '查看结果';
  if(p?.state==='started'||p?.state==='done')return '重新学习';
  return '开始教程';
}

export function GuideDirectory({repo,workspace,current,learn,close,openGuide,initial}:Props){
  const dialog=useRef<HTMLDialogElement>(null),body=useRef<HTMLDivElement>(null);
  const [filter,setFilter]=useState<GuideFilter>(initial?.filter??{area:current?workspace:'',topic:'',query:'',section:'all'});
  const [layout,setLayout]=useState(initial?.layout??'grid');
  const [expanded,expand]=useState(initial?.expanded??(current?workspace:'diagram'));
  const [rows,setRows]=useState(system),[warnings,warn]=useState<string[]>([]);
  const [loading,load]=useState(true),[busy,setBusy]=useState(false),[error,say]=useState(''),[revision,refresh]=useState(0);
  const launching=useRef(false),scroll=useRef(initial?.scroll??0);
  useLayoutEffect(()=>openAppDialog(dialog.current),[]);
  useEffect(()=>{
    const request=new AbortController();
    load(true);
    readDirectory(repo,system,request.signal).then(result=>{
      if(!request.signal.aborted){setRows(result.rows);warn(result.warnings);}
    }).catch(e=>{if(!request.signal.aborted)warn([String(e)]);})
      .finally(()=>{if(!request.signal.aborted)load(false);});
    return ()=>request.abort();
  },[repo,revision]);
  useLayoutEffect(()=>{if(!loading&&body.current)body.current.scrollTop=scroll.current;},[loading,filter,layout]);
  const areas=useMemo(()=>[...new Set(['diagram','edit',...rows.flatMap(row=>row.areas),workspace].filter(Boolean))],[rows,workspace]);
  const items=useMemo(()=>filterGuides(rows,filter),[rows,filter]);
  const {area,topic,section,query}=filter;
  const viewTitle=topic||(area?areaLabel(area):sections[section]);
  const featured=!query.trim()&&!topic&&section==='all'?items.find(row=>row.kind==='builtin'&&row.guide.key==='software.fold-effects'):undefined;
  const rest=items.filter(row=>row!==featured);
  function update(next:Partial<GuideFilter>){
    scroll.current=0;say('');setFilter(v=>({...v,...next}));
  }
  function chooseArea(id:string,topic=''){
    expand(id);update({section:'all',area:id,topic});
  }
  function reset(){chooseArea('');update({query:''});expand('diagram');}
  async function launch(row:GuideRow,restart=false){
    if(launching.current)return;
    launching.current=true;setBusy(true);say('');
    const saved={filter,layout,expanded,scroll:body.current?.scrollTop??0};
    try{
      if((await navigator.locks?.query())?.held?.some(lock=>lock.name==='zhezhi-interactive-tutorial-owner'))throw Error('其他窗口正在教学，请先结束原会话或取消启动');
      if(!dialog.current?.open)return;
      if(row.kind==='classic'){await openGuide(row.target);return;}
      const {e,r}=row.kind==='builtin'?await builtinEntry(repo,row.guide):{e:row.entry,r:row.release};
      if(dialog.current?.open)learn(e,r,!restart&&!!row.reading?.resume,saved);
    }catch(err){say(err instanceof Error?err.message:String(err));}
    finally{launching.current=false;setBusy(false);}
  }
  function lesson(row:GuideRow,hero=false){
    const state=progressText(row),tag=row.topics.includes(topic)?topic:row.topics[0];
    const disabled=busy||loading||row.reading?.state==='damaged';
    return <article key={row.id} className={hero?'gd-intro':'gd-item'} data-lesson={row.id}>
      <div className="gd-art"><GuideArtwork id={row.kind==='builtin'?row.guide.key:row.id} area={row.areas[0]} topic={tag}/></div>
      <div className="gd-detail">
        <div className="gd-byline">{hero?'新手入门':row.areas.map(areaLabel).join(' / ')}<i/>{hero?'折序绘图':tag}
          {row.kind==='local'&&<em>本地</em>}</div>
        <h3>{row.title}</h3>
        <p title={row.summary}>{row.summary}</p>
        <div className="gd-actions">
          <span>{row.count} 步</span>
          {state&&<span className="gd-state" data-state={row.reading?.state}>{state}</span>}
          {row.reading?.resume&&row.kind!=='classic'&&<button disabled={disabled} onClick={()=>void launch(row,true)}>从头开始</button>}
          <button className="gd-start" disabled={disabled} onClick={()=>void launch(row)}>{actionText(row)}<Icon name="arrow"/></button>
        </div>
      </div>
    </article>;
  }
  const empty=query.trim()?'没有匹配的教程':area?'该分类暂无教程':section==='local'?'暂无已启用的本地教程':section==='done'?'还没有已完成的教程':'还没有正在学习的教程';
  return <dialog ref={dialog} aria-label="使用教程" className="ui-dialog guide-directory" data-tutorial-author-input="" aria-modal="true"
    onCancel={e=>{e.preventDefault();close();}} onKeyDown={e=>e.stopPropagation()}>
    <div className="gd-layout">
      <aside className="gd-rail">
        <h2><Icon name="book"/>使用教程</h2>
        <nav aria-label="我的学习">
          {sectionIds.map(id=><button key={id} aria-label={sections[id]} aria-pressed={!area&&section===id}
            onClick={()=>update({area:'',topic:'',section:id})}><Icon name={id}/>{sections[id]}
            <span>{filterGuides(rows,{area:'',section:id,query:'',topic:''}).length}</span></button>)}
        </nav>
        <h3>按工作区浏览</h3>
        <nav className="gd-areas" aria-label="工作区和主题">
          {areas.map(id=>{
            const topics=listTopics(id,rows),open=expanded===id,selected=area===id;
            return <div key={id}>
              <div className="gd-area-line">
                <button aria-label={areaLabel(id)} aria-pressed={selected&&!topic} onClick={()=>chooseArea(id)}>
                  <Icon name={id==='diagram'||id==='edit'?id:'other'}/>{areaLabel(id)}
                  <span>{rows.filter(row=>row.areas.includes(id)).length}</span>
                </button>
                {!!topics.length&&<button className="gd-toggle" aria-expanded={open} aria-label={(open?'收起':'展开')+areaLabel(id)+'主题'} onClick={()=>expand(open?'':id)}><Icon name="down"/></button>}
              </div>
              {open&&<div className="gd-topics">{topics.map(t=><button key={t.name} aria-label={t.name} aria-pressed={selected&&t.name===topic} onClick={()=>chooseArea(id,t.name)}>{t.name}<span>{t.count}</span></button>)}</div>}
            </div>;
          })}
        </nav>
      </aside>
      <div className="gd-main">
        <div className="gd-top">
          <div className="gd-heading">{topic&&<button onClick={()=>chooseArea(area)}>{areaLabel(area)}</button>}<h2>{viewTitle}</h2></div>
          <label className="gd-search"><Icon name="search"/><input aria-label="查找软件功能" value={query} onChange={e=>update({query:e.target.value})} placeholder="搜索教程、工具或操作"/>
            {query&&<button aria-label="清除搜索" onClick={()=>update({query:''})}><Icon name="close"/></button>}
          </label>
          <button className="gd-close" aria-label="关闭教程目录" title="关闭教程目录" onClick={close}><Icon name="close"/></button>
        </div>
        <div className="gd-mobile">
          <select aria-label="工作区" value={area||section} onChange={e=>{const id=e.target.value;if(sectionIds.includes(id as Section))update({area:'',topic:'',section:id as Section});else chooseArea(id);}}>
            {sectionIds.map(id=><option key={id} value={id}>{sections[id]}</option>)}
            {areas.map(id=><option key={id} value={id}>{areaLabel(id)}</option>)}
          </select>
          {area&&<select aria-label="操作主题" value={topic} onChange={e=>chooseArea(area,e.target.value)}><option value="">全部主题</option>
            {listTopics(area,rows).map(t=><option key={t.name} value={t.name}>{t.name}（{t.count}）</option>)}</select>}
        </div>
        {(error||warnings.length>0)&&<div className="gd-notice" role="alert">{error||warnings.join(' ')} <button onClick={()=>{say('');refresh(revision+1);}}>重新读取</button></div>}
        <div ref={body} className="gd-scroll" aria-busy={loading}>
          {featured&&lesson(featured,true)}
          {(!featured||rest.length>0)&&<div className="gd-tools">
            <strong role="status">{loading?'正在读取教程…':(query.trim()?'搜索结果':featured?'更多教程':'教程')+' · '+rest.length}</strong>
            <div role="group" aria-label="浏览方式">
              <button aria-pressed={layout==='grid'} title="卡片视图" aria-label="卡片视图" onClick={()=>{scroll.current=0;setLayout('grid');}}><Icon name="all"/></button>
              <button aria-pressed={layout==='list'} title="列表视图" aria-label="列表视图" onClick={()=>{scroll.current=0;setLayout('list');}}><Icon name="list"/></button>
            </div>
          </div>}
          {!items.length&&!loading?<div className="gd-empty"><Icon name={query?'search':'book'}/><h3>{empty}</h3>
            <p>{query.trim()?'换个关键词，或清除工作区和主题筛选。':section==='local'?'在教学编排器中保存为可学习教程后，会出现在这里。':'可以先浏览其他主题。'}</p>
            {query.trim()&&(area||section!=='all')&&<button onClick={()=>update({area:'',topic:'',section:'all'})}>在全部教程中搜索</button>}
            <button onClick={reset}>查看全部教程</button></div>:
            <div className={'gd-results gd-'+layout}>{rest.map(row=>lesson(row))}</div>}
        </div>
      </div>
    </div>
  </dialog>;
}
