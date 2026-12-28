import {useMemo,useState} from 'react';
import type {Doc} from '../../core/types';
import type {useConstructionWorkspace} from '../../app/useConstructionWorkspace';
import type {Mesh,PatternDocument} from '../../app/pattern/model';
import type {PatternOption} from '../../app/pattern/repairs';
import {patternProvenance} from '../../app/pattern/provenance';
import {sourceDiagnostic} from '../../app/pattern/seams';
import {patternCopy,patternOutput,type CopyKind} from '../../app/pattern/output';
import {defaultDisplayLayers} from '../../app/displayLayers';
import {emptyMeasurements} from '../../app/measurements';
import {defaultModelColors} from '../../app/modelColors';
import CreaseCanvas from '../CreaseCanvas';
import {TessFlatDrawing} from '../TessFlatPane';
import TessRigidPane from '../TessRigidPane';
import {useFieldPreview,type PreviewSelection} from './fieldPreview';
import {PatternMotionPicture} from './PatternMotionPicture';
import type {PatternMotion} from './usePatternMotion';
import './PatternOutput.css';

export type OutputProps=PreviewSelection&{
  engine:ReturnType<typeof useConstructionWorkspace>;
  doc:PatternDocument;
  view:'cp'|'fold';
  fitToken:number;
  onAdopt:(doc:Doc)=>Promise<void>;
  notice:(text:string)=>void;
  error?:string;
  mesh?:Mesh;
  problem:string[];
  options:PatternOption[];
  trial?:PatternOption;
  adjusting?:boolean;
  motion:PatternMotion;
  locate:(ids:string[])=>void;
  onTry:(candidate:PatternOption)=>void;
  onApply:()=>void;
  onCancel:()=>void;
};

type Output=ReturnType<typeof patternOutput>;
export const phases={blocked:'等待有效输入',empty:'尚未生成',running:'正在生成',cancelled:'已停止生成',failed:'生成失败',stale:'结果已过期',current:'已生成'};
const status=(value:string)=>value==='passed'?'通过':value==='failed'?'未通过':value==='not_applicable'?'不适用':value==='incomplete'?'不完整':'未确认';

export function layerLabel({assigned,solved,layers,spatial,tiling,ready}:Output){
  if(tiling||spatial)return '不适用';
  if(!ready||!assigned||!layers)return '未检查';
  switch(layers.status){
    case 'checking':return layers.manual?'完整验证中 · 不限时':'自动预检中';
    case 'solved':return solved?layers.solutionCountExact==='1'?'已解 · 唯一':'已解':'未确认';
    case 'no-solution':return '无解';
    case 'timeout':return layers.manual?'超时':'预检超时';
    case 'invalid':return '平折几何失败';
    case 'cancelled':return '已停止';
    case 'unconfirmed':return layers.flat?.layers.status==='unsupported'?'受限':layers.flat?.layers.status==='error'?'计算失败':'未确认';
  }
}

export function outputHint(output:Output){
  const {ready,spatial,tiling,counts,canAdopt,layers,solved}=output;
  if(!ready)return '几何检查或输出类型不符，暂时无法采用。';
  if(tiling)return '仅生成母网，可取出辅助图。选择折法后才能查看折后效果。';
  if(spatial)return canAdopt?'静态等距已核验，未验证连续运动与自碰撞。':'缺少可核验的静态等距结果。';
  if(counts&&counts.M+counts.V===0)return '没有山线或谷线。请增加相邻面、调整排列或更换折法。';
  if(counts?.U)return '仍有未赋型边，无法验证整片层序。';
  if(layers?.status==='checking')return layers.manual?'正在完整验证整片层序，可随时停止。':'正在自动检查整片层序。';
  if(layers?.status==='solved'&&!solved)return '未收到匹配的折后几何与层序，请重新验证。';
  if(!solved)return layers?.message||'整片层序尚未检查。';
  return canAdopt?'':'局部检查或来源校验未通过，无法采用。';
}

