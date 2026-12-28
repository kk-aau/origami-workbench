import {useEffect,useRef,useState} from 'react';
import type {useConstructionWorkspace} from '../../app/useConstructionWorkspace';
import {patternOutput} from '../../app/pattern/output';
import {defaultDisplayLayers} from '../../app/displayLayers';
import {defaultCreaseDisplay} from '../../app/creaseDisplay';
import {emptyMeasurements} from '../../app/measurements';
import {defaultModelColors} from '../../app/modelColors';
import CreaseCanvas from '../CreaseCanvas';
import {TessFlatDrawing} from '../TessFlatPane';
import TessRigidPane from '../TessRigidPane';
import {layerLabel,outputHint,phases} from './PatternOutput';
import {useFieldPreview,type PreviewSelection} from './fieldPreview';
import {PatternMotionPicture} from './PatternMotionPicture';
import type {PatternMotion} from './usePatternMotion';
import './PatternLivePreview.css';

type View='cp'|'fold';
type Props=PreviewSelection&{
  engine:ReturnType<typeof useConstructionWorkspace>;
  error?:string;
  adjusting:boolean;
  motion:PatternMotion;
  expand:(view:View)=>void;
  fitToken:number;
};
const display={...defaultCreaseDisplay(),lineWidth:1,auxLineWidth:1};
const none=new Set<string>();

function Expand({view,expand}:{view:View;expand:Props['expand']}){
  const title=view==='cp'?'展开折痕图':'展开折后图';
  return <button type="button" title={title} aria-label={title} data-expand={view} onClick={()=>expand(view)}>
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4"/>
    </svg>
  </button>;
}

