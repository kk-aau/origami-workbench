import {useEffect,useId,useMemo,useRef,useState,type CSSProperties} from 'react';
import type {CoOptions,CoStrategy,CoTree} from '../../app/corigami/protocol';
import {optionDefault,optionFields,optionReason,validateOptions,type OptionField} from '../../app/corigami/options';
import {branchLabels} from '../../app/corigami/feedback';
import {Icon} from '../Fields';
import './Advanced.css';

interface Props {
  value:CoOptions;tree:CoTree;strategy:CoStrategy;disabled:boolean;
  onChange:(options:CoOptions)=>void;
  onPreview:(options:CoOptions|null)=>void;
  onClose:()=>void;
}
type Group=OptionField['group'];
type Scalar=CoOptions[string];
const groups:Record<Group,[string,string]>={
  task:['任务','PackingTaskConfig'],packing:['紧凑布局','PackingConfig'],
  solver:['求解','SolverConfig'],shaping:['整形','ShapingTaskConfig'],
};
const order=Object.keys(groups) as Group[];
const fieldsOf=(group:Group)=>optionFields.filter(f=>f.group===group);
const rangeKeys=['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','PageDown','PageUp','Home','End'];
const normalize=(text:string)=>text.toLowerCase().replace(/[\s_.-]/g,'');

// Keep a gesture independent of render timing. Only the last valid preview is
// committed, even when a key repeats or the pointer leaves the track.
function Numeric({field,actual,disabled,description,write,onPreview,onError}:{
  field:OptionField;actual:number|undefined;disabled:boolean;description:string;
  write:(n:number|undefined,preview?:boolean)=>boolean;
  onPreview:Props['onPreview'];onError:(message:string)=>void;
}){
  const [draft,setDraft]=useState<string>();
  const gesture=useRef<{kind:'pointer'|'key';last?:number;cancelled?:boolean}|null>(null);
  const preview=useRef(onPreview);
  preview.current=onPreview;
  function cancel(){
    const active=gesture.current;
    if(active?.last!==undefined&&!active.cancelled)preview.current(null);
    if(active)active.cancelled=true;
    setDraft(undefined);
  }
  useEffect(()=>{
    window.addEventListener('blur',cancel);
    return ()=>{
      window.removeEventListener('blur',cancel);
      const active=gesture.current;
      if(active?.last!==undefined&&!active.cancelled)preview.current(null);
    };
  },[]);
  useEffect(()=>{if(disabled)cancel();},[disabled]);
  function finish(kind:'pointer'|'key'){
    const active=gesture.current;
    if(active?.kind!==kind)return;
    gesture.current=null;
    setDraft(undefined);
    if(active.cancelled||active.last===undefined)return;
    if(active.last===actual||disabled||!write(active.last))onPreview(null);
  }
  const {min,max,step=1,label}=field;
  const lower=min===Number.MIN_VALUE?step:min;
  const upper=field.sliderMax??max;
  const current=draft!==undefined&&draft!==''?Number(draft):actual;
  const text=String(actual??'');
  const bounds=[min===Number.MIN_VALUE?'须大于 0':min!=null?'最小 '+min:'',
    max!=null&&max!==Number.MAX_SAFE_INTEGER?'最大 '+max:'',field.type==='integer'?'须为整数':''].filter(Boolean).join('，');
  return <>
    <input type="number" aria-label={label} aria-describedby={description}
      placeholder={field.default===undefined?'不限':'默认'}
      min={min} max={max} step={field.type==='integer'?1:'any'} disabled={disabled}
      title={bounds+'，清空恢复默认'} value={draft??text}
      onChange={e=>{onError('');setDraft(e.target.value);}}
      onBlur={e=>{
        const el=e.currentTarget;
        if(!disabled&&draft!==undefined){
          if(el.validity.badInput)onError('请输入有效数字。');
          else write(el.value===''?undefined:el.valueAsNumber);
        }
        setDraft(undefined);
      }}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return;
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setDraft(undefined);onError('');}
        if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}
      }}/>
    {lower!=null&&upper!=null&&upper>lower&&<div className="co-opt-track">
      <span>{lower}</span>
      <input type="range" aria-label={label+'滑块'} aria-describedby={description} disabled={disabled}
        min={lower} max={upper} step={step} value={current??lower}
        aria-valuetext={current===undefined?'不限':String(current)}
        style={{'--level':Math.min(100,Math.max(0,((current??lower)-lower)/(upper-lower)*100))+'%'} as CSSProperties}
        title={'拖动范围 '+lower+' 至 '+upper+'，也可直接输入数值'}
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0)return;
          gesture.current={kind:'pointer'};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={()=>finish('pointer')} onPointerCancel={cancel}
        onLostPointerCapture={()=>{if(gesture.current?.kind==='pointer')cancel();}}
        onKeyDown={e=>{
          if(e.key==='Escape'&&gesture.current){e.preventDefault();e.stopPropagation();cancel();}
          if(rangeKeys.includes(e.key)&&!e.repeat)gesture.current={kind:'key'};
        }}
        onKeyUp={e=>{if(rangeKeys.includes(e.key))finish('key');}}
        onBlur={()=>finish('key')}
        onChange={e=>{
          const active=gesture.current;
          const n=e.target.valueAsNumber;
          if(!active){write(n);return;}
          if(active.cancelled)return;
          if(write(n,true)){active.last=n;setDraft(String(n));}
        }}/>
      <span>{upper}</span>
    </div>}
  </>;
}