function FailureLocation({mesh,ids,locate}:{mesh:Mesh;ids:string[];locate:(ids:string[])=>void}){
  const xs=mesh.vertices.map(v=>v[0]),ys=mesh.vertices.map(v=>v[1]);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
  const pad=.04*Math.max(w,h);
  if(!(pad>0&&Number.isFinite(pad)))return null;
  return <button className="pattern-output-map" type="button" onClick={()=>locate(ids)}
    aria-label="回到母结构检查标出的面" title="点击返回母结构">
    <svg viewBox={[x-pad,y-pad,w+pad*2,h+pad*2].join(' ')} aria-hidden="true">
      {mesh.faces.map((ring,i)=><polygon key={mesh.faceIds[i]} data-problem={ids.includes(mesh.faceIds[i])}
        vectorEffect="non-scaling-stroke" points={ring.map(index=>mesh.vertices[index].join(',')).join(' ')}/>)}
    </svg>
    <span>母结构 · 标记需要检查的面</span>
  </button>;
}

export default function PatternOutput({engine,doc,view,fitToken,onAdopt,notice,error,mesh,problem,options,trial,adjusting,locate,onTry,onApply,onCancel,design,openOrigin,motion}:OutputProps){
  const output=patternOutput(engine,adjusting&&motion.frame?'调参预览':error);
  const field=useFieldPreview(output,engine.tessParamKey,trial?{}:{design,openOrigin});
  const {result,counts,phase,tiling,spatial,ready,assigned,layers,flat,solved,canAdopt,canCopyCP}=output;
  const {tessFlatView:camera,setTessFlatView:setCamera}=engine;
  const [copying,setCopying]=useState(false);
  const [picked,pick]=useState<{id:string;source:Doc}>();
  const [display,setDisplay]=useState(defaultDisplayLayers);
  const current=phase==='current',checking=layers?.status==='checking';
  const previous=!!result&&!current;
  const cp=view==='cp'&&!!result;
  const dynamic=view==='cp'?(cp?undefined:motion.frame):(motion.frame?.folded?motion.frame:motion.settling);
  const segment=cp&&current&&picked?.source===result?.doc?result?.doc.segments.find(s=>s.id===picked?.id):undefined;
  const origins=useMemo(()=>segment&&result&&mesh?patternProvenance(result,mesh,segment.id,doc.fold.seamOrder):[],[segment,result,mesh,doc.fold.seamOrder]);
  const selected=useMemo(()=>new Set(segment?[segment.id]:[]),[segment]);
  const canRepair=!trial&&(phase==='failed'||phase==='blocked'||current&&(!assigned&&!tiling&&!spatial||
    layers?.status==='no-solution'||layers?.status==='invalid'));
  const rigid=view==='fold'&&ready&&spatial;
  const planar=view==='fold'&&!!flat;
  const checks=current&&result?.stats.checks;
  const order=ready&&assigned?result?.source.verifiedRotationOrder:undefined;
  const hint=current?outputHint(output):error||sourceDiagnostic(engine.tessError,mesh,doc.fold)||phases[phase];
  const canCheck=ready&&!tiling&&!spatial&&assigned;
  const take=async(kind:CopyKind)=>{
    if(copying||trial||adjusting)return;
    setCopying(true);
    try{await onAdopt(patternCopy(engine,doc,kind,error));}
    catch(reason){notice(reason instanceof Error?reason.message:String(reason));}
    finally{setCopying(false);}
  };
  return <section className="pattern-output" aria-label={view==='cp'?'镶嵌折痕输出':'镶嵌折后输出'} data-phase={dynamic?'preview':phase} data-layer-state={dynamic?'preview':layers?.status??'unchecked'}>
    <div className="pattern-output-stage" onPointerDownCapture={field.clear}>
      {dynamic&&<PatternMotionPicture frame={dynamic} plane={view} back={camera.side==='back'}
        xray={camera.xray} rotation={camera.rotation} colors={camera.colors}/>}
      {cp&&<CreaseCanvas doc={result.doc} readOnly tool="pan" preset="M" grid={false} divisions={8} snap={false} lockBoundary
        layerControlHost={null} displayLayers={display} onDisplayLayersChange={setDisplay}
        measurements={emptyMeasurements()} lengthDetails={{}} onMeasurement={()=>{}} selected={selected} onSelect={()=>{}}
        svgOverlay={field.overlay}
        onInspectSegment={current?id=>field.inspect(id,line=>pick(line?{id:line,source:result.doc}:undefined)):undefined}
        onChange={()=>false} onPoint={()=>{}} onMessage={notice} fitToken={fitToken}
        tileDecoration={current?(tiling?engine.tessTileDecoration:engine.tessCpDecoration)??undefined:undefined}/>}
      {rigid&&<TessRigidPane open result={result} current view={camera} fitToken={fitToken}
        sceneOverride={engine.tessSpatialFamily?engine.tessSpatialScene:undefined}/>}
      {planar&&(!dynamic||solved)&&<TessFlatDrawing standalone result={flat} back={camera.side==='back'} xray={solved&&camera.xray}
        onPresented={motion.settling?motion.onPresented:undefined}
        inspection={field.inspection} renderReadout={field.overlay?field.readout:undefined}
        rotation={camera.rotation} colors={camera.colors??defaultModelColors()} fit={fitToken}/>}
      {cp&&previous?<strong className="pattern-output-overlay">上次结果 · 仅供参考</strong>:
        adjusting&&<strong className="pattern-output-overlay">调参预览 · 暂不可采用</strong>}
      {trial&&<strong className="pattern-output-overlay">试算中 · {trial.label} · 保存仍使用原稿</strong>}
      {!dynamic&&planar&&!solved&&<strong className="pattern-output-overlay">仅显示折后几何线框</strong>}
      {!dynamic&&!cp&&!rigid&&!planar&&<div className="pattern-output-empty">
        {problem.length>0&&mesh&&!trial&&<FailureLocation mesh={mesh} ids={problem} locate={locate}/>}
        <span role="status">{hint}</span>
      </div>}
    </div>
    <div className="pattern-output-panel">
      {segment&&<div className="pattern-output-line pattern-output-selection">
        <strong>{{M:'山折',V:'谷折',A:'辅助线',B:'边界',F:'展开线',U:'未赋型'}[segment.assignment]}</strong>
        <span>长度 {Number(Math.hypot(segment.a[0]-segment.b[0],segment.a[1]-segment.b[1]).toPrecision(6))} mm</span>
        {origins.length&&!trial?<button type="button" onClick={()=>locate(origins.map(o=>o.instanceId))}>
          定位母面 {origins.map(o=>o.sourceIndex+1).join('、')}</button>:
          !trial&&<span>此线没有可核验的逐面来源</span>}
        <button type="button" aria-label="取消折线选择" onClick={()=>pick(undefined)}>×</button>
      </div>}
      {canRepair&&(!!problem.length||!!options.length)&&<div className="pattern-output-line pattern-output-repair">
        {!!problem.length&&<button type="button" onClick={()=>locate(problem)}>定位问题面</button>}
        {options.filter(option=>!option.seamOnly||layers?.status==='no-solution').map(option=>
          <button type="button" key={option.label} title={option.detail} onClick={()=>onTry(option)}>试算{option.label}</button>)}
      </div>}
      <div className="pattern-output-line" role="status">
        <strong data-attention={!dynamic&&(phase==='failed'||phase==='blocked'||phase==='stale')}>
          {dynamic?dynamic.state==='hold'?'上一帧 · 更新中':adjusting?'调参预览':'实时预览 · 验证中':phases[phase]}</strong>
        {field.note?<span>{field.note}</span>:field.overlay&&!trial&&<span>{cp?'点面定位母网 · Shift 点击查线':camera.xray?'关闭透视后可定位可见面':solved?'点击可见面定位母网':'线框暂不可定位'}</span>}
        {checks&&<>
          <span>几何 {status(checks.geometry.status)}</span>
          {typeof order==='number'&&Number.isInteger(order)&&order>=2&&order<=24&&
            <span title="已逐点核对旋转后的折痕位置、连接、山谷及折角。内切后只检查与纸形共有的转角。">
              折痕旋转 {Number((360/order).toPrecision(6))}° 一致</span>}
          <span>局部 {status(checks.local.status)}</span>
          {checks.lff&&<span>局部平折 {status(checks.lff.status)}</span>}
          <span title={layers?.message}>整片层序 {layerLabel(output)}</span>
          {!tiling&&<span>运动未验证</span>}
        </>}
        {counts&&result&&current&&<div className="pattern-output-counts" aria-label="折痕统计">
          <span>面 {result.stats.faces}</span><span>边 {result.doc.segments.length}</span><span>山 {counts.M}</span><span>谷 {counts.V}</span>
          <span>边界 {counts.B}</span><span>辅助 {counts.A}</span><span>展开 {counts.F}</span><span>未赋型 {counts.U}</span>
        </div>}
      </div>
      <div className="pattern-output-line pattern-output-actions">
        {phase==='running'?<button type="button" onClick={engine.stopConstruction}>停止生成</button>:
          <button type="button" disabled={phase==='blocked'||copying} onClick={()=>void engine.generateTess()}>重新计算</button>}
        {canCheck&&checking&&<button type="button" onClick={engine.cancelLayers}>停止验证</button>}
        {canCheck&&(!checking||!layers?.manual)&&<button type="button" disabled={!engine.canVerifyLayers||copying}
          title="完整求解整片层序，不设时限，可随时停止" onClick={engine.verifyLayers}>完整验证层序</button>}
        {(rigid||planar)&&<div className="pattern-output-camera" role="group" aria-label="折后视角">
          <button type="button" aria-pressed={camera.side==='back'} onClick={()=>setCamera(v=>({...v,side:v.side==='front'?'back':'front'}))}>背面</button>
          <button type="button" aria-pressed={camera.xray&&(rigid||solved)} disabled={!rigid&&!solved} onClick={()=>setCamera(v=>({...v,xray:!v.xray}))}>{rigid?'线框':'透视'}</button>
          <button type="button" onClick={()=>setCamera(v=>({...v,rotation:(v.rotation+90)%360}))}>旋转 90°</button>
        </div>}
        {trial?<div className="pattern-output-copy">
          <button type="button" onClick={onCancel}>取消试算</button>
          <button type="button" className="primary" onClick={onApply} disabled={!canAdopt}>应用到源稿</button>
        </div>:<div className="pattern-output-copy">
          {canCopyCP&&!canAdopt&&<button type="button" disabled={copying||adjusting} onClick={()=>void take('cp')}>只取 CP（不含层序）</button>}
          <button type="button" className="primary" disabled={!canAdopt||copying||adjusting||!!dynamic} onClick={()=>void take('adopt')}
            title="在折痕编辑中打开独立副本，保留当前镶嵌设计">{tiling?'取出辅助图副本':spatial?'采用展开图副本':'采用独立副本'}</button>
        </div>}
      </div>
      {(cp||planar||rigid)&&hint&&<div className="pattern-output-hint" data-attention={previous||layers?.status==='no-solution'||layers?.status==='invalid'||!ready}>{hint}</div>}
      {current&&!!result?.warnings.length&&<details><summary>生成提示（{result.warnings.length}）</summary>
        {result.warnings.map((warning,index)=><div key={index}>{warning}</div>)}</details>}
    </div>
  </section>;
}
