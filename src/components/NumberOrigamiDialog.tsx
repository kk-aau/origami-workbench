import AppDialog from './AppDialog';
import {numberGridGuide} from '../app/numberOrigamiDivisions';
import {numberFoldGuide,numberLayerDistribution} from '../app/numberOrigamiDisplay';
import {numberBackLabel,numberPanelLocation} from '../app/numberOrigamiBack';
import {useNumberOrigamiTool,type NumberToolProps} from './useNumberOrigamiTool';
import {Creases,FoldedSurface,Target} from './NumberOrigamiViews';
import {DivisionOptions,IntegralFilter,IntegralNote,MarkingGuide,useNumberMarking} from './NumberMarkingGuide';
import './NumberOrigamiDialog.css';

export default function NumberOrigamiDialog(props:NumberToolProps&{onClose:()=>void}){
  const {onClose,newTab,onSaveDesign}=props;
  const tool=useNumberOrigamiTool(props);
  const {input,raw,valid,busy,edit,chooseDigits,generate,cancel,running,waiting,retry,ready,action,useResult,
    choices,selection,chooseDivision,changeFactor,factor,factors,planned,
    integerOnly,changeIntegerOnly,error,status,parsed,gridError,view,setView,depth}=tool;
  const marking=useNumberMarking(ready);
  const guide=ready&&numberFoldGuide(ready);
  const generating=running||waiting;
  return <AppDialog title="横向四字生成" size="large" className="number-origami" initialFocusRef={input}
    onClose={onClose} closeDisabled={!!action} busy={busy}
    footer={<>
      <span>CP 仅含折痕。{newTab?'将在新标签打开折痕图。':'送入后将替换当前折痕与模型。'}</span>
      <button disabled={!ready||busy} onClick={()=>void useResult('sheet')} title="导出标有打线面、网格和山谷方向的 SVG 图纸">{action==='sheet'?'保存中…':'导出打线图'}</button>
      <button disabled={!ready||busy} onClick={()=>void useResult('save')}>{action==='save'?'保存中…':'保存 CP'}</button>
      {onSaveDesign&&<button disabled={!ready||busy} onClick={()=>void useResult('design')}>{action==='design'?'保存中…':'保存设计'}</button>}
      <button className="primary" disabled={!ready||busy} onClick={()=>void useResult('adopt')}>{action==='adopt'?'正在打开…':'送到折痕编辑'}</button>
    </>}>
    <div className="no-entry">
      <div>
        <div className="no-toolbar">
          <label htmlFor="no-digits">四位数字</label>
          {generating?<button className="ui-button" onClick={cancel}>停止生成</button>:
            retry?<button className="ui-button" disabled={!valid||!!gridError||busy} onClick={()=>void generate()}>重新生成</button>:
            <span>输入后自动生成</span>}
        </div>
        <div className="no-input">
          <input id="no-digits" type="text" inputMode="numeric" placeholder="0000" aria-describedby="no-hint"
            ref={input} value={raw} disabled={!!action} autoComplete="off" spellCheck={false}
            aria-invalid={!!parsed.error} onChange={e=>edit(e.target.value)}
            onCompositionStart={()=>tool.setComposing(true)}
            onCompositionEnd={e=>{tool.setComposing(false);edit(e.currentTarget.value);}}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();void generate();}}}/>
        </div>
        <div className="no-toolbar no-keys">
          <span>示例</span>{['2026','2027','0007','8888'].map(example=>
            <button className="ui-button" key={example} disabled={!!action} onClick={()=>chooseDigits(example)}>{example}</button>)}
          <button className="ui-button" disabled={!!action}
            onClick={()=>chooseDigits(String(Math.floor(Math.random()*10000)).padStart(4,'0'))}>随机四位</button>
        </div>
      </div>
      <div className="no-target">
        <div className="no-toolbar"><strong>目标字形</strong>{valid&&<span>{valid.rows[0].length} × {valid.rows.length} 格</span>}</div>
        {valid?<Target rows={valid.rows} text={valid.text}/>:<span className="no-empty">输入四位数字后预览</span>}
      </div>
    </div>
    <div className="no-grid-options">
      <IntegralFilter checked={integerOnly} disabled={!!action} onChange={changeIntegerOnly}/>
      <label>倍数<select aria-label="倍数" disabled={!!action||!choices} value={factor} onChange={event=>changeFactor(Number(event.target.value))}>
        <option value={0}>不限</option>
        {factors.map(n=><option key={n} value={n}>{n}</option>)}
      </select></label>
      <label>等分<select aria-label="等分" disabled={!!action||!choices} aria-invalid={!!gridError} aria-describedby="no-hint"
        value={selection} onChange={event=>chooseDivision(event.target.value)}>
        <DivisionOptions tool={tool}/>
      </select></label>
      <IntegralNote tool={tool} disabled={!!action}/>
      {choices&&!gridError&&!!planned&&<span className="no-guide">{numberGridGuide(planned)}</span>}
    </div>
    <div id="no-hint" className="no-feedback" role={parsed.error||gridError||error?'alert':'status'} aria-live="polite">
      {parsed.error||gridError||error||status||parsed.hint||(waiting?'正在生成折痕图…':'支持全角数字，保留前导零。')}
      {guide&&<span>　{guide.slants}。{guide.points}</span>}
    </div>
    {ready&&<div className="no-results">
      <Creases key={ready.text} model={ready} marking={marking} showBack={view==='back'}/>
      <div className="no-fold">
        <div className="no-toolbar">
          <strong>折后实算</strong>
          <button className="ui-button" aria-pressed={view==='color'} onClick={()=>setView('color')}>正面</button>
          <button className="ui-button" aria-pressed={view==='back'} onClick={()=>setView('back')}>背面</button>
          <button className="ui-button" aria-pressed={view==='seams'} onClick={()=>setView('seams')}>纸面接缝</button>
          <button className="ui-button" aria-pressed={depth} onClick={()=>setView('depth')}>层厚图</button>
        </div>
        <div className="no-output">
          <FoldedSurface model={ready} view={view}/>
        </div>
        {ready.back&&<div className="no-back-color">成品背面 · {numberBackLabel(ready.back)}
          {view==='back'&&ready.back.panel&&<><br/>浅绿标出{numberPanelLocation(ready.back.panel)}</>}
        </div>}
        {depth&&<div className="no-scale">1 层<i/>20 层<span>超过 20 层</span></div>}
        <MarkingGuide marking={marking}/>
        <dl>
          <dt>方纸网格</dt><dd>{ready.divisions} × {ready.divisions}</dd>
          <dt>折后尺寸</dt><dd>{ready.surface.width} × {ready.surface.height} 格</dd>
          <dt>正面可见纸面</dt><dd>{ready.visibleFaces.toLocaleString()} 个</dd>
          <dt>最厚处</dt><dd>{ready.maxDepth<=20&&<span className="no-pass">达标</span>}{ready.maxDepth.toLocaleString()} 层</dd>
          <dt>超过 20 层</dt><dd>{numberLayerDistribution(ready).over20.toLocaleString('zh-CN',{style:'percent',maximumFractionDigits:2})}</dd>
        </dl>
        <div className="no-warning">{ready.maxDepth>20&&'局部超过 20 层，可在层厚图中查看。'}仅验证静态平折模型，未确认实纸可折。</div>
      </div>
    </div>}
  </AppDialog>;
}
