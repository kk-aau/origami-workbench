import {memo,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {isRadialSource,methodLabels} from '../../app/pattern/methods';
import type {PatternDocument,Scalar} from '../../app/pattern/model';
import {
  archiveSolution,getSolution,listSolutions,saveSolution,
  type PatternSolutionInput as Input,type PatternSolutionRecord as Saved,
  type PatternSolutionSummary as Summary,type SolutionCandidate,
} from '../../app/pattern/solutions';
import type {Point} from '../../core/types';
import AppDialog from '../AppDialog';
import './PatternSolutions.css';

interface Props {
  candidate?:SolutionCandidate;
  unavailable?:string;
  close:()=>void;
  edit:(record:Saved)=>Promise<void>;
  adopt:(record:Saved)=>Promise<void>;
}

const time=new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'medium',hour12:false});
function updated(summary:Summary){
  const value=Date.parse(summary.updated);
  return Number.isFinite(value)?time.format(value):summary.updated;
}
function failure(error:unknown){
  return error instanceof Error&&error.message?error.message:'操作失败，请重试。';
}

// One path per assignment keeps even dense saved outlines out of the React tree.
// Only the viewport changes. No geometry is inferred from a source or a live result.
function drawing(label:string,visit:(line:(a:Point,b:Point,kind?:string)=>void)=>void){
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  const paths=new Map<string,string[]>();
  visit((a,b,kind='outline')=>{
    left=Math.min(left,a[0],b[0]);top=Math.min(top,a[1],b[1]);
    right=Math.max(right,a[0],b[0]);bottom=Math.max(bottom,a[1],b[1]);
    let commands=paths.get(kind);
    if(!commands){commands=[];paths.set(kind,commands);}
    commands.push('M'+a+'L'+b);
  });
  const w=right-left,h=bottom-top,pad=(Math.max(w,h)||1)*.055;
  return <svg aria-label={label} role="img" viewBox={[left-pad,top-pad,w+2*pad,h+2*pad].join(' ')} fill="none">
    {Array.from(paths,([kind,commands])=><path key={kind} data-line={kind}
      vectorEffect="non-scaling-stroke" d={commands.join('')}/>)}
  </svg>;
}

/** Describe stored author choices, never regenerate a thumbnail from them. */
function recipe(doc:PatternDocument){
  const {fold:f}=doc;
  const amount=(x:Scalar)=>typeof x==='number'?Number(x.toPrecision(6)):x;
  const ratio=(x:Scalar)=>typeof x==='number'?Number((100*x).toFixed(3))+'%':x;
  if(f.method==='weave'){
    if(isRadialSource(doc))return '风筝格 '+ratio(f.scale)+' · '+amount(f.angle)+'° · '+
      (f.design?.handed===-1?'顺时针':'逆时针');
    const lock=f.design?.anchor?'指定交点':'首交点';
    const overrides=f.design?.bands.length??0;
    return '全局带宽 '+ratio(f.width)+' · '+lock+(f.design?.over==='horizontal'?'横压竖':'竖压横')+
      (overrides?' · '+overrides+' 条带单设':'');
  }
  const title=methodLabels[f.method];
  if(f.method==='flagstone'||f.method==='tile')return title+' · 褶宽 '+amount(f.width);
  const changes=f.method==='local'&&f.design?Object.keys(f.design.faces).length+f.design.edges.length:0;
  return title+' · '+amount(f.angle)+'° · 缩放 '+amount(f.scale)+(changes?' · '+changes+' 条局部规则':'');
}

