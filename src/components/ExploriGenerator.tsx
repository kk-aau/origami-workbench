import {forwardRef,useEffect,useRef,useState} from 'react';
import type {GenerationHandle,GenerationProps} from './GenerationWorkspace';
import AppDialog from './AppDialog';
import {Icon} from './Fields';
import {example22,sameCandidate22,type Example22,type File22} from '../app/explori/design';
import {symmetryLabels,type Result22} from '../app/explori/protocol';
import {newDesign22} from '../app/explori/document';
import Sketch from './explori/Sketch';
import Preview,{Thumbnail} from './explori/Preview';
import Filters from './explori/Filters';
import {useDesign22} from './explori/useDesign';
import './ExploriGenerator.css';

const qualities={excellent:'极相似',good:'相似',fair:'接近',weak:'差异较大',poor:'差异很大'};
const examples:[Example22,string][]=[['four','四等尖'],['unequal','长短交替'],['six','双分叉']];
const tabs={cp:'折痕',tiles:'排布',tree:'骨架'};
const files:[File22,string,string][]=[
  ['tree','树形图 · JSON','兼容 ExplOri 的节点和枝长，可在原站或工坊再次编辑。'],
  ['fold','折痕图 · FOLD','保留未指定的铰线和已确定的山谷。'],
  ['cp','折痕图 · CP','按当前毫米坐标保存。未定或展平线请用 FOLD。'],
  ['svg','矢量图 · SVG','保留线型标记，用于查看和排版。'],
  ['project','折痕工程 · JSON','保存当前折痕副本，可在折痕编辑中继续修改。'],
];
function quality(row:Result22){
  return qualities[row.quality]+' · '+row.score.toFixed(2);
}