function OptionRow({field,value,tree,strategy,disabled,onChange,onPreview,branches,groupReason}:Omit<Props,'onClose'>&{
  field:OptionField;branches:Map<string,string>;groupReason?:string;
}){
  const [error,setError]=useState('');
  const description=useId();
  const {key,label,type,choices}=field;
  const fallback=optionDefault(field,value,tree);
  const actual=value[key]??fallback;
  const changed=Object.hasOwn(value,key);
  const reason=optionReason(field,value,strategy);
  useEffect(()=>{setError('');},[reason,actual,changed]);
  const locked=disabled||!!reason;
  const missing=type==='stick'&&actual!=null&&!branches.has(String(actual));
  const defaultText=field.defaultLabel??(type==='boolean'?(fallback?'开':'关'):type==='stick'?'自动':
    choices?.find(c=>c.value===fallback)?.label??String(fallback??'不限'));
  function write(item:Scalar|undefined,preview=false){
    if(disabled)return false;
    const next={...value};
    if(item===undefined)delete next[key];
    else next[key]=item;
    try{validateOptions(next);}
    catch(e){setError(e instanceof Error?e.message:String(e));return false;}
    setError('');
    if(preview)onPreview(next);
    else if(value[key]!==item)onChange(next);
    return true;
  }
  return <div className="co-opt-row" data-option={key} data-modified={changed}>
    <div className="co-opt-control">
      <div className="co-opt-label" title={key}><strong>{label}</strong><code>{key}</code></div>
      {type==='boolean'?<input type="checkbox" aria-label={label} aria-describedby={description}
        checked={!!actual} disabled={locked} onChange={e=>write(e.target.checked)}/>:
        type==='enum'||type==='stick'?<select aria-label={label} aria-describedby={description} disabled={locked}
          value={typeof actual==='string'?actual:''} onChange={e=>write(e.target.value||undefined)}>
          {type==='stick'?<>
            <option value="">自动选择</option>
            {missing&&<option value={String(actual)} disabled>已失效 · {actual}</option>}
            {[...branches].map(([id,name])=><option key={id} value={id}>{name} · {id}</option>)}
          </>:choices?.map(c=><option key={c.value} value={c.value} disabled={!!c.reason}>
            {c.label}{c.reason?' · '+c.reason:''}
          </option>)}
        </select>:
        <Numeric field={field} description={description} actual={typeof actual==='number'?actual:undefined}
          disabled={locked} onPreview={onPreview} write={write} onError={setError}/>}
    </div>
    <div id={description}>
      <p>{field.description}</p>
      {reason&&reason!==groupReason&&<p className="co-opt-note">{reason}</p>}
      {missing&&<p className="co-opt-error">原骨枝已失效，请重新选择。</p>}
      {error&&<p className="co-opt-error" role="alert">未应用。{error}</p>}
    </div>
    {changed?<button type="button" className="co-opt-reset" aria-label={'重置'+label} disabled={disabled}
      onClick={()=>write(undefined)}><Icon name="undo"/>恢复默认 · {defaultText}</button>:
      field.defaultLabel&&<p>默认 · {field.defaultLabel}
        <button type="button" className="co-opt-fix" disabled={locked} onClick={()=>write(actual)}>固定当前值</button>
      </p>}
  </div>;
}