export const SolutionPreview=memo(function SolutionPreview({item}:{item:Input}){
  const {mesh,cp,front}=item;
  const [focus,open]=useState<number>();
  const titles=['母网 · '+mesh.faces.length+' 面','CP · '+cp.segments.length+' 段','折后正面'];
  const views=[
      drawing('母网',line=>{
        for(const face of mesh.faces)face.forEach((id,i)=>line(mesh.vertices[id],mesh.vertices[face[(i+1)%face.length]]));
      }),
      drawing('存档 CP',line=>{for(const edge of cp.segments)line(edge.a,edge.b,edge.assignment);}),
      front.length?drawing('折后正面轮廓',line=>{for(const [a,b] of front)line(a,b);}):null,
  ];
  return <div className="psl-preview">
    {views.map((picture,i)=><figure key={i}>
      <figcaption>{titles[i]}</figcaption>
      {picture?<button type="button" className="psl-enlarge" aria-label={'放大'+item.name+'的'+titles[i]}
        onClick={()=>open(i)}>{picture}</button>:<span>本方案未存折后轮廓</span>}
    </figure>)}
    {focus!==undefined&&<AppDialog className="pattern-solutions psl-picture" size="large" title={item.name}
      onClose={()=>open(undefined)} closeLabel="关闭大图">
      <div className="psl-actions"><div className="wb-segment">
        {views.map((picture,i)=>picture&&<button key={i} type="button" className="ui-button"
          aria-pressed={focus===i} onClick={()=>open(i)}>{titles[i]}</button>)}
      </div><span>{recipe(item.source)}</span></div>
      {views[focus]}
    </AppDialog>}
  </div>;
});

// Summary keys narrow down choices. Always check the actual saved mesh as well.
export function sameMesh(a:Input['mesh'],b:Input['mesh']){
  const equal=(row:number[],other:number[])=>row.length===other.length&&row.every((n,i)=>n===other[i]);
  return a.vertices.length===b.vertices.length&&a.faces.length===b.faces.length&&
    a.vertices.every((point,i)=>equal(point,b.vertices[i]))&&a.faces.every((face,i)=>equal(face,b.faces[i]));
}

async function read(summary:Summary,signal:AbortSignal){
  const saved=await getSolution(summary.id,signal);
  signal.throwIfAborted();
  if(saved.item.id!==summary.id||saved.summary.id!==summary.id||saved.summary.revision!==summary.revision){
    throw Error('方案已更改，请刷新列表后重试。');
  }
  return saved;
}

function useRecord(summary?:Summary){
  const [result,setResult]=useState<{summary:Summary;saved?:Saved;error?:string}>();
  useEffect(()=>{
    if(!summary){setResult(undefined);return;}
    if(summary===result?.summary)return;
    setResult(undefined);
    const controller=new AbortController();
    read(summary,controller.signal).then(saved=>{
      if(!controller.signal.aborted)setResult({summary,saved});
    },error=>{
      if(!controller.signal.aborted)setResult({summary,error:failure(error)});
    });
    return ()=>controller.abort();
  },[summary]);
  return {result:result?.summary===summary?result:undefined,
    show:(saved:Saved)=>setResult({summary:saved.summary,saved})};
}

function Compare({saved,items,disabled}:{saved:Saved;items:Summary[];disabled:boolean}){
  const [id,choose]=useState('');
  const current=saved.summary;
  const choices=items.filter(s=>s.id!==current.id&&s.faces===current.faces&&
    (!s.meshKey||!current.meshKey||s.meshKey===current.meshKey));
  const {result:other}=useRecord(choices.find(s=>s.id===id));
  if(!choices.length)return null;
  return <div className="psl-compare">
    <label>对照同一母网
      <select aria-label="对照同一母网" value={id} onChange={e=>choose(e.target.value)} disabled={disabled}>
        <option value="">选择另一份方案</option>
        {choices.map(s=><option key={s.id} value={s.id}>
          {s.archived?'（已归档）':''}{s.name} · {methodLabels[s.method]} · {updated(s)}
        </option>)}
      </select>
    </label>
    {id&&(!other?<span role="status">正在读取对照方案…</span>:other.error?<span role="alert">{other.error}</span>:
      other.saved&&sameMesh(saved.item.mesh,other.saved.item.mesh)?<>
        <span className="psl-recipe">{recipe(other.saved.item.source)}</span>
        <SolutionPreview item={other.saved.item}/>
      </>:
        <span role="alert">这两份方案的母网不同，请另选一份。</span>)}
  </div>;
}

