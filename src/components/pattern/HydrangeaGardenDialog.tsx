import {useEffect,useMemo,useRef,useState} from 'react';
import type {Doc,FlatFoldResult} from '../../core/types';
import {exportDocument} from '../../core/formats';
import {safeName,saveDownload} from '../../app/api';
import {openGardenCopy,takeGardenReturn} from '../../app/hydrangeaJoinReturn';
import {categoryKey,categorySubset} from '../../app/hydrangeaCategories';
import {
  HydrangeaLibrary,encodeCatalog,makeHydrangeaSolution,sameHydrangeaSolution,unitCP,
  type HydrangeaCatalog,type HydrangeaUnit,type HydrangeaSolution,type UnitInput
} from '../../app/hydrangeaLibrary';
import {gardenPresets,gardenPlanner,gardenTarget,gardenPair,type GardenDesign} from '../../app/hydrangeaGarden';
import {cornerPlanner,cornerTarget,sameCorners,sameTarget,type FlowerTarget} from '../../app/hydrangeaCorner';
import {checkCorners} from '../../app/hydrangeaCornerCheck';
import CornerBoard,{CornerDetails,CornerOverlay} from './HydrangeaCornerBoard';
import {checkGarden} from '../../app/hydrangeaGardenCheck';
import {gardenCellLabel} from '../../app/hydrangeaGardenTypes';
import AppDialog from '../AppDialog';
import type {EditorCPSources} from '../DiagramEditorCPSourceDialog';
import HydrangeaJoinDialog from './HydrangeaJoinDialog';
import {GardenBoard,GardenMarkers,GardenSeams} from './HydrangeaGardenBoard';
import HydrangeaLayersDialog from './HydrangeaLayersDialog';
import HydrangeaPreview from './HydrangeaPreview';
import {useHydrangeaFold} from './useHydrangeaFold';
import './HydrangeaGardenDialog.css';

interface Props{
  editorCPSources?:EditorCPSources;
  initial?:HydrangeaUnit;onClose:()=>void;onAdopt:(doc:Doc)=>Promise<void>;
  onSaved?:(catalog:HydrangeaCatalog,item:HydrangeaUnit)=>void;
}
type Layout={target:FlowerTarget;solutions?:HydrangeaSolution[];swap:boolean};
type History={past:Layout[];now:Layout;future:Layout[]};
const start=(item?:HydrangeaUnit):Layout=>({
  target:item?.work?.corners?cornerTarget(item.work.corners):item?.work?.garden?gardenTarget(item.work.garden):gardenPresets[0].target,
  swap:!!item?.swapSides,solutions:item?.solutions,
});
const empty:HydrangeaCatalog={entries:[],categories:[]};
const message=(e:unknown)=>e instanceof Error?e.message:'操作未完成，请重试。';
const sizes=(w:number,h:number)=>Math.round(w*100)/100+' × '+Math.round(h*100)/100;
const path=['紫阳花设计'];
const forecast=(design:GardenDesign)=>{
  const {gapX,gapY}=design.plan;
  return [design.cols>1?'横向 '+(40+20*gapX):'',design.rows>1?'纵向 '+(40+20*gapY):''].filter(Boolean).join(' · ');
};

function Connections({design,close,inspect}:{design:GardenDesign;close:()=>void;inspect:(index:number)=>void}){
  const basic=design.plan.cells[0][0].rings===1;
  return <AppDialog title="连接明细" onClose={close} bodyClassName="hg-details" size="large">
    <p>相邻单元各收去一格纸边。{basic?'方瓣 C 按谷、山、山、谷接四线。':'递归花和留白格按两谷、四山、两谷接八线。'}
      密排时端点直接相接，留有间隔时延长折线。所有单元共用一张纸的外边界。</p>
    <table><thead><tr><th>起点</th><th>方向</th><th>相邻单元</th><th>接法</th><th>库内相同接法</th><th>双拼</th></tr></thead>
      <tbody>{design.seams.map(({r,c,vertical,first,second,gap,record},i)=><tr key={i}>
        <td>{r+1} 行 {c+1} 列</td><td>{vertical?'向下':'向右'}</td>
        <td>{gardenCellLabel(first)} ＋ {gardenCellLabel(second)}</td>
        <td>{gap?(basic?'四':'八')+'线 · '+gap+' 格':'端点相接'}</td><td>{record??'—'}</td>
        <td><button type="button" data-hg-seam={i} onClick={()=>inspect(i)}>查看变化</button></td>
      </tr>)}</tbody>
    </table>
    <small>匹配时逐条比对双拼的山谷线和纸边。整张花阵会独立求解层序。</small>
  </AppDialog>;
}

