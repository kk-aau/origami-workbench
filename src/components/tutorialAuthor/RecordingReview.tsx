import {useState,type ReactNode} from 'react';
import {frameLabel} from '../../tutorial/workFrames';
import {workDifference} from '../../tutorial/author/workEditing';
import {catalog} from '../../tutorial/author/draft';
import {maxRecordingCandidates,type Candidate} from '../../tutorial/author/recordingCandidates';
import {recordingReviewSummary} from './recordingReviewSummary';
import {presetFor,presetInfo} from '../../tutorial/author/presets';
import type {RecordingStatus} from '../../tutorial/author/recording';
type Props={rows:Candidate[];set:(v:Candidate[])=>void;status:RecordingStatus;confirm:(graph:boolean)=>Promise<void>;repick:(row:Candidate)=>Promise<void>;busy:boolean;children?:ReactNode};
export function RecordingReview({rows,set,status,confirm,repick,busy,children}:Props){
 const [filter,show]=useState('all'),[graph,allowGraph]=useState(false),[error,say]=useState(''),[openKey,setOpenKey]=useState<number>();
 const retained=new Set(rows.filter(r=>r.include).map(r=>r.key));
 const summary=recordingReviewSummary(rows),over=summary.chosen>maxRecordingCandidates;
 const first=summary.first;
 const missing=rows.filter(r=>r.include&&r.producer!==undefined&&!retained.has(r.producer));
 const matches=(r:Candidate)=>filter==='all'||filter==='issues'&&!!r.issue||filter==='enabled'&&r.include||filter==='undone'&&r.issue.includes('撤销')||filter==='failed'&&r.fact.action.kind==='solve'&&!r.fact.action.solved;
 const dynamic=rows.some(r=>r.include&&!r.manual&&r.producer!==undefined);
 function update(key:number,obj:Partial<Candidate>){set(rows.map(r=>r.key===key?{...r,...obj}:r));}
 function merge(i:number){
  const row=rows[i],prev=rows.slice(0,i).filter(r=>r.include).at(-1);if(!prev||row.fact.area!==prev.fact.area||row.fact.viewport!==prev.fact.viewport||row.producer!==undefined||prev.producer!==undefined||!row.manual){say('请先将本条明确设为观察说明，再合并到同视口的前一步。');return;}
  update(row.key,{group:prev.group??prev.key});say('');
 }
 function split(row:Candidate){
  if(row.group){update(row.key,{group:undefined});return;}
  const key=Math.max(0,...rows.map(r=>r.key))+1,idx=rows.indexOf(row),next=[...rows];
  next.splice(idx,0,{...row,key,name:'观察 · '+row.name,manual:true,group:undefined,issue:'',include:true,detector:'',config:{},producer:undefined});set(next);
 }
 return <section aria-label="录制候选审阅" data-record-summary={JSON.stringify(status)}>
 <div className="record-draft-preview">
  <div className="record-draft-count" role="status"><strong>预计生成 {summary.steps} 步</strong><span>已选择 {summary.chosen} 项，未选 {summary.excluded} 项。{summary.pending>0&&`已选操作中有 ${summary.pending} 项还要配置。`}</span></div>
  {first?<div className="record-first-step"><b>第 1 步 · {first.name||'请填写步骤名称'}</b>
   <p>学员提示示例　{first.text||first.name||'请填写提示文字'}</p></div>
   :<p>{rows.length?'请至少勾选一项可独立生成的操作。':'没有录到操作。请放弃本次录制，重新演示一次。'}</p>}
  {summary.reasons.length>0&&<div className="record-skipped"><b>未纳入的原因</b>{summary.reasons.map(text=><p key={text}>{text}</p>)}</div>}
 </div>
 {over&&<div><p role="alert">一次最多生成 {maxRecordingCandidates} 项，请调整选择。未选操作仍保留在审阅列表中。</p>
  <button disabled={busy} onClick={()=>{let count=0;set(rows.map(row=>row.include&&++count>maxRecordingCandidates?{...row,include:false}:row));}}>仅选择已选中的前 {maxRecordingCandidates} 项</button>
 </div>}
 {missing.length>0&&<p role="alert">{missing.map(r=>r.name).join('、')} 缺少已纳入的绘线来源，请恢复来源或修改候选。</p>}
 {children}
 <label>显示<select value={filter} onChange={e=>show(e.target.value)}><option value="all">全部操作</option><option value="issues">待配置或已撤销</option><option value="undone">已撤销</option><option value="failed">失败的提交</option><option value="enabled">将生成的步骤</option></select></label>
 <ol>{rows.map((r,i)=>!matches(r)?null:<li key={r.key} data-candidate={r.key}>
 <label><input type="checkbox" aria-label={'纳入 '+r.name} checked={r.include} onChange={e=>update(r.key,{include:e.target.checked})}/>{r.name}</label>
 {r.fact.work&&<p className="record-state">操作前　{frameLabel(r.fact.work.before)}{r.fact.work.after&&<><br/>操作后　{frameLabel(r.fact.work.after)} · {workDifference(r.fact.work.before,r.fact.work.after)}</>}</p>}
 {r.issue&&<span> · {r.issue}</span>}{r.producer&&<span> · 引用绘线 #{r.producer}</span>}{r.group&&<span> · 已合并</span>}
 <details open={openKey===r.key}><summary onClick={e=>{e.preventDefault();setOpenKey(openKey===r.key?undefined:r.key);}}>证据与参数</summary>
 <details><summary>查看原始记录</summary><pre data-record-fact>{JSON.stringify(r.fact)}</pre></details>
 {openKey===r.key&&<div className="record-selected"><p>第 {r.fact.seq} 项 · {r.fact.area==='diagram'?'折序绘图':'折痕编辑'}
 {r.targets.filter(t=>t.kind==='ui').map(t=><span key={t.id}> · 控件 ID <code>{String(t.locator.anchor)}{t.locator.itemKey?' / '+String(t.locator.itemKey):''}</code></span>)}</p>
 <label>步骤名称<input value={r.name} maxLength={160} onChange={e=>update(r.key,{name:e.target.value})}/></label>
 <label>提示文字<textarea aria-label="提示文字" value={r.text} maxLength={4096} onChange={e=>update(r.key,{text:e.target.value})}/></label>
 <p>{r.manual?'手动继续':presetInfo(presetFor(r.detector,r.config.direction)).purpose}</p>
 {Object.keys(r.config).map(k=><label key={k}>{catalog.registry.get(r.detector).properties?.[k]?.label??k}<input value={String(r.config[k])} onChange={e=>{const v=r.config[k];update(r.key,{config:{...r.config,[k]:typeof v==='number'?Number(e.target.value):typeof v==='boolean'?e.target.value==='true':e.target.value}});}}/></label>)}
 <label><input type="checkbox" checked={!!r.manual} onChange={e=>update(r.key,{manual:e.target.checked,group:undefined})}/>改为手动观察</label>
 <button disabled={busy||!!r.producer} onClick={()=>void repick(r).catch(err=>say(String(err)))}>在工作区重新拾取</button><button disabled={!i} onClick={()=>{const v=[...rows];[v[i-1],v[i]]=[v[i],v[i-1]];set(v);}}>上移候选</button>
 <button onClick={()=>merge(i)}>合并到前一步</button><button onClick={()=>split(r)}>{r.group?'拆开组合':'拆出观察步骤'}</button><button onClick={()=>set(rows.filter(item=>item.key!==r.key))}>删除候选</button></div>}</details></li>)}</ol>
 <details className="record-source"><summary>录制来源与工程摘要</summary>
  <p>等待审阅 · {status.count} 条事实 · {status.area==='edit'?'折痕编辑':'折序绘图'}</p>
  {status.sources.map(source=><p key={source.workspace}>{source.workspace==='edit'?'折痕编辑':'折序绘图'} · {source.document}<br/>起始工程摘要 <code>{source.hash}</code></p>)}
 </details>
 {dynamic&&<label><input type="checkbox" checked={graph} onChange={e=>allowGraph(e.target.checked)}/>使用图 Schema 3，引用学员自己画出的折痕</label>}
 <button className="record-confirm" disabled={busy||dynamic&&!graph||!!missing.length||!summary.chosen||over} onClick={()=>void confirm(graph).catch(err=>say(String(err)))}>确认生成可编辑草稿</button>{error&&<p role="alert">{error}</p>}</section>;
}
