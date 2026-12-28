import {useMemo,useRef,useState} from 'react';
import type {Doc,FlatFoldResult} from '../../core/types';
import {diagnose} from '../../core/diagnostics';
import {exportDocument} from '../../core/formats';
import {safeName,saveDownload} from '../../app/api';
import {readCreaseSource} from '../../app/projectImportTask';
import {selectProjectFile} from '../../app/selectProjectFile';
import {CREASE_FILE_ACCEPT} from '../../app/projectFileRouting';
import {assembleJoin,joinCenterDistance,joinChanges} from '../../app/hydrangeaJoinGeometry';
import {openJoinCopy,type JoinReturn} from '../../app/hydrangeaJoinReturn';
import {defaultJoinLayout,joinRuleLabels,type HydrangeaJoin,type JoinInput,type JoinLayout,type JoinPose,type JoinRule,type JoinSource,type JoinFrame,type JoinBox} from '../../app/hydrangeaJoinTypes';
import {unitCP,makeHydrangeaSolution,type HydrangeaCatalog,type HydrangeaLibrary,type HydrangeaSolution,type HydrangeaUnit} from '../../app/hydrangeaLibrary';
import DiagramEditorCPSourceDialog,{type EditorCPSources} from '../DiagramEditorCPSourceDialog';
import AppDialog from '../AppDialog';
import {useHydrangeaFold} from './useHydrangeaFold';
import HydrangeaFold from './HydrangeaFold';
import HydrangeaLayersDialog from './HydrangeaLayersDialog';
import HydrangeaJoinDrawing from './HydrangeaJoinDrawing';
import './HydrangeaJoinDialog.css';

type Props={
  restore?:JoinReturn;
  fromPair?:Omit<Draft,'saved'|'solution'>;
  library:HydrangeaLibrary;catalog:HydrangeaCatalog;selected?:HydrangeaUnit;
  onChange:(next:HydrangeaCatalog)=>void;onClose:()=>void;
  onAdopt:(doc:Doc)=>Promise<void>;editorCPSources?:EditorCPSources;
};
type Draft={
  saved?:HydrangeaJoin;
  first?:JoinSource;second?:JoinSource;rule:JoinRule;layout:JoinLayout;
  custom?:Doc;solution?:HydrangeaSolution;title:string;notes:string;
};
type Confirm={title:string;message:string;action:string;accept:()=>void};
const source=(u?:HydrangeaUnit):JoinSource|undefined=>u&&({unitId:u.id,name:u.name,revision:u.revision,cp:u.cp});
const initial=(units:HydrangeaUnit[],selected?:HydrangeaUnit):Draft=>{
  const first=units.find(u=>u.id===selected?.id)??units[0],second=units.find(u=>u!==first&&u.id!==first?.id&&u.referenceId&&first?.referenceId===u.referenceId)??units.find(u=>u.id!==first?.id)??first;
  const rule=first?.referenceId==='cfw-7'&&second?.referenceId==='cfw-7'?'strip':'direct';
  return {first:source(first),second:source(second),rule,layout:defaultJoinLayout(),title:'',notes:''};
};
const loaded=(r:HydrangeaJoin):Draft=>({saved:r,first:r.first,second:r.second,layout:r.layout,rule:r.rule,
  title:r.name,notes:r.notes,custom:r.rule==='custom'?r.cp:undefined,solution:r.solution});
const frameFrom=(l:JoinLayout):JoinFrame=>l.direction==='right'
  ?{width:32,height:16,first:[0,0,16],second:[16,0,16]}
  :{width:16,height:32,first:[0,0,16],second:[0,16,16]};