const phases={
  capture:'正在准备方案…',write:'正在写入方案…',check:'正在核对存档…',open:'正在打开副本…',
  archive:'正在归档…',restore:'正在恢复…',cancel:'正在取消…',
};
type Phase=keyof typeof phases;

export default function PatternSolutions({candidate,unavailable,close,edit,adopt}:Props){
  const [library,setLibrary]=useState<Awaited<ReturnType<typeof listSolutions>>>();
  const [reload,refresh]=useState(0);
  const [archived,showArchived]=useState(false);
  const [query,search]=useState('');
  const [selected,select]=useState('');
  const [name,setName]=useState(()=>candidate?Array.from(candidate.source.name+' · '+methodLabels[candidate.source.fold.method]).slice(0,100).join(''):'');
  const [phase,setPhase]=useState<Phase>();
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const task=useRef<AbortController|null>(null);
  const cancellable=useRef(false);
  const latest=useRef(candidate);
  const searchBox=useRef<HTMLInputElement>(null);
  const busy=!!phase;
  const items=library?.items??[];
  const term=query.trim().toLocaleLowerCase();
  const visible=items.filter(s=>s.archived===archived&&(s.name+' '+methodLabels[s.method]).toLocaleLowerCase().includes(term));
  const current=visible.find(s=>s.id===selected)??visible[0];
  const {result,show}=useRecord(current);
  const saved=result?.saved;

  useEffect(()=>{
    const controller=new AbortController();
    listSolutions(controller.signal).then(data=>{
      if(!controller.signal.aborted)setLibrary(data);
    },reason=>{
      if(!controller.signal.aborted)setError(failure(reason));
    });
    return ()=>controller.abort();
  },[reload]);
  useLayoutEffect(()=>{latest.current=candidate;},[candidate]);
  useLayoutEffect(()=>()=>{task.current?.abort();task.current=null;},[]);

  function clear(){setError('');setNotice('');}
  async function run(start:Phase,work:(signal:AbortSignal)=>Promise<void>){
    if(task.current||!library)return;
    const controller=new AbortController();
    task.current=controller;
    cancellable.current=start==='capture'||start==='check';
    clear();setPhase(start);
    try{await work(controller.signal);}
    catch(reason){
      if(task.current!==controller)return;
      if(controller.signal.aborted)setNotice('已取消。');
      else setError(failure(reason));
    }finally{
      if(task.current===controller){task.current=null;setPhase(undefined);}
    }
  }
  function update(summary:Summary){
    setLibrary(list=>list&&{...list,items:[summary,...list.items.filter(s=>s.id!==summary.id)]});
  }
  function save(){
    if(!candidate||!name.trim())return;
    void run('capture',async signal=>{
      const record=await saveSolution(candidate,name.trim(),signal,()=>{
        signal.throwIfAborted();
        const live=latest.current;
        if(!live||live.source!==candidate.source||live.engine.tessParamKey!==candidate.engine.tessParamKey||
          live.engine.tessResult!==candidate.engine.tessResult||!candidate.cpOnly&&live.cpOnly){
          throw Error('当前设计已变化，请核对后再保存。');
        }
        cancellable.current=false;setPhase('write');
      });
      signal.throwIfAborted();
      update(record.summary);show(record);showArchived(false);search('');select(record.summary.id);setName('');
      setNotice('已保存「'+record.summary.name+'」。');
    });
  }
  function toggle(summary:Summary){
    void run(summary.archived?'restore':'archive',async signal=>{
      const next=await archiveSolution(summary,!summary.archived);
      signal.throwIfAborted();
      update(next);
      setNotice((next.archived?'已归档':'已恢复')+'「'+next.name+'」。');
    });
  }
  function open(summary:Summary,action:Props['edit']){
    void run('check',async signal=>{
      const record=await read(summary,signal);
      signal.throwIfAborted();
      cancellable.current=false;setPhase('open');await action(record);
      if(!signal.aborted)close();
    });
  }

  return <AppDialog title="镶嵌方案库" className="pattern-solutions" size="large" initialFocusRef={searchBox}
    closeDisabled={busy} busy={busy} onClose={()=>{if(!task.current)close();}}>
    <form className="psl-save" onSubmit={e=>{e.preventDefault();save();}}>
      <input aria-label="方案名称" placeholder="方案名称" value={name} disabled={!candidate||busy}
        onChange={e=>setName(Array.from(e.target.value).slice(0,100).join(''))}/>
      <button className="ui-button primary" disabled={busy||!library||!candidate||!name.trim()}>
        {candidate?.cpOnly?'仅存母网与 CP':'保存当前方案'}
      </button>
      {!candidate?<span>{unavailable||'当前没有可保存的方案。'}</span>:
        candidate.cpOnly&&<span>本次不保存折后轮廓。</span>}
    </form>
    {(phase||error||notice)&&<div className="psl-message" role={error?'alert':'status'}>
      {phase?phases[phase]:error||notice}
      {(phase==='capture'||phase==='check')&&<button className="ui-button"
        onClick={()=>{if(task.current&&cancellable.current){setPhase('cancel');task.current.abort();}}}>取消</button>}
    </div>}
    <div className="psl-content">
      <aside>
        <div className="psl-filter">
          <div className="wb-segment" role="group" aria-label="方案状态">
            {[false,true].map(value=><button key={String(value)} aria-pressed={value===archived} disabled={busy||!library}
              onClick={()=>{showArchived(value);clear();}}>{value?'已归档':'方案'} {items.filter(s=>s.archived===value).length}</button>)}
          </div>
          <button className="ui-button" disabled={busy||!library&&!error}
            onClick={()=>{clear();setLibrary(undefined);refresh(n=>n+1);}}>刷新</button>
          <input type="search" aria-label="搜索方案" placeholder="搜索名称或折法" ref={searchBox}
            value={query} disabled={busy} onChange={e=>{search(e.target.value);setNotice('');}}/>
          {!!library?.invalid&&<span role="alert">已跳过 {library.invalid} 份无法读取的方案。</span>}
        </div>
        <div className="psl-list" role="group" aria-label="方案列表">
          {visible.map(s=><button key={s.id} data-solution-id={s.id} disabled={busy} aria-pressed={current===s}
            onClick={()=>{clear();select(s.id);}}>
            <strong>{s.name}</strong>
            <span>{methodLabels[s.method]} · {s.faces} 面 · {s.segments} 段</span>
            <time dateTime={s.updated}>{updated(s)}</time>
          </button>)}
        </div>
      </aside>
      <section aria-label="方案详情">
        {!saved?<div className="psl-empty" role={result?.error?'alert':'status'}>
          {result?.error||(!library?error?'请刷新列表重试。':'正在读取方案库…':current?'正在读取方案…':
            term?'没有匹配的方案。':archived?'暂无归档方案。':'尚未保存方案。')}
        </div>:<>
          <div className="psl-actions">
            <strong>{saved.summary.name}</strong>
            <button className="ui-button" disabled={busy} onClick={()=>toggle(saved.summary)}>{archived?'恢复':'归档'}</button>
            <button className="ui-button" disabled={busy} onClick={()=>open(saved.summary,edit)}>编辑母网副本</button>
            <button className="ui-button" disabled={busy} onClick={()=>open(saved.summary,adopt)}>使用存档 CP 副本</button>
          </div>
          <div className="psl-meta">
            <span>{recipe(saved.item.source)}</span>
            <span className="psl-key"><i data-line="M"/>山折<i data-line="V"/>谷折<i data-line="B"/>纸边</span>
          </div>
          <SolutionPreview item={saved.item}/>
          <Compare key={saved.summary.id} saved={saved} items={items} disabled={busy}/>
        </>}
      </section>
    </div>
  </AppDialog>;
}
