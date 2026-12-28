import {CanvasGlyph,CanvasSectionTitle} from './CanvasSectionTitle';
import {Semantic} from './tutorialAuthor/SemanticWorkspace';
import {JunctionWarningSwitch} from './JunctionWarnings';
import {useEffect,useId,useImperativeHandle,useLayoutEffect,useRef,useState,type CSSProperties,type RefObject} from 'react';
import type {EditPanels} from '../tutorial/editWorkState';
import type {CreaseDisplay} from '../app/creaseDisplay';
import {CANVAS_LINE_STYLES,LINE_STYLES,canvasLineStyleGroup,creaseLineStroke,type CanvasLineStyle,type CreaseLineStyle} from '../app/creaseLineStyle';
import {clearPaperGridReference,resetPaperGridReference} from '../app/paper';
import {GRID_MAX,GRID_MIN,adjustGridDivisions,clampGridDivisions} from '../app/gridControls';
import {validateGridRotation,type GridPattern} from '../app/gridGeometry';
import {useAdaptiveLineStyle} from '../app/useAdaptiveLineStyle';
import type {Doc,Segment} from '../core/types';
import {NumberField} from './Fields';
import CanvasPaperSettings from './CanvasPaperSettings';
import './CanvasSettingsPanel.css';

export interface CanvasSettingsPanelProps {
  practice?:boolean;
  tutorialPanels?:RefObject<EditPanels|null>;
  restoredPanels?:EditPanels;
  paper?:Doc;
  onPaperChange?:(doc:Doc)=>boolean;
  onGridAppearanceReset?:()=>void;
  onGridReferenceChange?:(doc:Doc)=>boolean;
  onPaperMessage?:(message:string)=>void;
  grid:boolean;
  onGridChange:(value:boolean)=>void;
  gridScope:'paper'|'canvas'|'off';
  onGridScopeChange:(value:'paper'|'canvas'|'off')=>void;
  divisions:number;
  onDivisionsChange:(value:number)=>void;
  diagonalGrid:boolean;
  onDiagonalGridChange:(value:boolean)=>void;
  gridPattern?:GridPattern;
  onGridPatternChange?:(value:GridPattern)=>void;
  gridRotation?:number;
  onGridRotationChange?:(degrees:number)=>void;
  snap:boolean;
  onSnapChange:(value:boolean)=>void;
  defaultDivisions:number;
  display:CreaseDisplay;
  onDisplayChange:(value:CreaseDisplay)=>void;
}

function LineSample({display,adaptive}:{display:CreaseDisplay;adaptive:boolean}){
  return <div className="canvas-style-sample" aria-hidden="true">
    {(['M','V'] as const).map(assignment=>{
      const segment:Segment={id:`sample-${assignment}`,a:[0,12],b:[68,12],assignment,angle:assignment==='M'?-180:180};
      const stroke=creaseLineStroke(segment,display.lineStyle,display.lineWidth,1,adaptive,display.roundedEnds);
      return <span key={assignment}>{assignment==='M'?'山折':'谷折'}
        <svg viewBox="0 0 68 24" preserveAspectRatio="none">
          <line x1="0" x2="68" y1="12" y2="12" stroke={stroke.color} strokeWidth={stroke.width}
            strokeDasharray={stroke.dash} strokeDashoffset={stroke.dashOffset} pathLength={stroke.pathLength}
            strokeLinecap={display.roundedEnds?'round':'butt'}/>
        </svg>
      </span>;
    })}
  </div>;
}

/** Numeric drafts can be incomplete while typing. Only valid values reach the
 * preference owner; blurring an invalid draft restores the last stored value. */
