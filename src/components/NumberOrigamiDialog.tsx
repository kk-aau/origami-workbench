import AppDialog from './AppDialog';
import {numberDivisionFactors,numberGridGuide} from '../app/numberOrigamiDivisions';
import {numberFoldGuide,numberLayerDistribution} from '../app/numberOrigamiDisplay';
import {useNumberOrigamiTool,type NumberToolProps} from './useNumberOrigamiTool';
import {Creases,FoldedSurface,Target} from './NumberOrigamiViews';
import './NumberOrigamiDialog.css';

export default function NumberOrigamiDialog(props:NumberToolProps&{onClose:()=>void}){
  const {onClose,newTab,onSaveDesign}=props;
  const {input,raw,valid,busy,edit,chooseDigits,generate,cancel,running,ready,action,useResult,
    choices,options,selected,selection,chooseDivision,angleOptions,automatic,changeFactor,factor,invalidSelection,optionLabel,divisions,
    error,status,parsed,gridError,view,setView,depth}=useNumberOrigamiTool(props);
  const guide=ready&&numberFoldGuide(ready);
  const suggested=factor?automatic:choices?.recommended;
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
        </div>
        <div className="no-input">
          <input id="no-digits" type="text" inputMode="numeric" placeholder="0000" aria-describedby="no-hint"
            ref={input} value={raw} disabled={busy} autoComplete="off" spellCheck={false}
            aria-invalid={!valid} onChange={e=>edit(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();void generate();}}}/>
          {running?<button className="ui-button" onClick={cancel}>停止生成</button>:
            <button className="ui-button primary" disabled={!valid||!!gridError||busy} onClick={()=>void generate()}>生成折痕图</button>}
        </div>
        <div className="no-toolbar no-keys">
          <span>示例</span>{['2026','2027','0007','8888'].map(example=>
            <button className="ui-button" key={example} disabled={busy} onClick={()=>chooseDigits(example)}>{example}</button>)}
          <button className="ui-button" disabled={busy}
            onClick={()=>chooseDigits(String(Math.floor(Math.random()*10000)).padStart(4,'0'))}>随机四位</button>
        </div>
      </div>
      <div className="no-target">
        <div className="no-toolbar"><strong>目标字形</strong>{valid&&<span>{valid.rows[0].length} × {valid.rows.length} 格</span>}</div>
        {valid?<Target rows={valid.rows} text={valid.text}/>:<span className="no-empty">输入四位数字后预览</span>}
      </div>
    </div>
    <div className="no-grid-options">
      <label>倍数<select aria-label="倍数" disabled={busy||!choices} value={factor} onChange={event=>changeFactor(Number(event.target.value))}>
        <option value={0}>不限</option>
        {numberDivisionFactors.map(n=><option key={n} value={n}>{n}</option>)}
      </select></label>
      <label>等分<select aria-label="等分" disabled={busy||!choices} aria-invalid={!!gridError} aria-describedby="no-hint"
        value={selection} onChange={event=>chooseDivision(event.target.value)}>
        <option value="">{automatic?'自动 · '+optionLabel(automatic):'自动'}</option>
        {selected!==undefined&&(!choices||invalidSelection)&&<option value={selected} disabled>{selected} · 不可用</option>}
        {options.map(n=><option key={n} value={n}>{optionLabel(n)}</option>)}
        {angleOptions.length>0&&<optgroup label="角平分线折法">
          {angleOptions.map(({side,peak})=><option key={side} value={'angle-'+side}>{side} · 角平分线 · {peak} 层</option>)}
        </optgroup>}
      </select></label>
      {choices&&options.length>0&&<span>范围 {options[0]}–{options[options.length-1]} 等分
        {suggested&&choices.depths[suggested]?'　推荐 '+suggested+' 等分':''}</span>}
      {choices&&!gridError&&<span className="no-guide">{numberGridGuide(ready?.divisions??divisions??choices.recommended)}</span>}
    </div>
    <div id="no-hint" className="no-feedback" role={parsed.error||gridError||error?'alert':'status'} aria-live="polite">
      {parsed.error||gridError||error||status||'用一张正方形双色纸折出四位数字。支持全角数字，保留前导零。'}
      {guide&&<span>　{guide.slants}。{guide.points}</span>}
    </div>
    {ready&&<div className="no-results">
      <Creases key={ready.text} model={ready}/>
      <div className="no-fold">
        <div className="no-toolbar">
          <strong>折后实算</strong>
          <button className="ui-button" aria-pressed={view==='color'} onClick={()=>setView('color')}>双色</button>
          <button className="ui-button" aria-pressed={view==='seams'} onClick={()=>setView('seams')}>纸面接缝</button>
          <button className="ui-button" aria-pressed={depth} onClick={()=>setView('depth')}>层厚图</button>
        </div>
        <div className="no-output">
          <FoldedSurface model={ready} view={view}/>
        </div>
        {depth&&<div className="no-scale">1 层<i/>20 层<span>超过 20 层</span></div>}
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