const ExploriGenerator=forwardRef<GenerationHandle,GenerationProps>(function ExploriGenerator(props,ref){
  const s=useDesign22(props,ref);
  const {design,selected,material,search,locked,dirty,current}=s;
  const {tree,query,paperWidth}=design;
  const [tab,setTab]=useState<keyof typeof tabs>('cp');
  const [exporting,menu]=useState(false);
  const [openSetup,settings]=useState(false);
  const shelf=useRef<HTMLDivElement>(null);
  const result=search.answer?.items.find(item=>sameCandidate22(item.candidate,current));
  const unassigned=selected?.cp.filter(([k])=>k===0).length??0;
  const canCP=!!selected&&!unassigned&&!selected.cp.some(([k])=>k===4);
  const meta=current?'拓扑 '+current.n+' · '+symmetryLabels[current.symmetry]:'';
  const status=s.error||s.progress||search.error||s.notice||search.message;
  const failed=!!(s.error||search.error);
  const isCopy=!!design.assigned;
  useEffect(()=>{if(!props.active)menu(false);},[props.active]);
  useEffect(()=>{
    const el=shelf.current;
    if(!el)return;
    const selected=el.querySelector<HTMLElement>('[aria-pressed=true]');
    if(selected){
      // Keep the editor in view on short windows. Scroll the filmstrip only.
      const a=selected.getBoundingClientRect(),b=el.getBoundingClientRect();
      if(a.left<b.left)el.scrollLeft+=a.left-b.left-3;
      else if(a.right>b.right)el.scrollLeft+=a.right-b.right+3;
    }
    else el.scrollLeft=0;
  },[search.answer,design.choice]);
  return <>
    <div className="gen-actions ex-actions" role="group" aria-label="树形图文件">
      <input ref={s.picker} type="file" accept=".json,.explori.json,.design.json" hidden aria-label="打开 22.5° 设计或树形图"
        onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void s.open(file);}}/>
      <button type="button" disabled={locked} onClick={()=>void s.newDesign()}>新建</button>
      <button type="button" title="打开工坊设计或 ExplOri 树形图" disabled={locked} onClick={()=>void s.open()}>打开</button>
      <button type="button" disabled={locked} title="保留树形、检索设置和所选方案" onClick={()=>void s.save('design')}>保存设计</button>
      <button type="button" disabled={locked} onClick={()=>menu(true)}>导出…</button>
      <span className="gen-rule"/>
      <button type="button" className="gen-send" disabled={locked||!selected||!s.canSend}
        onClick={()=>void s.transfer('edit')}>送到折痕编辑</button>
      <button type="button" className="primary" disabled={locked||!selected||!s.canSend||!!unassigned}
        title={unassigned?'请先补配或重新配山谷':'送入动态模拟，静态层序不保证连续运动'}
        onClick={()=>void s.transfer('sim')}>三维模拟</button>
    </div>
    <div className="ex-board" data-panel="explori" data-settings={openSetup}>
      <aside className="ex-controls" aria-label="22.5° 树形图设置">
        <div className="ex-title">
          <h2>22.5° 树形图</h2>
          <button type="button" className="ex-open-options" aria-expanded={openSetup} onClick={()=>settings(!openSetup)}>{openSetup?'收起设置':'检索设置'}</button>
        </div>
        <div className="ex-examples">
          {examples.map(([key,name])=><button type="button" key={key} disabled={locked} onClick={()=>s.redraw(example22(key))}>{name}</button>)}
        </div>
        <Filters key={s.documentId} value={query} onChange={s.configure} disabled={locked} count={search.capacity}
          width={paperWidth} setWidth={s.setWidth} live={search.live} setLive={search.setLive}/>
        <button type="button" className="ex-search primary" disabled={locked||!search.ready} onClick={()=>{
          s.clear();if(search.busy)search.stop();else search.run();
        }}>{search.busy?'停止检索':'检索相近基形'}</button>
        <small className="ex-index-info">ExplOri 22.5 · 本地库{search.capacity?' '+Object.values(search.capacity).reduce((a,b)=>a+b,0).toLocaleString('zh-CN')+' 份':''}</small>
      </aside>
      <div className="ex-panes">
        <section className="ex-pane ex-tree" aria-label="绘制树形图">
          <div className="ex-pane-head">
            <h3>目标树</h3><span>{tree.nodes.length} 点 · {tree.edges.length} 枝</span>
            <div className="ex-grow"/>
            <button type="button" aria-label="撤销" title="撤销 Ctrl+Z" disabled={locked||!s.canUndo} onClick={()=>s.travel(true)}><Icon name="undo"/></button>
            <button type="button" aria-label="重做" title="重做 Ctrl+Y" disabled={locked||!s.canRedo} onClick={()=>s.travel(false)}><Icon name="redo"/></button>
            <button type="button" disabled={locked||!tree.edges.length} onClick={()=>s.redraw(newDesign22().tree)}>清空树图</button>
          </div>
          <div className="ex-space"><Sketch key={s.documentId} value={tree} onChange={s.redraw} disabled={locked} active={props.active} onIssue={s.fail}/></div>
        </section>
        <section className="ex-pane ex-choice" aria-label="候选详情">
          <div className="ex-pane-head">
            <h3>{isCopy?'山谷副本':design.choice&&!result?'已存快照':'候选基形'}</h3>
            {current&&<span title={current.id}>#{current.id.slice(0,8)} · {meta}</span>}
            <div className="ex-grow"/>
            {result&&<strong title="匹配分越低越接近，不表示实际可折">{quality(result)}</strong>}
          </div>
          {selected?<><div className="ex-space">
            <Preview key={s.documentId} candidate={selected} creases={selected.cp} paperWidth={paperWidth} material={material}
              active={props.active} disabled={locked} onCheck={()=>void s.verify('original')} onReuse={s.reuse}/>
          </div>
          <div className="ex-check">
            <div className="ex-check-tools">
              <button type="button" disabled={locked} onClick={()=>void s.verify('original')}>{isCopy?'核验副本':'核验原图'}</button>
              {!isCopy&&<button type="button" disabled={locked||!unassigned} title="保留所有已指定山谷，只尝试补全未定铰线"
                onClick={()=>void s.verify('assign')}>只补未定</button>}
              {isCopy?<button type="button" disabled={locked} onClick={s.restore}>恢复原图</button>:
                <button type="button" className="primary" disabled={locked} title="先保留已有山谷，失败后允许重配，另建副本并验证"
                  onClick={()=>void s.verify('repair')}>重配山谷</button>}
              <div className="ex-grow"/>
              <button type="button" disabled={locked} onClick={s.reuse}>用候选树再搜</button>
            </div>
            <p aria-live="polite" data-level={material?.layers}>
              {material?(material.layers==='solved'?'峰值 '+material.maxDepth+' 层 · '+material.cells+' 区。':'')+material.message:
              unassigned?unassigned+' 条铰线未定山谷。先试「只补未定」，无解时可重配。':
                isCopy?'当前为已保存的山谷副本，可重新核验。':'山谷已标注，整纸层序尚未核验。'}
            </p>
          </div></>:<div className="ex-empty">
            <h3>{search.busy?'正在读取相近基形':'从树图找到折痕'}</h3>
            <p>{search.error||search.message||'先选择一个候选。'}</p>
            {!search.busy&&<button type="button" disabled={locked} onClick={()=>s.redraw(example22('four'))}>试试四等尖</button>}
          </div>}
        </section>
      </div>
      <section className="ex-results" aria-label="匹配结果">
        <header>
          <h3>{search.answer?'匹配结果 · '+search.answer.items.length:'匹配结果'}</h3>
          {search.answer&&<small>已比较 {search.answer.count.toLocaleString('zh-CN')} 份 · 分值越低越相近</small>}
          <div className="ex-grow"/>
          <div className="ex-display wb-segment" role="group" aria-label="缩略图类型">
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map(key=>
              <button type="button" key={key} aria-pressed={tab===key} onClick={()=>setTab(key)}>{tabs[key]}</button>)}
          </div>
        </header>
        <div className="ex-shelf" ref={shelf} onKeyDown={e=>{
          if(locked||!['ArrowLeft','ArrowRight'].includes(e.key))return;
          const choices=search.answer?.items??[],start=result?choices.indexOf(result):-1;
          const i=start+(e.key==='ArrowLeft'?-1:1);
          if(!choices[i])return;
          e.preventDefault();s.choose(choices[i].candidate);
          e.currentTarget.querySelectorAll('button')[i]?.focus();
        }}>
          {search.answer?.items.map((item,i)=>
            <button type="button" aria-pressed={result===item} key={item.candidate.id}
              aria-label={'候选 '+(i+1)+' · '+quality(item)} title={item.candidate.id+' · '+symmetryLabels[item.candidate.symmetry]}
              onClick={()=>s.choose(item.candidate)} disabled={locked}>
              <span><Thumbnail mode={tab} candidate={item.candidate}/></span>
              <small>{item.candidate.n} · {item.candidate.symmetry==='none'?'自由':symmetryLabels[item.candidate.symmetry]}<b>{item.score.toFixed(2)}</b></small>
            </button>)}
          {!search.answer&&<p>{search.error||search.message}</p>}
        </div>
      </section>
      <div className="ex-status" role={failed?'alert':'status'} data-error={failed}>
        <span title={status}>{status||(current?current.cp.length+' 条线段 · '+(isCopy?'山谷副本':'原始候选'):'本地检索')}</span>
        {s.busy==='verify'&&<button type="button" className="primary" onClick={s.stop}>停止计算</button>}
        {s.error&&<button type="button" onClick={s.clear}>关闭提示</button>}
        <div className="ex-grow"/><small>{dirty?'有未保存修改':'本地计算'}</small>
      </div>
    </div>
    {exporting&&<AppDialog title="导出树形图与折痕" onClose={()=>menu(false)} size="small" bodyClassName="ex-downloads">
      {files.map(([key,label,desc])=><button type="button" key={key}
        disabled={locked||(key==='cp'?!canCP:key!=='tree'&&!selected)}
        onClick={()=>{menu(false);void s.save(key);}}><strong>{label}</strong><span>{desc}</span></button>)}
    </AppDialog>}
  </>;
});
export default ExploriGenerator;