function DisplaySizeControl({anchor,label,value,min,max,step,integer=false,onChange}:{anchor:string;label:string;value:number;min:number;max:number;step:number;integer?:boolean;onChange:(value:number)=>void}){
  const id=useId(),[text,setText]=useState(String(value)),[error,setError]=useState('');
  const ownPublished=useRef<number|undefined>(undefined);
  useEffect(()=>{
    if(ownPublished.current!==value)setText(String(value));
    ownPublished.current=undefined;
    setError('');
  },[value]);
  const valid=(draft:string)=>draft.trim()!==''&&Number.isFinite(Number(draft))&&Number(draft)>=min&&Number(draft)<=max&&(!integer||Number.isInteger(Number(draft)));
  function publish(next:number){
    try{ownPublished.current=next;onChange(next);setError('');}
    catch(e){ownPublished.current=undefined;setError(e instanceof Error?e.message:String(e));}
  }
  function restore(){setText(String(value));ownPublished.current=undefined;}
  const hint=integer?'点大小为半径或半边长，设为 0 时隐藏端点，仍可选择和吸附。':undefined;
  return <div className="canvas-display-size" title={hint}>
    {hint&&<span id={id+'-hint'} hidden>{hint}</span>}
    <div className="canvas-display-size-heading"><label htmlFor={id}>{label}</label><span className="canvas-display-size-number"><Semantic anchor={anchor} role="parameter" label={label}><input id={id} type="number" aria-label={label} title={hint??`${label}（像素）`} min={min} max={max} step={step} value={text} aria-invalid={!valid(text)||!!error} aria-describedby={error?id+'-error':hint?id+'-hint':undefined} onChange={event=>{const next=event.target.value;setText(next);setError('');if(valid(next))publish(Number(next));}} onBlur={restore} onKeyDown={event=>{if(event.nativeEvent.isComposing||event.keyCode===229)return;if(event.key==='Enter'||event.key==='Escape'){event.preventDefault();event.stopPropagation();event.currentTarget.blur();}}}/></Semantic><span aria-hidden="true">px</span></span></div>
    <Semantic anchor={anchor+"-range"} role="parameter" label={label+"滑条"}><input type="range" style={{'--level':(value-min)*100/(max-min)+'%'} as CSSProperties} aria-label={`${label}滑条`} aria-describedby={hint?id+'-hint':undefined} min={min} max={max} step={step} value={value} onChange={event=>{const next=Number(event.target.value);setText(String(next));publish(next);}}/></Semantic>
    {error&&<small id={`${id}-error`} className="canvas-settings-error" role="alert">{error}</small>}
  </div>;
}

function GridRotationControl({value,disabled,onChange}:{value:number;disabled:boolean;onChange:(degrees:number)=>void}){
  const label=(degrees:number)=>String(Number(degrees.toPrecision(12)));
  const id=useId(),[draft,setDraft]=useState(label(value)),[error,setError]=useState(''),skipCommit=useRef(false);
  useEffect(()=>{setDraft(label(value));setError('');},[value]);
  function publish(next:number){
    try{const degrees=validateGridRotation(next);onChange(degrees);setDraft(label(degrees));setError('');}
    catch(e){setError(e instanceof Error?e.message:String(e));}
  }
  function commit(){
    if(skipCommit.current){skipCommit.current=false;return;}
    if(draft===label(value)){setError('');return;}
    if(!draft.trim()){setError('请输入旋转角度');return;}
    publish(Number(draft));
  }
  return <div className="canvas-grid-rotation" title="绕纸张基准中心旋转方格及对角参考线">
    <label className="canvas-grid-rotation-field" htmlFor={id}><span>网格旋转</span><span className="canvas-grid-rotation-input"><Semantic anchor="edit.param.grid-rotation" role="parameter" label="网格旋转"><input id={id} aria-label="网格旋转" type="number" step="any" value={draft} disabled={disabled} aria-invalid={!!error} aria-describedby={error?`${id}-error`:undefined} onChange={event=>{setDraft(event.target.value);setError('');}} onBlur={commit} onKeyDown={event=>{if(event.nativeEvent.isComposing||event.keyCode===229)return;if(event.key==='Enter'){event.preventDefault();event.stopPropagation();event.currentTarget.blur();}else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();skipCommit.current=true;setDraft(label(value));setError('');event.currentTarget.blur();}}}/></Semantic><span>°</span></span></label>
    <div className="canvas-grid-rotation-presets">{[0,45,90].map(degrees=><Semantic anchor={`edit.grid.rotate.${degrees}`} role="control" label={`网格旋转 ${degrees}°`} key={degrees}><button type="button" aria-label={`网格旋转 ${degrees}°`} disabled={disabled} aria-pressed={value===degrees} onClick={()=>publish(degrees)}>{degrees}°</button></Semantic>)}</div>
    {error&&<small id={`${id}-error`} className="canvas-settings-error" role="alert">{error}</small>}
  </div>;
}