export default function HydrangeaGardenDialog({initial,onClose,onSaved,onAdopt,editorCPSources}:Props){
  const library=useMemo(()=>new HydrangeaLibrary(undefined,'work'),[]);
  const unitLibrary=useMemo(()=>new HydrangeaLibrary(),[]);
  const [latest,setLatest]=useState<HydrangeaCatalog>();
  const [pair,openPair]=useState<ReturnType<typeof gardenPair>>();
  const [units,setUnits]=useState<HydrangeaCatalog>();
  const [collection,setCollection]=useState<HydrangeaCatalog>(empty);
  const resume=useRef<ReturnType<typeof takeGardenReturn>|null>(null);
  const [warning,warn]=useState('');
  const [origin,setOrigin]=useState(initial);
  const [saved,setSaved]=useState(initial);
  const [name,title]=useState(initial?.name??'');
  const [history,record]=useState<History>(()=>({past:[],now:start(initial),future:[]}));
  const {past,now,future}=history,{target,solutions,swap}=now;
  const [clean,markClean]=useState(now);
  const dirty=name!==(saved?.name??'')||!sameTarget(target,clean.target)||swap!==clean.swap||solutions!==clean.solutions;
  const [focus,highlight]=useState<[number,number]>();
  const [marks,showMarks]=useState(false),[seams,showSeams]=useState(false);
  const [verified,verify]=useState<FlatFoldResult>();
  const [busy,lock]=useState(false),active=useRef(false);
  const [error,fail]=useState(''),[notice,tell]=useState('');
  const [adjust,adjustLayers]=useState<'front'|'back'>();
  const [details,inspect]=useState(false);
  const [confirmation,confirm]=useState<()=>void>();
  useEffect(()=>{
    let live=true;
    void Promise.allSettled([unitLibrary.catalog(),library.catalog()]).then(async([u,w])=>{
      if(!live)return;
      let advisory='';
      if(!initial&&w.status==='fulfilled'){
        try{
          const mark=await(resume.current??=takeGardenReturn());
          if(!live)return;
          if(mark){
            const item=w.value.entries.find(x=>x.id===mark.id);
            if(item&&(item.work?.garden||item.work?.corners)&&item.revision===mark.revision&&item.updated===mark.updated){
              load(item);
              tell('已回到「'+item.name+'」的原始布局，折痕副本独立保留。');
            }else advisory='上次打开副本的作品已变更或删除，请从列表重新选择。';
          }
        }catch(e){advisory='未能读取上次的作品位置。'+message(e);}
      }
      if(!live)return;
      setUnits(u.status==='fulfilled'?u.value:empty);
      if(w.status==='fulfilled')setCollection(w.value);
      warn([advisory,u.status==='rejected'?'单元库读取失败，暂用几何构造。'+message(u.reason):'',
        w.status==='rejected'?'作品库读取失败。'+message(w.reason):''].filter(Boolean).join(' '));
    });
    return ()=>{live=false;};
  },[library,unitLibrary,initial]);
  const planner=useMemo(()=>units&&gardenPlanner(units,origin?.work),[units,origin]);
  const corners=useMemo(()=>units&&cornerPlanner(units,origin?.work),[units,origin]);
  const cornerMode='cornerIds' in target;
  const draft=useMemo(()=>{
    try{return {design:cornerMode?corners?.compose(target):planner?.(target)};}
    catch(e){return {issue:message(e)};}
  },[planner,corners,cornerMode,target]);
  const {design,issue}=draft;
  const cp=design?.cp;
  const labels=design?.kind==='corners'?design.sources.map(row=>row.map(s=>s.number)):
    design?.plan.cells.map(row=>row.map(({rings:n})=>n===0?'空':n===1?'C':n))??[];
  const suggested=design?.kind==='corners'?design.match?.name??'四角拼花':
    gardenPresets.find(p=>sameTarget(p.target,target))?.name??cp?.name??'紫阳花阵';
  const workName=name.trim()||suggested;
  // Drop the previous result in the same render that changes the layout.
  // Drawing a stroke only triggers one full solve, after the pointer is released.
  const [settled,settle]=useState<Doc>();
  useEffect(()=>{
    if(!cp)return;
    const timer=window.setTimeout(()=>settle(cp),160);
    return ()=>window.clearTimeout(timer);
  },[cp]);
  const {fold,candidate}=useHydrangeaFold(cp===settled?cp:undefined,solutions?.[0],true);
  const {result}=fold;
  const check=useMemo(()=>{
    if(!result||!candidate||!design)return;
    if(design.kind==='corners')return checkCorners(result,design.cp,design.centers,fold.source);
    return checkGarden(result,design.cp,design.centers,design.plan.gapX,design.plan.gapY,fold.source);
  },[design,candidate,result,fold.source]);
  const valid=!!candidate&&!!check?.ok&&verified===result&&!!result;
  const canSave=valid&&!busy;
  const designs=collection.entries.filter(item=>item.work?.garden||item.work?.corners);
  function clear(){fail('');tell('');}
  function protect(action:()=>void){if(busy)return;if(dirty)confirm(()=>action);else action();}
  function load(item?:HydrangeaUnit){
    const layout=start(item);
    setOrigin(item);setSaved(item);title(item?.name??'');
    markClean(layout);record({now:layout,past:[],future:[]});highlight(undefined);clear();
  }
  function push(next:Layout){
    clear();record({past:[...past,now],now:next,future:[]});
  }
  function change(next:FlowerTarget){
    if(sameTarget(next,target))return;
    // A saved solution is tied to the exact face enumeration of that sheet.
    const prior=past.slice().reverse().find(layout=>sameTarget(layout.target,next));
    const restored=prior?prior.solutions:sameTarget(next,clean.target)?clean.solutions:undefined;
    push({target:next,swap,solutions:restored});
  }
  function undo(){if(past.length){clear();record({past:past.slice(0,-1),now:past[past.length-1],future:[now,...future]});}}
  function redo(){if(future.length){clear();record({past:[...past,now],now:future[0],future:future.slice(1)});}}
  function applyLayers(next:FlatFoldResult){
    adjustLayers(undefined);
    try{
      const previous=solutions??(candidate?[candidate]:[]);
      let n=previous.length+1;
      while(previous.some(s=>s.name==='方案 '+n))n++;
      const choice=makeHydrangeaSolution('方案 '+n,next);
      const existing=previous.find(s=>sameHydrangeaSolution(s,choice));
      if(existing===previous[0]&&existing)return;
      push({...now,solutions:[existing??choice,...previous.filter(s=>s!==existing)]});
    }catch(e){fail(message(e));}
  }
  async function run(task:()=>Promise<void>){
    if(active.current)return;
    active.current=true;lock(true);clear();
    try{await task();}catch(e){fail(message(e));}finally{active.current=false;lock(false);}
  }
  function save(copy=false){
    if(!design||!candidate||!canSave||(!copy&&saved&&!dirty))return;
    void run(async()=>{
      const previous=copy?undefined:saved;
      const input:UnitInput={
        name:copy&&saved?.name===workName?workName.slice(0,115)+' · 副本':workName,
        family:saved?.family??'紫阳花设计',category:previous?previous.category:categoryKey(path),
        notes:saved?.notes??'',side:saved?.side??'front',depth:saved?.depth??null,swapSides:swap,
        cp:design.cp,solutions:[candidate,...(solutions?.slice(1)??[])],
        work:{author:saved?.work?.author??'',units:design.units,manualUnitIds:design.manualUnitIds,
          ...(design.kind==='corners'?{corners:design.plan}:{garden:design.plan})}
      };
      const collection=await library.saveUnit(input,previous,previous?undefined:path);
      const item=collection.entries[0];
      setCollection(collection);setSaved(item);title(item.name);markClean(now);
      onSaved?.(collection,item);
      tell('已保存「'+item.name+'」到作品库，可继续编辑花位。');
    });
  }
  function output(mode:'cp'|'work'){
    if(!cp||mode==='work'&&(!saved||dirty))return;
    void run(async()=>{
      const raw=mode==='cp'?exportDocument(cp,'cp',{cpCoordinates:'original'}).text:encodeCatalog(categorySubset(collection,[saved!]),'work');
      const out=await saveDownload(new Blob([raw],{type:mode==='cp'?'text/plain':'application/json'}),
        safeName(workName)+(mode==='cp'?'.cp':'.hydrangea.json'));
      if(out.status!=='cancelled')tell(mode==='cp'?'已导出整张 CP。':'已导出作品，包含花位、单元快照和层序。');
    });
  }
  const status=valid?'全部 '+(design!.rows*design!.cols)+' 个位置吻合，双面已验证':
    check&&!check.ok?check.message:!design?'':!candidate&&result?'请检查平折结果。':'正在核对花位、层序和双面…';
  const board={disabled:busy||!units,change,highlight,undo,redo,canUndo:!!past.length,canRedo:!!future.length};
  function switchMode(corner:boolean){
    if(corner===cornerMode)return;
    const remembered=past.slice().reverse().find(s=>('cornerIds' in s.target)===corner);
    if(remembered)push(remembered);
    else if(!corner)change(gardenPresets[0].target);
    else if(corners?.choices.length)change(sameCorners(corners.choices[0].unit.id));
  }
  const hasSeams=design?.kind==='corners'||!!design?.seams.length;
  return <AppDialog title="紫阳花设计" className="hg-dialog" size="workspace" bodyClassName="hg-body"
    busy={busy} closeDisabled={busy} onClose={()=>protect(onClose)} data-hydrangea-garden=""
    onKeyDown={e=>{
      if(!(e.ctrlKey||e.metaKey)||e.nativeEvent.isComposing)return;
      const key=e.key.toLowerCase();
      if(key==='s'){e.preventDefault();save();return;}
      if(busy||e.target instanceof HTMLInputElement)return;
      if(key==='z'||key==='y'){e.preventDefault();if(key==='y'||e.shiftKey)redo();else undo();}
    }}
    footer={<>
      <div className="hg-status" role={error||warning?'alert':'status'}>{error||notice||warning||
        (busy?'正在处理…':dirty?'花阵有未保存的修改。':saved?'已保存在作品库 · 第 '+saved.revision+' 版':'保存作品会保留布局、单元快照和层序。')}</div>
      {saved&&<button type="button" disabled={!canSave} onClick={()=>save(true)}>另存作品</button>}
      <button type="button" className="primary" disabled={!canSave||!!saved&&!dirty} onClick={()=>save()}>{saved?'保存修改':'保存到作品库'}</button>
    </>}>
    <div className="hg-aside">
      <div className="hg-mode" aria-label="设计方式" role="group">
        <button type="button" disabled={busy} aria-pressed={!cornerMode} onClick={()=>switchMode(false)}>花阵</button>
        <button type="button" disabled={busy||!corners?.choices.length} aria-pressed={cornerMode} onClick={()=>switchMode(true)}
          title={corners?.choices.length?'使用 26 格角花在同一张纸上搭接':'单元库还没有符合四格搭接规则的角花'}>四角拼花</button>
      </div>
      {cornerMode?<CornerBoard {...board} target={target} choices={corners?.choices??[]}/>:
        <GardenBoard {...board} target={target} design={design?.kind==='garden'?design:undefined}/>}
    </div>
    <div className="hg-main">
      <div className="hg-tools">
        <div className="hg-work">
          <select aria-label="打开已存花阵" disabled={busy} value={saved?.id??''}
            onChange={e=>{const item=designs.find(x=>x.id===e.target.value);protect(()=>load(item));}}>
            <option value="">新建花阵</option>
            {designs.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <input aria-label="作品名称" maxLength={120} value={name} disabled={busy||!units} placeholder={suggested}
            onChange={e=>{clear();title(e.target.value);}}/>
        </div>
        <div className="hg-buttons">
          <button type="button" aria-pressed={seams} disabled={!hasSeams} onClick={()=>showSeams(!seams)}>标出接缝</button>
          <button type="button" aria-pressed={marks} disabled={!design} onClick={()=>showMarks(!marks)}>标出花位</button>
          {solutions?.length&&result&&!candidate&&<button type="button" disabled={busy}
            title="移除未通过复核的当前层序，保留其他方案。保存前可以撤销"
            onClick={()=>push({...now,solutions:solutions.length>1?solutions.slice(1):undefined})}>
            {solutions.length>1?'移除此解并切换':'不带旧层序重算'}</button>}
          {solutions&&solutions.length>1&&<select aria-label="使用层序方案" value="0" disabled={busy}
            onChange={e=>{const s=solutions[Number(e.target.value)];push({...now,solutions:[s,...solutions.filter(item=>item!==s)]});}}>
            {solutions.map((s,i)=><option key={i} value={i}>{s.name}</option>)}
          </select>}
        </div>
      </div>
      {design?<HydrangeaPreview doc={design.cp} side={saved?.side??'front'} swapSides={swap}
        fold={cp===settled?fold:{...fold,boundary:true}} onVerified={verify} busy={busy}
        onSwap={()=>push({...now,swap:!swap})} onAdjust={adjustLayers}
        cpOverlay={<>{seams&&(design.kind==='corners'?<CornerOverlay design={design}/>:<GardenSeams design={design}/>)}<GardenMarkers centers={design.centers} labels={labels} focus={focus} show={marks}/></>}
        renderFoldOverlay={check?.ok?project=><GardenMarkers centers={check.actual} labels={labels} focus={focus} show={marks} project={project}/>:undefined}/>:
        <div className="hg-missing" role={issue?'alert':'status'}>{issue??'正在读取单元和连接记录…'}</div>}
      <div className="hg-summary">
        {design&&<>
          <div className="hg-metric">
            <strong>原纸 {sizes(design.cp.paper.width,design.cp.paper.height)} mm</strong>
            {design.kind==='corners'?<button className="hg-link" type="button" onClick={()=>inspect(true)}>
              四角搭接 · {design.shared.length} 段共线 ›</button>:design.seams.length>0?<button className="hg-link" type="button" onClick={()=>inspect(true)}>
              {design.seams.length} 处接缝 · {design.bridges.length} 条接线 ›</button>:<small>单朵 · 无接缝</small>}
          </div>
          <div className="hg-metric">
            <strong>{valid?'折后 '+sizes(check!.width,check!.height)+' mm':
              design.kind==='garden'?'预计折后 '+sizes(design.outputWidth,design.outputHeight)+' mm':'正在核对折后尺寸'}</strong>
            {design.kind==='corners'?<small>{design.match?'与「'+design.match.name+'」折痕一致':'相邻中心距 62.5 mm'}</small>:forecast(design)&&<small title="相邻格中心的折后间距">格距 {forecast(design)} mm</small>}
          </div>
        </>}
      </div>
      <div className="hg-actions">
        <span className="hg-proof" role="status" data-ok={valid||undefined}>{status}</span>
        <div className="hg-buttons">
          <button type="button" disabled={busy||!valid} onClick={()=>output('cp')}>导出 CP</button>
          <button type="button" disabled={busy||!saved||dirty||!valid} title="保存后可导出含布局的作品" onClick={()=>output('work')}>导出作品</button>
          <button type="button" disabled={busy||!saved||dirty||!valid} title="保存作品后，用折痕编辑器打开独立副本"
            onClick={()=>{if(cp&&saved)void run(async()=>{await openGardenCopy(saved,()=>onAdopt(unitCP(cp,workName)));tell('已打开独立折痕副本。');});}}>打开折痕副本</button>
        </div>
      </div>
    </div>
    {details&&design&&(design.kind==='corners'?<CornerDetails design={design} close={()=>inspect(false)}/>:
      <Connections design={design} close={()=>inspect(false)} inspect={i=>openPair(gardenPair(design,design.seams[i]))}/>)}
    {pair&&units&&<HydrangeaJoinDialog library={unitLibrary} catalog={latest??units} fromPair={pair}
      onChange={next=>{setLatest(next);setUnits({...units,joins:next.joins});}} onClose={()=>openPair(undefined)}
      editorCPSources={editorCPSources} onAdopt={async doc=>{
        if(dirty)throw Error('请先返回紫阳花设计，保存当前布局后再打开折痕副本。');
        await onAdopt(doc);
      }}/>}

    {adjust&&result?.layers.status==='solved'&&<HydrangeaLayersDialog result={result} side={adjust} swapSides={swap}
      close={()=>adjustLayers(undefined)} apply={applyLayers}/>}
    {confirmation&&<AppDialog title="放弃未保存的花阵修改？" size="small" onClose={()=>confirm(undefined)} footer={<>
      <button type="button" onClick={()=>confirm(undefined)}>继续编辑</button>
      <button type="button" className="is-danger" onClick={()=>{confirm(undefined);confirmation();}}>放弃修改</button>
    </>}><p>当前的花位、间距或层序修改还没有保存。放弃后无法恢复这些修改。</p></AppDialog>}
  </AppDialog>;
}