export default function Advanced(props:Props){
  const {value,tree,strategy,disabled,onChange,onClose}=props;
  const [group,setGroup]=useState<Group>('task');
  const [query,setQuery]=useState('');
  const [modified,setModified]=useState(false);
  const [filter,setFilter]=useState<Group|null>(null);
  const [folded,setFolded]=useState<Record<string,boolean>>({});
  const branches=useMemo(()=>branchLabels(tree),[tree]);
  const scroller=useRef<HTMLDivElement>(null);
  const term=normalize(query);
  const searching=!!term||modified;
  const selected=searching?filter:group;
  const changed=(field:OptionField)=>Object.hasOwn(value,field.key);
  const count=optionFields.filter(changed).length;
  const hits=optionFields.filter(f=>(!modified||changed(f))&&(!term||
    normalize([f.key,f.label,...groups[f.group],f.description].join(' ')).includes(term)));
  const shown=hits.filter(f=>!selected||f.group===selected);
  const layout=(f:OptionField)=>f.group==='task'||f.group==='packing';
  const packOnly=strategy==='auto'&&optionFields.some(f=>changed(f)&&layout(f));
  const inactive=strategy==='stack'&&shown.find(f=>layout(f)&&!f.reason);
  const groupReason=inactive?optionReason(inactive,value,strategy):undefined;
  useEffect(()=>{scroller.current?.scrollTo(0,0);setFolded({});},[selected,term,modified]);
  function clear(){setQuery('');setModified(false);setFilter(null);}
  return <section className="co-advanced wb-ranges" aria-label="高级选项" data-search={!!term}
    onKeyDown={e=>{
      if(e.nativeEvent.isComposing||e.altKey||e.metaKey||e.ctrlKey)return;
      e.stopPropagation();
      if(e.key==='Escape'){e.preventDefault();if(searching)clear();else onClose();}
    }}>
    <div className="co-opt-scroll" ref={scroller}>
      <div className="co-opt-tools">
        <div className="co-opt-title">
          <h2>高级选项</h2>
          <span aria-live="polite">{optionFields.length} 项{count?' · 已改 '+count:''}</span>
          <button type="button" disabled={disabled||!count} onClick={()=>onChange({})}>全部重置</button>
          <button type="button" aria-label="关闭高级选项" title="关闭高级选项" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m3 3 10 10M3 13 13 3"/></svg>
          </button>
        </div>
        <div className="co-opt-search">
          <label><Icon name="search"/><input type="search" aria-label="搜索高级选项" placeholder="搜索中文或参数名"
            value={query} onChange={e=>{setQuery(e.target.value);setFilter(null);}}
            onKeyDown={e=>{
              if(e.key!=='Enter'||e.nativeEvent.isComposing)return;
              e.preventDefault();
              const first=scroller.current?.querySelector<HTMLElement>('.co-opt-control :is(input,select):enabled');
              first?.focus();first?.scrollIntoView({block:'center'});
            }}/></label>
          <label><input type="checkbox" checked={modified} onChange={e=>{setModified(e.target.checked);setFilter(null);}}/>只看改动</label>
        </div>
        <div className="wb-segment" role="group" aria-label="高级选项分类">
          {order.map(key=><button type="button" key={key} aria-pressed={selected===key}
            title={groups[key][1]} disabled={searching&&selected!==key&&!hits.some(f=>f.group===key)}
            onClick={()=>searching?setFilter(filter===key?null:key):setGroup(key)}>{groups[key][0]}</button>)}
        </div>
      </div>
      {packOnly&&<p className="co-opt-prompt">已指定紧凑布局参数，自动布局只尝试紧凑布局。</p>}
      {groupReason&&<p className="co-opt-prompt">堆叠时保留任务与紧凑布局设置，切回紧凑布局生效。</p>}
      {!shown.length&&<div className="co-opt-empty"><p>{modified&&!count?'还没有改动。':'没有匹配的选项。'}</p>
        <button type="button" onClick={clear}>清除筛选</button></div>}
      {order.flatMap(id=>(id==='solver'?[false,true]:[false]).map(top=>{
        const rows=shown.filter(f=>f.group===id&&!!f.topLevel===top);
        if(!rows.length)return null;
        const all=fieldsOf(id).filter(f=>!!f.topLevel===top);
        const name=top?'顶层控制':groups[id][1],section=top?'top':id;
        return <section key={section} className="co-opt-group" aria-label={top?name:groups[id][0]+'参数'}>
          <div className="co-opt-heading">
            <button type="button" aria-expanded={!folded[section]} onClick={()=>setFolded({...folded,[section]:!folded[section]})}>
              <svg className="co-opt-chevron" width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden="true"><path d="m4 2 4 4-4 4"/></svg>
              {name} · {rows.length} 项
            </button>
            <button type="button" title={'重置「'+name+'」全部参数，包括筛选外的改动'}
              disabled={disabled||!all.some(changed)} onClick={()=>{
                const next={...value};
                for(const f of all)delete next[f.key];
                onChange(next);
              }}>重置本组</button>
          </div>
          {!folded[section]&&rows.map(field=><OptionRow key={field.key} {...props} field={field} branches={branches} groupReason={groupReason}/>)}
        </section>;
      }))}
    </div>
  </section>;
}