/** The generator remains the only source of selectable, verified results. */
export default function PatternLivePreview({engine,error,adjusting,expand,fitToken,design,openOrigin,motion}:Props){
  const frame=motion.frame;
  const output=patternOutput(engine,adjusting&&frame?'调参预览':error);
  const {phase,ready,solved,assigned,spatial,tiling,layers,flat}=output;
  const result=phase==='current'?output.result:null;
  const field=useFieldPreview(output,engine.tessParamKey,{design,openOrigin});
  const {tessFlatView:camera,setTessFlatView:setCamera}=engine;
  const [displayLayers,setDisplayLayers]=useState(defaultDisplayLayers);
  const [reset,setReset]=useState(0);
  const cpPane=useRef<HTMLDivElement>(null);
  const [cpResize,fitCP]=useState(0);
  // A divider can move the two panes between rows and columns. The full
  // editor retains scale on resize, which would crop the compact CP view.
  useEffect(()=>{
    const pane=cpPane.current;if(!pane)return;
    let initial=true,timer:number|undefined;
    const observer=new ResizeObserver(()=>{
      if(initial){initial=false;return;}
      window.clearTimeout(timer);
      timer=window.setTimeout(()=>fitCP(n=>n+1),100);
    });
    observer.observe(pane);
    return ()=>{observer.disconnect();window.clearTimeout(timer);};
  },[]);
  const checkable=ready&&!tiling&&!spatial&&assigned;
  const checking=layers?.status==='checking';
  const failed=phase==='blocked'||phase==='failed'||!!result&&(!ready||checkable&&!checking&&!!layers&&!solved);
  const hint=result?outputHint(output):error||engine.tessError||phases[phase];
  const cpFrame=!result?frame:undefined;
  const foldFrame=frame?.folded?frame:motion.settling;
  const cpStatus=cpFrame?cpFrame.state==='hold'?'上次有效预览':'实时预览':!result?phases[phase]:!ready?'几何未通过':field.note||
    result.stats.vertices+' 点 · '+result.stats.edges+' 边 · '+result.stats.faces+' 面';
  const layerStatus=foldFrame?foldFrame.state==='hold'?'上次有效预览':adjusting?'调参预览':'验证中':
    tiling?'无折法':spatial?'静态构形':checkable?'层序 '+layerLabel(output):'';
  return <aside className="pattern-live-preview" aria-label="同屏预览" data-phase={cpFrame?'preview':phase}
    data-layer-state={foldFrame?'preview':layers?.status??'unchecked'} data-adjusting={adjusting}>
    <div className="pattern-live-panes">
      <section data-preview="cp" aria-label="折痕预览">
        <header>
          <strong>{tiling?'辅助图':'CP'}</strong>
          <span title={cpStatus}>{cpStatus}</span>
          <Expand view="cp" expand={expand}/>
        </header>
        <div className="pattern-output-stage" ref={cpPane} onPointerDownCapture={field.clear}>
          {cpFrame?<PatternMotionPicture plane="cp" frame={cpFrame}/>:result?<CreaseCanvas doc={result.doc} readOnly tool="pan" preset="M" grid={false} divisions={8} snap={false}
            lockBoundary layerControlHost={null} display={display} displayLayers={displayLayers} onDisplayLayersChange={setDisplayLayers}
            measurements={emptyMeasurements()} lengthDetails={{}} onMeasurement={()=>{}} selected={none} onSelect={()=>{}}
            svgOverlay={field.overlay} onInspectSegment={field.overlay?id=>field.inspect(id):undefined}
            onChange={()=>false} onPoint={()=>{}} onMessage={s=>design?.notice(s)} fitToken={fitToken+reset+cpResize}
            tileDecoration={(tiling?engine.tessTileDecoration:engine.tessCpDecoration)??undefined}/>:
            <div role="status" className="pattern-live-message" data-failed={failed}>{hint}</div>}
        </div>
      </section>
      <section data-preview="fold" aria-label="折后预览">
        <header>
          <strong>折后</strong>
          <span title={layers?.message||hint} data-failed={!!result&&failed}>{layerStatus}</span>
          {(flat||foldFrame)&&<button type="button" aria-pressed={camera.side==='back'} title="切换正反面"
            onClick={()=>setCamera(v=>({...v,side:v.side==='back'?'front':'back'}))}>背面</button>}
          <Expand view="fold" expand={expand}/>
        </header>
        <div className="pattern-output-stage">
          {foldFrame&&<PatternMotionPicture plane="fold" frame={foldFrame} back={camera.side==='back'}
            rotation={camera.rotation} colors={camera.colors}/>}
          {flat&&(!foldFrame||solved)?<TessFlatDrawing standalone result={flat} back={camera.side==='back'} xray={false} fit={fitToken+reset}
            onPresented={motion.settling?motion.onPresented:undefined}
            rotation={camera.rotation} colors={camera.colors??defaultModelColors()} inspection={field.inspection}
            renderReadout={solved?field.readout:()=> <div className="pattern-surface-note" title={hint}>几何线框</div>}/>:
            foldFrame?null:ready&&spatial?<TessRigidPane open result={result} current view={camera} fitToken={fitToken+reset}
              sceneOverride={engine.tessSpatialFamily?engine.tessSpatialScene:undefined}/>:
            <div role="status" className="pattern-live-message" data-failed={!!result&&failed}>
              {result?hint:phase==='running'?'等待本次折痕':'暂无当前折后图'}
            </div>}
        </div>
      </section>
    </div>
    <div className="pattern-live-actions" role="group" aria-label="预览操作">
      {adjusting?<span>调参中</span>:result&&<button type="button" aria-label="适合窗口" onClick={()=>setReset(n=>n+1)}
        title="将两幅图适配到预览窗口">适合<span>窗口</span></button>}
      {phase==='running'?<button type="button" onClick={engine.stopConstruction}>停止生成</button>:
        !frame&&phase!=='blocked'&&(!result||!ready)&&<button type="button" disabled={adjusting} onClick={()=>void engine.generateTess()}>重新计算</button>}
      {checkable&&checking&&<button type="button" aria-label="停止验证" onClick={engine.cancelLayers}>停止<span>验证</span></button>}
      {checkable&&(!checking||!layers?.manual)&&<button type="button" disabled={adjusting||!engine.canVerifyLayers}
        aria-label="完整验证层序" onClick={engine.verifyLayers} title="完整验证整片层序，不限时，可手动停止">完整验证<span>层序</span></button>}
    </div>
    {flat&&!solved&&!checking&&hint&&<div className="pattern-live-message" data-failed={failed}>{hint}</div>}
  </aside>;
}