export default function CanvasSettingsPanel({practice=false,tutorialPanels,restoredPanels,paper,onPaperChange,onGridReferenceChange,onGridAppearanceReset,onPaperMessage,grid,onGridChange,gridScope,onGridScopeChange,divisions,onDivisionsChange,diagonalGrid,onDiagonalGridChange,gridPattern='square',onGridPatternChange,gridRotation=0,onGridRotationChange,snap,onSnapChange,defaultDivisions,display,onDisplayChange}:CanvasSettingsPanelProps){
  const [adaptive]=useAdaptiveLineStyle(),[error,setError]=useState('');
  const panelId=useId(),gridBodyId=`${panelId}-grid`,styleBodyId=`${panelId}-style`;
  const [gridCollapsed,setGridCollapsed]=useState(false),[styleCollapsed,setStyleCollapsed]=useState(false);
  const previousScope=useRef<'paper'|'canvas'>(gridScope==='canvas'?'canvas':'paper');
  useLayoutEffect(()=>{
    if(!practice||!restoredPanels)return;
    setGridCollapsed(restoredPanels.gridCollapsed);setStyleCollapsed(restoredPanels.styleCollapsed);
    previousScope.current=restoredPanels.previousScope;
  },[practice,restoredPanels]);
  useLayoutEffect(()=>{if(gridScope!=='off')previousScope.current=gridScope;},[gridScope]);
  useImperativeHandle(tutorialPanels,()=>({gridCollapsed,styleCollapsed,previousScope:previousScope.current}));
  const shown=grid&&gridScope!=='off',currentGroup=canvasLineStyleGroup(display.lineStyle);
  function changeScope(scope:CanvasSettingsPanelProps['gridScope']){onGridScopeChange(scope);onGridChange(scope!=='off');}
  const [gridError,setGridError]=useState('');
  useEffect(()=>setGridError(''),[paper?.segments]);
  const applyReference=onGridReferenceChange??onPaperChange;
  function resetGrid(defaults=false){
    setGridError('');
    if(paper&&applyReference){
      try{
        const next=defaults?clearPaperGridReference(paper):resetPaperGridReference(paper);
        if(next!==paper&&!applyReference(next)){
          setGridError('网格基准未能保存，已保留原设置。');
          return;
        }
      }catch(e){
        setGridError(e instanceof Error?e.message:String(e));
        return;
      }
      if(!defaults){
        if(!shown)changeScope(previousScope.current);
        if(gridPattern==='square'&&gridRotation!==0)onGridRotationChange?.(0);
        onPaperMessage?.('已按当前纸张重置网格。矩形按纸边布网，普通异形纸取外接框。');
        return;
      }
    }
    onDivisionsChange(clampGridDivisions(defaultDivisions));changeScope('paper');onDiagonalGridChange(false);
    if(onGridAppearanceReset)onGridAppearanceReset();
    else{onGridPatternChange?.('square');onGridRotationChange?.(0);}
  }
  function changeDisplay(patch:Partial<CreaseDisplay>){onDisplayChange({...display,...patch});}
  function selectStyle(style:CanvasLineStyle){try{changeDisplay({lineStyle:style});setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}}
  function selectPointStyle(pointStyle:NonNullable<CreaseDisplay['pointStyle']>){try{changeDisplay({pointStyle});setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}}
  return <Semantic anchor="edit.panel.canvas-settings" role="container" label="画布设置面板"><div className="canvas-settings-panel" aria-label="画布设置">
    {paper&&onPaperChange&&<CanvasPaperSettings allowLibraryWrites={!practice} doc={paper} onApply={onPaperChange} onMessage={onPaperMessage}/>}
    <section className={'canvas-settings-section'+(gridCollapsed?' is-collapsed':'')}>
      <div className="canvas-grid-heading">
        <CanvasSectionTitle icon="grid" anchor="edit.grid.toggle" label="网格与吸附" collapsed={gridCollapsed} bodyId={gridBodyId} toggle={()=>setGridCollapsed(value=>!value)}/>
        <div className="canvas-grid-reset">
          {paper&&applyReference&&<Semantic anchor="edit.grid.defaults" role="control" label="恢复默认网格设置">
            <button className="canvas-grid-default" type="button" aria-label="恢复默认网格设置" title="清除自定网格基准，恢复默认等分、纸内方格及零旋转" onClick={()=>resetGrid(true)}>恢复默认</button>
          </Semantic>}
          <Semantic anchor="edit.grid.reset" role="control" label="重置网格"><button type="button" title="按当前纸边重置网格，保留等分和格式" aria-label="重置网格" onClick={()=>resetGrid()}><CanvasGlyph name="reset"/>重置</button></Semantic>
        </div>
      </div>
      {gridError&&<p className="canvas-settings-error" role="alert">{gridError}</p>}
      <div id={gridBodyId} className="canvas-settings-body" hidden={gridCollapsed}>
        <div className="canvas-grid-visibility">
          <label className="canvas-setting-check" title="显示或隐藏网格"><Semantic anchor="edit.param.show-grid" role="parameter" label="显示网格"><input aria-label="显示网格" type="checkbox" checked={shown} onChange={event=>changeScope(event.target.checked?previousScope.current:'off')}/></Semantic>网格</label>
          <Semantic anchor="edit.param.grid-scope" role="parameter" label="网格范围"><select aria-label="网格范围" title="网格显示范围" value={shown?gridScope:'off'} onChange={event=>changeScope(event.target.value as CanvasSettingsPanelProps['gridScope'])}><option value="paper">纸内</option><option value="canvas">全画布</option><option value="off">关闭</option></select></Semantic>
          <div className="canvas-grid-checks">{!onGridPatternChange&&<label className="canvas-setting-check" title="显示原有对角参考线，吸附启用时可吸附线与网格交点"><Semantic anchor="edit.param.diagonal-grid" role="parameter" label="对角线"><input type="checkbox" checked={diagonalGrid} disabled={!shown} onChange={event=>onDiagonalGridChange(event.target.checked)}/></Semantic>对角线</label>}<label className="canvas-setting-check" title="吸附网格、端点与交点"><Semantic anchor="edit.param.snap" role="parameter" label="吸附"><input type="checkbox" checked={snap} onChange={event=>onSnapChange(event.target.checked)}/></Semantic>吸附</label></div>
        </div>
        {onGridPatternChange&&<label className="canvas-grid-pattern"><span>网格格式</span><Semantic anchor="edit.param.grid-pattern" role="parameter" label="网格格式"><select aria-label="网格格式" value={gridPattern==='triangular'?'triangular':diagonalGrid?'diagonal':'square'} disabled={!shown} onChange={event=>{const value=event.target.value;onGridPatternChange(value==='triangular'?'triangular':'square');onDiagonalGridChange(value==='diagonal');}}><option value="square">方格</option><option value="diagonal">方格＋对角</option><option value="triangular">正三角</option></select></Semantic></label>}
        <div className="canvas-grid-count"><span>网格等分</span>
          <div className="canvas-grid-actions" role="group" aria-label="网格等分调整">
            <Semantic anchor="edit.grid.halve" role="control" label="网格等分减半"><button type="button" aria-label="网格等分减半" disabled={divisions<=GRID_MIN} onClick={()=>onDivisionsChange(adjustGridDivisions(divisions,-1))}>÷2</button></Semantic>
            <NumberField semanticAnchor="edit.param.grid-divisions" label="网格等分" value={divisions} min={GRID_MIN} max={GRID_MAX} step={1} onChange={value=>onDivisionsChange(clampGridDivisions(value))}/>
            <Semantic anchor="edit.grid.double" role="control" label="网格等分加倍"><button type="button" aria-label="网格等分加倍" disabled={divisions>=GRID_MAX} onClick={()=>onDivisionsChange(adjustGridDivisions(divisions,1))}>×2</button></Semantic>
          </div>
        </div>
        {gridPattern==='square'&&onGridRotationChange&&<GridRotationControl value={gridRotation} disabled={!shown} onChange={onGridRotationChange}/>}
      </div>
    </section>
    <section className={'canvas-settings-section'+(styleCollapsed?' is-collapsed':'')}>
      <div className="canvas-line-style-heading">
        <CanvasSectionTitle icon="style" anchor="edit.style.toggle" label="折线样式" collapsed={styleCollapsed} bodyId={styleBodyId} toggle={()=>setStyleCollapsed(value=>!value)}/>
        <Semantic anchor="edit.param.line-style" role="parameter" label="折线样式"><select className="canvas-line-style-select" aria-label="折线样式" value={currentGroup} onChange={event=>selectStyle(event.target.value as CanvasLineStyle)}>{(Object.entries(CANVAS_LINE_STYLES) as [CanvasLineStyle,string][]).map(([style,label])=><option key={style} value={style}>{label}</option>)}</select></Semantic>
      </div>
      <div id={styleBodyId} className="canvas-settings-body" hidden={styleCollapsed}>
        <div className="canvas-line-preview" role="img" aria-label={`${LINE_STYLES[display.lineStyle]}：山折、谷折线型预览`}><LineSample display={display} adaptive={adaptive}/></div>
        {currentGroup!==display.lineStyle&&<p className="canvas-settings-note">当前保留：{LINE_STYLES[display.lineStyle]}</p>}
        <DisplaySizeControl anchor="edit.param.line-width" label="线宽" value={display.lineWidth} min={.5} max={20} step={.1} onChange={lineWidth=>changeDisplay({lineWidth})}/>
        <div className="canvas-point-controls">
          <label className="canvas-point-style"><span>点样式</span><Semantic anchor="edit.param.point-style" role="parameter" label="点样式"><select aria-label="点样式" value={display.pointStyle??'hollow'} onChange={event=>selectPointStyle(event.target.value as NonNullable<CreaseDisplay['pointStyle']>)}><option value="hollow">空心圆</option><option value="square">实心方块</option><option value="circle">实心圆</option></select></Semantic></label>
          <DisplaySizeControl anchor="edit.param.point-size" label="点大小" value={display.pointSize} min={0} max={20} step={1} integer onChange={pointSize=>changeDisplay({pointSize})}/>
        </div>
        <JunctionWarningSwitch disabled={practice}/>
        {error&&<p className="canvas-settings-error" role="alert">{error}</p>}
      </div>
    </section>
  </div></Semantic>;
}