const coord=(v:number)=>Number.isFinite(v)?v:'';
function sameSource(a:JoinSource,b:JoinSource|undefined){
  return !!b&&a.unitId===b.unitId&&a.revision===b.revision&&JSON.stringify(a.cp)===JSON.stringify(b.cp);
}
const errorText=(e:unknown)=>e instanceof Error?e.message:'操作未完成，请重试。';
const distanceText=(d?:number)=>d===undefined?'中心距未确定':d===0?'中心重合':'中心距 '+Number(d.toFixed(4));
function line(r:HydrangeaJoin){
  return r.status==='failed'?'未通过':r.status==='verified'?distanceText(r.centerDistance):'待验证';
}
const descriptions:Record<JoinRule,string>={
  direct:'去掉中间的两条纸边，保留单元内折线。',
  hinge:'沿共边分三段，头尾各 1/8 山折，中间谷折。适合测试两朵是否会叠在一起。',
  strip:'各收去靠近接缝的 1/8，用谷、谷、山、山、山、山、谷、谷贯通。仅适用于截面匹配的单元。',
  custom:'载入同一排布下已改好的合并 CP。自动比对整张纸上的增删和山谷变化。'
};
export default function HydrangeaJoinDialog({library,catalog,selected,onChange,onClose,onAdopt,editorCPSources,restore,fromPair}:Props){
  const {entries:units,joins=[]}=catalog;
  const last=restore?joins.find(j=>j.id===restore.id):joins[0];
  const [draft,setDraft]=useState<Draft>(()=>fromPair??(last?loaded(last):initial(units,selected)));
  const [dirty,mark]=useState(false),[busy,lock]=useState(false),[query,filter]=useState('');
  const [error,fail]=useState(''),[notice,tell]=useState(fromPair?'花阵中的相邻两格已独立展开。保存连接会在单元库中新增一条记录。':restore&&(last?.revision!==restore.revision||last?.updated!==restore.updated)?'上次打开副本的记录已变更或删除，请核对两个来源。':''),[confirm,ask]=useState<Confirm>();
  const [editor,pickEditor]=useState(false),[adjust,adjustLayers]=useState<'front'|'back'>();
  const [verified,verify]=useState<FlatFoldResult>();
  const [compare,setCompare]=useState('');
  const file=useRef<HTMLInputElement>(null);
  const {first,second,rule,layout,custom,saved}=draft;
  const autoTitle=[first?.name,second?.name,joinRuleLabels[rule]].filter(Boolean).join(' · ').slice(0,120);
  const title=draft.title.trim()||autoTitle;
  const built=useMemo(()=>{
    if(!first||!second)return {issue:'请先在单元库中保存至少一个带 CP 的单元。'};
    try{return {assembly:assembleJoin(first.cp,second.cp,layout,rule,custom)};}
    catch(e){return {issue:errorText(e)};}
  },[first,second,rule,layout,custom]);
  const cp=built.assembly?.cp;
  const alternatives=useMemo(()=>joins.filter(row=>row.id!==saved?.id&&sameSource(row.first,first)&&sameSource(row.second,second)&&
    JSON.stringify(row.layout)===JSON.stringify(layout)),[joins,first,second,layout,saved]);
  const baseline=alternatives.find(j=>j.id===compare);
  const drawing=useMemo(()=>{
    if(!baseline||!cp)return {assembly:built.assembly};
    try{return {assembly:{before:baseline.cp,cp,changes:joinChanges(baseline.cp,cp)}};}
    catch(e){return {issue:errorText(e)};}
  },[baseline,cp,built.assembly]);
  const {fold,candidate}=useHydrangeaFold(cp,draft.solution);
  const result=fold.result;
  const valid=!!result&&result===verified&&!!candidate;
  const invalid=useMemo(()=>{
    if(!result||!cp)return false;
    if(result.layers.status==='no-solution')return true;
    if(result.geometry.status!=='invalid')return false;
    const {issues}=diagnose(cp);
    return !issues.some(i=>i.code==='issue-limit')&&issues.some(i=>i.severity==='error');
  },[result,cp]);
  const incomplete=!!result&&!invalid&&(result.geometry.status!=='ready'||result.layers.status!=='solved');
  const distance=useMemo(()=>{
    if(!cp||!result||!valid)return;
    try{return joinCenterDistance(result,cp,layout);}catch{return;}
  },[cp,result,valid,layout]);
  const selectedStatus=valid?distanceText(distance):invalid?'未通过平折':incomplete?'未验证':cp?'等待复核':'等待 CP';
  const canSave=!!cp&&!busy&&!!title&&(valid||(!draft.solution&&(invalid||incomplete)));
  const items=joins.filter(j=>[j.name,j.first.name,j.second.name,j.notes,joinRuleLabels[j.rule]].some(s=>s.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
  function load(d:Draft){setCompare('');setDraft(d);mark(false);fail('');tell('');}
  function edit(data:Partial<Draft>){setDraft(d=>({...d,...data}));mark(true);fail('');tell('');}
  function geometry(data:Partial<Draft>){setCompare('');edit({...data,solution:undefined});}
  function protect(action:()=>void){
    if(busy)return;
    if(!dirty){action();return;}
    ask({title:'放弃本次连接修改？',message:'本次调整尚未保存，继续将丢失这次修改。',action:'放弃修改',accept:action});
  }
  async function run(job:()=>Promise<void>){
    if(busy)return;
    lock(true);fail('');tell('');
    try{await job();}catch(e){fail(errorText(e));}finally{lock(false);}
  }
  function receive(doc:Doc){
    if(!first||!second)return;
    try{
      const custom=unitCP(doc);
      assembleJoin(first.cp,second.cp,layout,'custom',custom);
      ask({title:'确认接前的两个单元',message:'将「'+custom.name+'」作为「'+first.name+'」与「'+second.name+'」的接后图，按当前排布比对。'+
        (saved?'保存修改会更新「'+saved.name+'」。也可以另存接法。':'两个原单元不变。'),action:'比对变化',
        accept:()=>geometry({rule:'custom',custom})});
    }catch(e){fail(errorText(e));}
  }
  async function openFile(){
    const f=await selectProjectFile(file.current,'crease');
    if(f)receive((await readCreaseSource(f)).doc);
  }
  function save(asNew=false){
    if(!canSave||!first||!second||!cp||!result||!built.assembly)return;
    const data:JoinInput={name:title,notes:draft.notes,first,second,rule,layout,
      cp,changes:built.assembly.changes,status:valid?'verified':invalid?'failed':'unverified',
      message:valid?selectedStatus:result.geometry.status!=='ready'?result.geometry.message:result.layers.message,
      ...(valid?{solution:candidate,centerDistance:distance}:{})};
    void run(async()=>{
      const next=await library.saveJoin(data,asNew?undefined:saved);
      onChange(next);filter('');load(loaded(next.joins![0]));
      tell(valid?'已保存两份源 CP、连接变化与层序。':invalid?'已记录未通过的接法及原因。':'已保存为未验证记录。');
    });
  }
  function remove(r:HydrangeaJoin){
    ask({title:'删除这条连接记录？',message:'删除「'+r.name+'」不会改动两个源单元。',action:'删除连接',accept:()=>void run(async()=>{
      const next=await library.removeJoin(r);onChange(next);
      load(next.joins?.[0]?loaded(next.joins[0]):initial(next.entries,selected));tell('已删除连接记录。');
    })});
  }
  function selectUnit(k:'first'|'second'){
    const a=draft[k],p=layout[k],key=k==='first'?'A':'B',label='单元 '+key;
    const now=units.find(u=>u.id===a?.unitId);
    const stale=a&&(!now||now.revision!==a.revision||now.name!==a.name||JSON.stringify(now.cp)!==JSON.stringify(a.cp));
    const pose=(z:Partial<JoinPose>)=>geometry({layout:{...layout,[k]:{...p,...z}}});
    const frame=layout.frame;
    return <div className="hj-source">
      <label>{label}<select aria-label={label} value={stale?'':a?.unitId??''} onChange={e=>{
        const u=units.find(t=>t.id===e.target.value);if(u)geometry({[k]:source(u)});
      }}>
        {stale&&<option value="">{a.name}（已存快照）</option>}
        {units.map(u=><option key={u.id} value={u.id}>{u.name}{u.family?' · '+u.family:''}</option>)}
      </select></label>
      <div className="hj-pose">
        <select aria-label={label+'旋转'} value={p.turn} onChange={e=>pose({turn:Number(e.target.value) as JoinPose['turn']})}>
          {[0,1,2,3].map(n=><option key={n} value={n}>旋转 {90*n}°</option>)}
        </select>
        <button type="button" aria-label={label+'山谷对调'} aria-pressed={p.flip} onClick={()=>pose({flip:!p.flip})}>山谷对调</button>
      </div>
      {frame&&<div className="hj-coords">{['左','上','边长'].map((text,i)=>
        <label key={text}>{text}<input type="number" min={i===2?0.000001:0} step="any" aria-label={label+text} value={coord(frame[k][i])}
          onChange={e=>{const next:JoinBox=[...frame[k]];next[i]=e.target.valueAsNumber;
            geometry({layout:{...layout,frame:{...frame,[k]:next}}});}}/></label>)}</div>}
      {stale&&<small>沿用第 {a.revision} 版快照。{now?'可重新选择当前版本。':'当前库中没有这份来源。'}</small>}
    </div>;
  }
  return <AppDialog title="紫阳花单元连接" className="hj-dialog" size="workspace" bodyClassName="hj-body"
    onClose={()=>protect(onClose)} closeDisabled={busy} busy={busy} data-hydrangea-joins="" data-svg-crease-drop=""
    onDrop={e=>{e.preventDefault();e.stopPropagation();const f=e.dataTransfer.files[0];if(f&&!busy)void run(async()=>receive((await readCreaseSource(f)).doc));}}
    onDragOver={e=>{e.preventDefault();e.stopPropagation();}}
    onKeyDown={e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!editor&&!adjust&&!confirm&&(!saved||dirty))save();}}}
    footer={<>
      <div className="hj-feedback" role={error?'alert':'status'}>{error||notice||(dirty?'连接有未保存的修改。':'连接随单元库全库备份保存，原单元保持不变。')}</div>
      {saved&&<button type="button" disabled={busy} className="is-danger" onClick={()=>remove(saved)}>删除连接</button>}
      {saved&&<button type="button" disabled={!canSave} onClick={()=>save(true)}>另存接法</button>}
      <button type="button" className="primary" disabled={!canSave||!!saved&&!dirty} onClick={()=>save()}>{saved?'保存修改':invalid?'记录未通过的接法':incomplete?'保存未验证记录':'保存连接'}</button>
    </>}>
    <div className="hj-history">
      <div><strong>连接记录 · {joins.length}</strong><button disabled={busy||!units.length} onClick={()=>protect(()=>load(initial(units,selected)))}>新建连接</button></div>
      <input type="search" aria-label="搜索连接" placeholder="名称、单元或接法" value={query} onChange={e=>filter(e.target.value)}/>
      <section className="hj-list" aria-label="已保存的连接">
        {!items.length&&<p>{joins.length?'没有匹配的连接。':'选择两个单元，试好接法后保存在这里。同一对单元可以保存多种接法。'}</p>}
        {items.map(j=><button key={j.id} data-join-id={j.id} aria-pressed={saved?.id===j.id} disabled={busy}
          onClick={()=>{if(saved?.id!==j.id)protect(()=>load(loaded(j)));}}>
          <strong>{j.name}</strong><span>{j.first.name} {j.layout.frame?'＋':j.layout.direction==='right'?'→':'↓'} {j.second.name}</span>
          <small>{j.layout.frame?'自由定位':joinRuleLabels[j.rule]} · 上次{line(j)}</small>
        </button>)}
      </section>
      <button disabled={busy} onClick={()=>protect(()=>void run(async()=>{
        const data=await library.catalog();onChange(data);
        const same=data.joins?.find(j=>j.id===saved?.id)??data.joins?.[0];
        load(same?loaded(same):initial(data.entries,data.entries.find(e=>e.id===selected?.id)));
        tell('已刷新连接和单元。');
      }))}>刷新记录</button>
    </div>
    <div className="hj-main">
      <div className="hj-strip"><strong>{layout.frame?'自由定位':layout.direction==='right'?'左 A · 右 B':'上 A · 下 B'}</strong>
        <span>{layout.frame?'母纸 '+coord(layout.frame.width)+' × '+coord(layout.frame.height):'单元边长 160'}</span>
        {!!alternatives.length&&<label className="hj-baseline">比较基准<select aria-label="比较基准" value={baseline?.id??''} onChange={e=>setCompare(e.target.value)}>
          <option value="">接前原图</option>
          {alternatives.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
        </select></label>}
        <b data-join-result={valid?'verified':invalid?'failed':'waiting'} data-distance={distance} className={invalid||distance===0?'hj-warn':''}>{selectedStatus}</b>
      </div>
      {drawing.assembly&&cp?<div className="hj-panes">
        <HydrangeaJoinDrawing key={baseline?.id??'original'} assembly={drawing.assembly} layout={layout} comparing={!!baseline}/>
        <div className="hyd-cp-fold hj-fold"><HydrangeaFold doc={cp} side="front" fold={fold} busy={busy} onAdjust={adjustLayers} onVerified={verify}/></div>
      </div>:<p className="hj-empty" role="status">{drawing.issue??built.issue}</p>}
      <div className="hj-strip">
        <span>{drawing.assembly?(baseline?'相对所选接法 · ':'')+drawing.assembly.changes.length+' 段发生变化':'待生成连接'}</span>
        <button type="button" disabled={busy||!cp} onClick={()=>void run(async()=>{
          if(!cp)return;const data=exportDocument(cp,'cp',{cpCoordinates:'original'});
          const reply=await saveDownload(new Blob([data.text],{type:'text/plain'}),safeName(title)+'.cp');
          if(reply.status!=='cancelled')tell('已导出连接后的 CP。');
        })}>导出接后 CP</button>
        <button type="button" disabled={busy||!cp||!saved||dirty} title="请先保存当前连接，回来后可读入编辑好的 CP 比对" onClick={()=>void run(async()=>{
          if(!cp||!saved)return;
          await openJoinCopy(saved,()=>onAdopt(unitCP(cp,title)));
        })}>打开折痕副本</button>
      </div>
    </div>
    <fieldset className="hj-fields" disabled={busy}>
      <label>连接名称<input aria-label="连接名称" maxLength={120} placeholder={autoTitle} value={draft.title} onChange={e=>edit({title:e.target.value})}/></label>
      <label>排列<select aria-label="排列" value={layout.frame?'frame':layout.direction} onChange={e=>{
        if(e.target.value==='frame')geometry({layout:{...layout,frame:frameFrom(layout)},rule:rule==='custom'?rule:'direct'});
        else geometry({layout:{...layout,frame:undefined,direction:e.target.value as JoinLayout['direction']}});
      }}>
        <option value="right">左右拼接</option><option value="below">上下拼接</option><option value="frame">自由定位与搭接</option>
      </select></label>
      {layout.frame&&<>
        <div className="hj-coords">{(['width','height'] as const).map((axis,i)=><label key={axis}>{i?'母纸高':'母纸宽'}<input
          type="number" min={0.000001} step="any" value={coord(layout.frame![axis])} onChange={e=>geometry({layout:{...layout,frame:{...layout.frame!,[axis]:e.target.valueAsNumber}}})}/></label>)}</div>
        <button onClick={()=>geometry({layout:{...layout,frame:{width:48,height:48,first:[0,0,26],second:[22,22,26]}}})} type="button">套用 48 格对角搭接</button>
        <small>左上角为原点，向右、向下量距离。虚框表示两张源 CP，纸边取母纸外框。</small>
      </>}
      {selectUnit('first')}{selectUnit('second')}
      <label>接法<select aria-label="接法" value={rule} onChange={e=>geometry({rule:e.target.value as JoinRule})}>
        {Object.entries(joinRuleLabels).filter(([r])=>!layout.frame||r==='direct'||r==='custom').map(([r,t])=><option key={r} value={r}>{layout.frame&&r==='direct'?'合并重合线':t}</option>)}
      </select></label>
      <small>{layout.frame&&rule==='direct'?'合并重合的同向折痕，检查山谷冲突。':descriptions[rule]}</small>
      <div className="hj-pose"><button type="button" onClick={()=>void run(openFile)}>读入接后 CP</button>
        {editorCPSources&&<button type="button" onClick={()=>pickEditor(true)}>从编辑区获取</button>}</div>
      <input type="file" ref={file} aria-label="连接结果文件" hidden accept={CREASE_FILE_ACCEPT} onChange={e=>{
        const f=e.target.files?.[0];e.target.value='';if(f)void run(async()=>receive((await readCreaseSource(f)).doc));
      }}/>
      <label>备注<textarea aria-label="连接备注" maxLength={4000} rows={3} value={draft.notes}
        placeholder="记录收边、露瓣或实折差异" onChange={e=>edit({notes:e.target.value})}/></label>
      {saved&&<small>上次记录 · {saved.message||line(saved)}</small>}
      {draft.solution&&incomplete&&<button type="button" onClick={()=>edit({solution:undefined})}>不带旧层序重算</button>}
      {saved&&dirty&&<button type="button" onClick={()=>protect(()=>load(loaded(saved)))}>恢复已存接法</button>}
    </fieldset>
    {editor&&editorCPSources&&<DiagramEditorCPSourceDialog sources={editorCPSources} target="单元连接" onClose={()=>pickEditor(false)} onApply={doc=>{pickEditor(false);receive(doc);}}/>}
    {adjust&&result?.layers.status==='solved'&&<HydrangeaLayersDialog result={result} side={adjust} close={()=>adjustLayers(undefined)}
      apply={r=>{adjustLayers(undefined);edit({solution:makeHydrangeaSolution('已调层序',r)});}}/>}
    {confirm&&<AppDialog title={confirm.title} size="small" onClose={()=>ask(undefined)} footer={<>
      <button onClick={()=>ask(undefined)}>取消</button><button className="is-danger" onClick={()=>{ask(undefined);confirm.accept();}}>{confirm.action}</button>
    </>}><p>{confirm.message}</p></AppDialog>}
  </AppDialog>;
}
