import {forwardRef,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {numberGridGuide} from '../app/numberOrigamiDivisions';
import {numberFoldGuide,numberLayerDistribution,numberTurnPins} from '../app/numberOrigamiDisplay';
import {measureNumberLoad,prepareNumberLoad} from '../app/numberOrigamiLoad';
import type {NumberOrigamiModel} from '../app/numberOrigamiPaper';
import {numberShortcutGuide,type NumberShortcutEdge} from '../app/numberOrigamiShortcutGuide';
import {addNumberEntry,openNumberDesign,pendingNumberEntries,type NumberEntry} from '../app/numberOrigamiWorkspace';
import {numberPaperGuide as paper} from '../app/numberOrigamiPaperGuide';
import {rememberNativeSave} from '../app/nativeSaveReceipt';
import {selectProjectFile} from '../app/selectProjectFile';
import {importDocument} from '../core/formats';
import {confirmWorkbench} from '../ui/decisions';
import {identifySavedFamily} from '../app/numberOrigamiTask';
import {numberFamilyCells} from '../app/numberOrigamiFamilyIndex';
import {families,familyOf,markingSide,useNumberOrigamiTool,type View} from './useNumberOrigamiTool';
import {numberVariantOf} from '../app/numberOrigamiVariants';
import {numberBackLabel,numberPanelLocation} from '../app/numberOrigamiBack';
import {Creases,FoldedSurface,Target} from './NumberOrigamiViews';
import {DivisionOptions,IntegralFilter,IntegralNote,MarkingGuide,useNumberMarking} from './NumberMarkingGuide';
import type {GenerationHandle,GenerationProps} from './GenerationWorkspace';

const glyph={
  folder:'M3 18V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v2M3 19l3-8h16l-3 8H3Z',
  save:'M4 4h12l4 4v12H4ZM8 4v6h7V4M8 20v-6h8v6',
  sheet:'M5 3h10l4 4v14H5ZM14 3v5h5M8 12h8M8 16h5',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  next:'M4 12h16m-6-6 6 6-6 6',
  shuffle:'M3 6h3c5 0 6 12 11 12h4m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3',
  check:'M5 12l4 4L19 6',
  fold:'M3 3h18v18H3ZM3 3l18 18M3 21l9-9m0 0V3m0 9h9',
  stop:'M6 6h12v12H6Z',
  reset:'M4 5v5h5M4 10a8 8 0 1 1 1 7',
  new:'M12 4v16M4 12h16',
  prevEdge:'m15 6-6 6 6 6',
  nextEdge:'m9 6 6 6-6 6',
};
function Mark({name}:{name:keyof typeof glyph}){
  return <svg className="gen-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={glyph[name]}/></svg>;
}

function PaperGuide(){
  return <section className="gen-paper" aria-label="纸张与打线面">
    <h3>纸张与打线面</h3>
    <div className="gen-stock">
      <svg viewBox="0 0 72 68" role="img" aria-label="正方形双色纸，字色面向上，底色面向下">
        <path fill={paper.background} stroke="#96aba0" d="M13 10h53v53H13Z"/>
        <path fill={paper.ink} d="M4 3h53v34L38 56H4Z"/>
        <path fill={paper.background} stroke="#8da398" strokeLinejoin="round" d="M38 56V37h19Z"/>
        <path fill="none" stroke="#fff" strokeOpacity=".3" d="M4 3l34 34M4 56 57 3M30.5 3v53"/>
      </svg>
      <div><b>一张正方形双色纸</b><span>数字的颜色朝上打线</span><span>背景的颜色朝下</span></div>
    </div>
  </section>;
}

function LayerDistribution({shares,maxDepth}:{shares:number[];maxDepth:number}){
  const peak=Math.max(...shares);
  const [level,setLevel]=useState<number|null>(null);
  const shown=level??maxDepth;
  const percent=(shares[shown-1]*100).toFixed(1);
  return <section className="gen-depth">
    <div className="gen-row"><h3>层厚分布</h3><span>{level===null?'最厚 '+shown+' 层':shown+' 层占 '+percent+'%'}</span></div>
    <div className="gen-bars" role="img" aria-label={shares.map((v,i)=>v?(i+1)+' 层占 '+(v*100).toFixed(1)+'%':'').filter(Boolean).join('，')}
      onPointerLeave={()=>setLevel(null)}>
      {shares.map((v,i)=><span key={i} onPointerEnter={()=>setLevel(i+1)} data-selected={shown===i+1}>
        <i style={{height:v?Math.max(v/peak*100,5)+'%':'2px'}} data-empty={!v}/>
      </span>)}
    </div>
    <div className="gen-axis"><span>1 层</span><span>10</span><span>20 层</span></div>
  </section>;
}

function gridSegment(x1:number,y1:number,x2:number,y2:number){
  function value(n:number){
    const rounded=Number(n.toFixed(4));
    return rounded===n?String(n):'≈'+rounded;
  }
  return '('+value(x1)+','+value(y1)+') → ('+value(x2)+','+value(y2)+')';
}

function ShortcutControls({edges,selected,onSelect}:{
  edges:NumberShortcutEdge[];selected?:NumberShortcutEdge;onSelect:(edge?:NumberShortcutEdge)=>void;
}){
  const count=edges.length,index=selected?edges.indexOf(selected):-1;
  const browse=selected&&count>1;
  return <div className="gen-shortcuts" role="group" aria-label="折棱替边追踪">
    <div>
      <button aria-label="折棱替边" disabled={!count} aria-pressed={!!selected}
        title="在成品和原纸上同时标出由折棱形成的整格色界"
        onClick={()=>onSelect(selected?undefined:edges[0])}>折棱替边</button>
      {browse&&<button aria-label="上一段" title="上一段" onClick={()=>onSelect(edges[(index+count-1)%count])}><Mark name="prevEdge"/></button>}
      <output>{selected?(index+1)+' / '+count:count?count+' 段':'无整格替边'}</output>
      {browse&&<button aria-label="下一段" title="下一段" onClick={()=>onSelect(edges[(index+1)%count])}><Mark name="nextEdge"/></button>}
    </div>
    {selected&&<>
      <dl aria-live="polite">
        <div><dt>成品</dt><dd>{gridSegment(...selected.edge)}</dd></div>
        {selected.folds.map(([kind,x1,y1,x2,y2],i)=><div key={i}>
          <dt>原纸 {kind}</dt><dd>{gridSegment(x1,y1,x2,y2)}</dd>
        </div>)}
      </dl>
      <p>橙线标出由折棱形成的整格色界，全段都没有纸边重合。坐标从各自左上角向右、向下数格。</p>
    </>}
  </div>;
}

const views:[View,string][]=[['color','正面'],['back','背面'],['seams','纸面接缝'],['depth','层厚图']];
function historyGrid(model:NumberOrigamiModel){
  const n=markingSide(model);
  const variant=numberVariantOf(model);
  if(variant?.id==='2027-back')return variant.side+' 等分 · 整片浅背'+(n!==model.divisions?' · 局部':'');
  if(variant)return variant.side+' 等分 · '+variant.centers+' 格心'+(n!==model.divisions?' · 局部':'');
  return n!==model.divisions?model.divisions+' 等分 · 局部对半':n+' 等分'+(model.markingDivisions?' · 整格点':'');
}
const NumberGenerator=forwardRef<GenerationHandle,GenerationProps>(function NumberGenerator({native,active,onSave,onAdopt,onStatus},ref){
  const [entries,setEntries]=useState<NumberEntry[]>([]);
  const [loading,setLoading]=useState(false);
  const opening=useRef(false),picker=useRef<HTMLInputElement>(null);
  const current=entries[0];
  function show(model:NumberOrigamiModel,saved:boolean){
    const entry={model,owner:crypto.randomUUID(),saved};
    setEntries(items=>addNumberEntry(items,entry));
  }
  const tool=useNumberOrigamiTool({
    active:active&&!loading,
    newTab:native,onAdopt,onSave:model=>onSave(model),
    onSaveDesign:model=>onSave(model,true,result=>{
      if(!current||current.model!==model||result.status!=='saved')return;
      rememberNativeSave(result,'generate-file',current.owner);
      setEntries(items=>items.map(item=>item===current?{...current,saved:true}:item));
    }),
    onGenerated:show,
  });
  const {family,ready,valid,raw,choices,planned,gridError,running,action,view,integerOnly,options,waiting}=tool;
  const busy=tool.busy||loading;
  const controlsLocked=!!action||loading;
  const generating=running||waiting;
  const pending=pendingNumberEntries(entries,ready);
  const dirty=pending.count>0;
  const problem=tool.error||gridError||tool.parsed.error;
  const guide=useMemo(()=>ready&&numberFoldGuide(ready),[ready]);
  const marking=useNumberMarking(ready);
  const turnPins=useMemo(()=>ready?numberTurnPins(ready):[],[ready]);
  const edges=useMemo(()=>ready?numberShortcutGuide(ready):[],[ready]);
  const [tracked,setTracked]=useState<NumberShortcutEdge>();
  const [locate,setLocate]=useState(false);
  const cells=useMemo(()=>family?numberFamilyCells(family.states):[],[family]);
  const marked=family&&locate&&view==='color'?cells:undefined;
  // Matching by object identity also distinguishes histories with the same digits and grid.
  const shortcut=view==='color'&&!marked&&tracked&&edges.includes(tracked)?tracked:undefined;
  const layers=useMemo(()=>ready&&numberLayerDistribution(ready),[ready]);
  const load=useMemo(()=>ready&&(ready.foldLoad??measureNumberLoad(prepareNumberLoad(ready))),[ready]);
  const feedback=problem||tool.status||tool.parsed.hint;
  function recall(entry:NumberEntry){
    if(busy)return;
    setEntries(items=>[entry,...items.filter(item=>item!==entry)]);
    tool.restore(entry.model,'已恢复 '+entry.model.text+' 的折痕和层序。');
  }
  async function newDesign(){
    if(busy||opening.current)return;
    if(dirty&&!await confirmWorkbench('本次生成记录中还有 '+pending.count+' 份设计尚未保存。新建会清除这些记录。',{title:'新建数字设计？',accept:'清除并新建',cancel:'返回',danger:true}))return;
    setEntries([]);tool.restore(null);
  }
  async function open(file?:File){
    if(busy||opening.current)return;
    opening.current=true;setLoading(true);
    try{
      const selected=file??await selectProjectFile(picker.current,'project');
      if(!selected)return;
      if(!/\.json$/i.test(selected.name))throw Error('请打开数字设计文件（.zhezhi.json）。CP 只有折线，需在折痕编辑中打开。');
      const data=importDocument(await selected.text(),'json');
      const result=openNumberDesign(data.doc);
      if(!result.markingDivisions&&families.some(group=>group.side===result.divisions&&group.states.includes(result.text))){
        const id=await identifySavedFamily(result.doc).catch(()=>undefined);
        const group=families.find(item=>item.id===id);
        if(group)familyOf.set(result,group);
      }
      show(result,true);
      tool.restore(result,'已核对并恢复设计的折痕和层序。');
    }catch(error){tool.setError(error instanceof Error?error.message:String(error));}
    finally{opening.current=false;setLoading(false);}
  }
  const run=async(kind:'save'|'design'|'adopt'|'sheet')=>{
    if(!opening.current&&!busy)await tool.useResult(kind);
  };
  useImperativeHandle(ref,()=>({
    status:()=>({name:ready?'创作工具 · '+ready.text:'创作工具',dirty,busy,present:!!ready}),
    pending:()=>pending,
    saveOwner:()=>ready?current?.owner:undefined,
    newDesign,open,save:()=>run('design'),exportCP:()=>run('save'),
  }));
  useLayoutEffect(()=>onStatus(),[ready,busy,dirty,active]);
  return <>
    <div className="gen-actions" role="group" aria-label="数字设计文件">
      <input type="file" ref={picker} hidden accept=".zhezhi.json,.json" aria-label="数字设计文件" onChange={event=>{
        const file=event.target.files?.[0];event.target.value='';if(file)void open(file);
      }}/>
      <button onClick={()=>void newDesign()} disabled={busy} aria-label="新建设计" title="新建设计（Ctrl+N）"><Mark name="new"/></button>
      <button disabled={busy} onClick={()=>void open()} title="打开数字设计（Ctrl+O）"><Mark name="folder"/>打开设计</button>
      <button disabled={!ready||busy} onClick={()=>void run('design')} title="保存完整数字设计和层序（Ctrl+S）"><Mark name="save"/>{action==='design'?'保存中…':'保存设计'}</button>
      <span className="gen-rule"/>
      <button disabled={!ready||busy} onClick={()=>void run('save')} title="导出折痕数据，不含纸层和打线说明"><Mark name="export"/>导出 CP</button>
      <button disabled={!ready||busy} onClick={()=>void run('sheet')} title="包含纸张、打线面和山谷方向的可打印 SVG"><Mark name="sheet"/>导出打线图</button>
      <button disabled={!ready||busy} className="gen-send" onClick={()=>void run('adopt')} title={native?'在新标签中打开折痕图':'确认后用当前结果替换折痕工程'}>
        送到折痕编辑<Mark name="next"/>
      </button>
    </div>
    <div className="gen-body">
      <aside className="gen-settings" aria-label="数字生成设置">
        <section>
          <div className="gen-mode" role="group" aria-label="生成方式">
            <button disabled={controlsLocked} aria-pressed={!family} onClick={()=>family&&tool.chooseFamily()}>单独生成</button>
            <button id="gen-family-toggle" disabled={controlsLocked} aria-pressed={!!family} onClick={()=>{
              if(family)return;
              const match=families.find(group=>group.states.includes(valid?.text??''));
              tool.chooseFamily(match??families[0],match?valid?.text:undefined);
            }}>同图换字</button>
          </div>
          {family?<div className="gen-family">
            <div className="gen-row"><label htmlFor="gen-family">折痕组</label><span>共 {families.length} 组</span></div>
            <select id="gen-family" disabled={controlsLocked} value={family.id} onChange={event=>{
              const next=families.find(item=>item.id===event.target.value);
              tool.chooseFamily(next,next?.states.includes(raw)?raw:undefined);
            }}>
              {families.map(group=><option key={group.id} value={group.id}>{group.states[0]} 组 · {group.side} 等分 · {group.peak} 层</option>)}
            </select>
            <div className="gen-family-states" role="group" aria-label="同图数字">
              {family.states.map(text=><button key={text} disabled={controlsLocked} aria-pressed={raw===text}
                onClick={()=>{if(text!==raw)tool.chooseFamily(family,text);}}>{text}</button>)}
            </div>
            <p>同组共用一张 CP，纸层顺序随数字变化。请分别保存设计，CP 不含层序。尚未验证实纸切换。</p>
          </div>:<>
          <div className="gen-row">
            <label htmlFor="gen-digits">四位数字</label>
            <button className="gen-shuffle" disabled={controlsLocked} onClick={()=>tool.chooseDigits(String(Math.floor(Math.random()*10000)).padStart(4,'0'))}><Mark name="shuffle"/>随机</button>
          </div>
          <input ref={tool.input} id="gen-digits" type="text" inputMode="numeric" placeholder="0000" autoComplete="off" spellCheck={false}
            aria-describedby="gen-feedback" aria-invalid={active&&!!tool.parsed.error||undefined}
            value={raw} disabled={controlsLocked} onChange={event=>tool.edit(event.target.value)}
            onCompositionStart={()=>tool.setComposing(true)}
            onCompositionEnd={event=>{tool.setComposing(false);tool.edit(event.currentTarget.value);}}
            onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing){event.preventDefault();void tool.generate();}}}/>
          <div className="gen-examples" role="group" aria-label="示例数字">
            {['2026','2027','0007','8888','9053','8008','0881','6053','4881','7522','2714','0284'].map(text=><button key={text} disabled={controlsLocked} aria-pressed={valid?.text===text} onClick={()=>tool.chooseDigits(text)}>{text}</button>)}
          </div>
          </>}
        </section>
        <section className="gen-grid">
          {family?<div className="gen-row"><h3>{family.side} 等分</h3><span>峰值 {ready?.maxDepth??family.peak} 层</span></div>:<>
          <div className="gen-row">
            <h3>方纸等分</h3>
            <IntegralFilter checked={integerOnly} disabled={controlsLocked} onChange={tool.changeIntegerOnly}/>
          </div>
          <span className="gen-caption">倍数筛选</span>
          <div id="gen-factor" className="gen-factors" role="group" aria-label="倍数筛选">
            {[0,...tool.factors].map(n=><button key={n} disabled={controlsLocked||!choices} aria-pressed={tool.factor===n}
              onClick={()=>{if(tool.factor!==n)tool.changeFactor(n);}} title={n?'只看 '+n+' 的倍数':'查看全部等分'}>{n||'全部'}</button>)}
          </div>
          <div className="gen-caption gen-division-caption">
            <label htmlFor="gen-divisions">每边等分数</label>
            {options.length>0&&<span>{options.length+tool.variants.length+tool.angleOptions.length} 种可选</span>}
          </div>
          <select id="gen-divisions" disabled={controlsLocked||!choices} aria-invalid={active&&!!gridError||undefined} aria-describedby="gen-feedback"
            value={tool.selection} onChange={event=>tool.chooseDivision(event.target.value)}>
            <DivisionOptions tool={tool}/>
          </select>
          <IntegralNote tool={tool} disabled={controlsLocked}/>
          </>}
          {!!planned&&!gridError&&<p className="gen-guide">{numberGridGuide(planned)}</p>}
          {guide&&<p className="gen-guide">
            <span style={{display:'inline-block'}}>{guide.total}，</span><span style={{display:'inline-block'}}>{guide.detail}</span>
            <br/>{guide.points}<br/>指向斜线查看端点坐标和角度
          </p>}
          {turnPins.length>0&&<details key={current?.owner} className="gen-turn-pins">
            <summary>精确定位 · {turnPins.length} 个特殊折点</summary>
            <p>从左上角向右、向下数格。√2 是一格的对角线长，√2/2 是它的一半。</p>
            <ol>{turnPins.map(({x,y})=><li key={x+','+y}>({x}, {y})</li>)}</ol>
          </details>}
        </section>
        <section className="gen-solve">
          <div id="gen-feedback" role={problem?'alert':'status'} aria-live="polite">
            {loading?'正在打开设计…':waiting?'正在生成折痕图…':feedback}
          </div>
          {generating?<button className="gen-cta" onClick={tool.cancel}><Mark name="stop"/>停止生成</button>:
            tool.retry&&<button className="gen-cta" disabled={busy||!valid||!!gridError} onClick={()=>void tool.generate()}><Mark name="reset"/>重新生成</button>}
        </section>
        {(entries.length>1||current&&!ready)&&<section className="gen-recent">
          <div className="gen-row"><h3>最近生成</h3><span>{pending.count?pending.count+' 份未保存':'本次会话'}</span></div>
          <div>{entries.map(item=><button key={item.owner} disabled={busy} aria-pressed={item.model===ready}
            onClick={()=>recall(item)} data-unsaved={!item.saved} title={'恢复 '+item.model.text+' · '+historyGrid(item.model)+' · '+item.model.doc.segments.length+' 段'+(item.saved?'':' · 未保存')}>
            <Target rows={item.model.rows} text={item.model.text}/><small>{familyOf.has(item.model)&&<>{familyOf.get(item.model)?.states[0]} 组<br/></>}{historyGrid(item.model)} · {item.model.doc.segments.length} 段</small>
          </button>)}</div>
        </section>}
      </aside>
      <section className="gen-stage" aria-label="折痕画布" aria-busy={generating}>
        {ready?<Creases key={current?.owner} model={ready} workspace shortcut={shortcut} marking={marking} showBack={view==='back'}/>:<div className="gen-wait">
          {valid?<Target rows={valid.rows} text={valid.text}/>:<Mark name="fold"/>}
          <b>{generating?'正在生成 '+valid?.text:valid?'目标字形 '+valid.text:'输入四位数字'}</b>
          <span>{generating?'正在核对纸面覆盖和折后颜色':feedback||'支持 0000 至 9999'}</span>
          {current&&!busy&&!generating&&<button onClick={()=>recall(current)}><Mark name="reset"/>恢复 {current.model.text} 的折痕图</button>}
        </div>}
      </section>
      <aside className="gen-inspector" aria-label="折后检查">
        <section className="gen-preview">
          <div className="gen-row"><h3>{ready?'折后预览':'目标字形'}</h3>
            {ready&&<span className="gen-verified" title={ready.oblique?'已按实际折后分区复核层序、颜色和覆盖':'复核了全部 300 个三角区域的层序、颜色和覆盖'}><Mark name="check"/>显色吻合</span>}
          </div>
          <div className="gen-preview-paper" data-waiting={!ready}>
            {ready?<FoldedSurface model={ready} view={view} shortcut={shortcut} cells={marked}/>:valid?<Target rows={valid.rows} text={valid.text}/>:<span>等待输入</span>}
          </div>
          <div className="gen-views" role="group" aria-label="折后视图">
            {views.map(([id,label])=><button key={id} disabled={!ready} aria-pressed={view===id} onClick={()=>tool.setView(id)}>{label}</button>)}
          </div>
          {ready?.back&&<p className="gen-back-color">成品背面 · {numberBackLabel(ready.back)}
            {view==='back'&&ready.back.panel&&<><br/>浅绿标出{numberPanelLocation(ready.back.panel)}</>}
          </p>}
          {ready&&view==='color'&&family&&<div className="gen-shortcuts gen-locate">
            <div><button aria-pressed={locate} onClick={()=>{setTracked(undefined);setLocate(!locate);if(!locate)marking.hide();}}>定位换色格</button>
              <output>共 {cells.length} 格</output></div>
            {marked&&<p>以左上格为 (0,0)，组内换色位置为 {cells.map(({x,y})=>'('+x+','+y+')').join('、')}。</p>}
          </div>}
          {ready&&view==='color'&&<ShortcutControls edges={edges} selected={shortcut} onSelect={edge=>{
            setLocate(false);setTracked(edge);if(edge)marking.hide();
          }}/>}
          {ready&&view==='depth'&&<div className="gen-scale">1 层<i/>20 层</div>}
        </section>
        {ready&&<section className="gen-marking">
          <MarkingGuide marking={marking} onActivate={()=>{setTracked(undefined);setLocate(false);}}/>
        </section>}
        <PaperGuide/>
        {ready&&layers&&<section className="gen-data">
          <h3>折叠数据</h3>
          <dl>
            <dt>方纸网格</dt><dd>{ready.divisions} × {ready.divisions} 格</dd>
            <dt>折后尺寸</dt><dd>{ready.surface.width} × {ready.surface.height} 格</dd>
            <dt>正面可见纸面</dt><dd>{ready.visibleFaces} 个</dd>
            <dt>平均层厚</dt><dd>{layers.mean.toFixed(1)} 层</dd>
            {load&&<>
              <dt title="同一折口两翼之间夹入的纸层，不含两翼">折口最多夹入</dt><dd>{load.maxInside} 层</dd>
              <dt title="同一段同一侧逐层包住的折口，包含最内层">最深嵌套</dt><dd>{load.nest} 级</dd>
              <dt title="沿原纸垂直截线，间距不超过一格且中间没有其他折线的连续同向折">近距同向折</dt><dd>{load.closePairs} 对</dd>
            </>}
            <dt>最厚区面积</dt><dd>{Number((layers.shares[ready.maxDepth-1]*ready.surface.width*ready.surface.height).toPrecision(4))} 格²</dd>
          </dl>
          <LayerDistribution key={current?.owner} shares={layers.shares} maxDepth={ready.maxDepth}/>
          <p>已验证静态平折，尚未实纸试折。建议先用大张薄纸。</p>
        </section>}
      </aside>
    </div>
  </>;
});
export default NumberGenerator;
