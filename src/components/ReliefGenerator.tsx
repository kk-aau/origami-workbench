import {forwardRef,useEffect,useImperativeHandle,useLayoutEffect,useRef,useState} from 'react';
import {exportDocument} from '../core/formats';
import {rememberNativeSave} from '../app/nativeSaveReceipt';
import {selectProjectFile} from '../app/selectProjectFile';
import {confirmWorkbench} from '../ui/decisions';
import {constructionNames,newRelief,reliefTitle,reliefView,type ReliefDesign} from '../app/reliefDesign';
import {isLetterDesign,newDrawingDesign,newLetterDesign,readReliefFile,writeReliefFile,type ReliefDocument} from '../app/reliefLetterDesign';
import type {GridGlyph,GridSize} from '../app/hanziGrid';
import {letterSVG} from '../app/reliefLetter';
import {emptyReliefGrid,RELIEF_HEIGHT,RELIEF_SIZE,reliefSample,reliefStats,resizeReliefGrid,type ReliefGrid} from '../app/reliefGrid';
import {reliefCreaseSVG,reliefFoldFile,reliefOBJ} from '../app/reliefExport';
import type {ReliefBrush} from '../app/reliefPaint';
import {reliefProjection} from '../app/reliefProjection';
import {voxelProjection} from '../app/voxelProjection';
import VoxelMethods from './VoxelMethods';
import type {GenerationHandle,GenerationProps} from './GenerationWorkspace';
import Parameter from './GenerationParameter';
import {useReliefFold,useReliefLetter} from './useReliefFold';
import {ReliefExportDialog,ReliefTextDialog,type ReliefFormat} from './ReliefDialogs';
import ReliefViews,{letterView,ReliefLetterViews} from './ReliefViews';
import {DrawingControls,useReliefDrawing} from './ReliefDrawingBoard';
import ReliefHeightControl from './ReliefHeightControl';
import './MazeGenerator.css';
import './ReliefGenerator.css';

type History={past:ReliefDocument[];current:ReliefDocument;future:ReliefDocument[]};
const start=(current:ReliefDocument):History=>({current,past:[],future:[]});
const same=(a:ReliefDocument,b:ReliefDocument)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const samples={stair:'阶梯',pyramid:'阶塔',ring:'方环',single:'单层',overhang:'悬挑',pair:'并排双块',car:'小汽车'} as const;
const mm=(n:number)=>Number(n.toFixed(3));

const ReliefGenerator=forwardRef<GenerationHandle,GenerationProps>(function ReliefGenerator(
  {active,onSaveGridFile,onStatus,onDesignTransfer},ref){
  const [history,update]=useState(()=>start(newRelief()));
  const {current:design,past,future}=history;
  const letter=isLetterDesign(design),grid=letter?undefined:design.grid;
  const drawing=letter&&design.kind==='drawing'?design:undefined;
  const [baseline,mark]=useState(design);
  const [blockCamera,onBlockView]=useState(reliefView);
  const [letterCamera,onLetterView]=useState(letterView);
  const view=letter?letterCamera:blockCamera;
  const [brush,onBrush]=useState<ReliefBrush>('add'),[level,setLevel]=useState(1);
  const [layered,layers]=useState(false),[slice,setSlice]=useState(1);
  const [resetKey,resetView]=useState(0);
  const [settings,showSettings]=useState(false);
  const [drag,preview]=useState<ReliefGrid|null>(null);
  const [dialog,openDialog]=useState<'export'|'text'>();
  const [notice,say]=useState(''),[error,fail]=useState(''),[working,wait]=useState('');
  const owner=useRef(crypto.randomUUID()),picker=useRef<HTMLInputElement>(null);
  const task=useRef<AbortController|null>(null);
  const [revision,resetDrawing]=useState(0);
  const drawingKey=owner.current+':'+revision;
  const tools=useReliefDrawing(drawingKey,drawing,commit);
  const empty=!!drawing&&tools.empty,pending=!!drawing&&tools.draft.pending;
  const job=useReliefFold(letter?undefined:design,active);
  const letterJob=useReliefLetter(letter&&!empty?design:undefined,active,owner.current);
  const fold=letter?undefined:job.fold;
  const calculation=letter?letterJob:job;
  const issue=calculation.issue?.message||calculation.error;
  const result=issue||calculation.running||calculation.stopped?undefined:calculation.fold;
  const stats=grid?reliefStats(drag??grid):undefined;
  const painting=!!drawing&&tools.painting;
  const ready=!!result&&!drag&&!painting&&!pending&&!empty&&(letter||!!stats?.max);
  const dirty=!same(design,baseline),locked=!!working||!!drag||painting;
  const label=letter?(design.text.length>28?design.text.slice(0,24).trimEnd()+'…'+design.text.length+' 字符':design.text):'';
  const title=letter?'浮雕字-'+label:reliefTitle(design.grid,job.method);
  const spatial=layered||!!grid?.gaps;
  const current=job.method;

  function clear(){say('');fail('');}
  function commit(next:ReliefDocument){
    if(task.current)return;
    clear();
    update(h=>same(next,h.current)?h:{past:[...h.past.slice(-99),h.current],current:next,future:[]});
  }
  function change(partial:Partial<ReliefDesign>){
    const {paperWidth,extended,tint,color}=design;
    const base=letter?{...newRelief(true),paperWidth,extended,tint,color}:design;
    const next={...base,...partial};
    if(next.grid.gaps&&next.forceTerrain){next.forceTerrain=false;next.strategy=undefined;}
    commit(next);
  }
  function mode(value:boolean,layer=slice){
    layers(value);setSlice(layer);onBrush('add');
  }
  function example(id:keyof typeof samples){
    const spatial=id==='overhang'||id==='pair'||id==='car';
    change({grid:reliefSample(id),strategy:spatial&&id!=='car'?'side':undefined,forceTerrain:false});
    resetView(n=>n+1);
    mode(spatial,id==='overhang'?2:1);
    onBlockView(id==='car'?{yaw:28,pitch:32}:id==='overhang'?{yaw:30,pitch:21}:reliefView());
  }
  function applyLetter(raw:string){
    const next=newLetterDesign(design,raw);
    if(!letter||drawing||next.text!==design.text){commit(next);onLetterView(letterView());return;}
    clear();
    if(letterJob.stopped||letterJob.error)letterJob.compute();
  }
  function startDrawing(size:GridSize=12,glyph?:GridGlyph){
    if(locked||pending||task.current)return;
    const next=newDrawingDesign(design,size,glyph,glyph?.char);
    if((letterJob.stopped||letterJob.error)&&same(next,design))letterJob.compute();
    commit(next);
    resetDrawing(n=>n+1);onLetterView(letterView());
  }
  function travel(undo:boolean){
    if(locked||task.current)return;
    if(pending){if(undo)tools.draft.back();return;}
    clear();
    update(h=>{
      const dest=undo?h.past.at(-1):h.future[0];
      if(!dest)return h;
      return undo?{past:h.past.slice(0,-1),current:dest,future:[h.current,...h.future]}:
        {past:[...h.past,h.current],current:dest,future:h.future.slice(1)};
    });
  }
  useEffect(()=>{
    if(!active)return;
    const key=(e:KeyboardEvent)=>{
      if(locked||e.altKey||e.isComposing||document.querySelector('dialog[open],[aria-modal=true]')||
         (e.target as Element)?.closest?.('input:not([type=checkbox]),textarea,select,[contenteditable]'))return;
      if(drawing&&tools.shortcut(e))return;
      if(!(e.ctrlKey||e.metaKey)||e.target instanceof HTMLInputElement)return;
      const k=e.key.toLowerCase();
      if(k==='z'||k==='y'){e.preventDefault();e.stopPropagation();travel(k==='z'&&!e.shiftKey);}
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  },[active,locked,drawing,tools]);
  useEffect(()=>()=>{task.current?.abort();task.current=null;},[]);
  async function run(status:string,fn:(signal:AbortSignal)=>Promise<void>){
    if(task.current||drag||painting)return;
    const handle=new AbortController();task.current=handle;
    wait(status);clear();
    try{await fn(handle.signal);}
    catch(e){if(!handle.signal.aborted)fail(e instanceof Error?e.message:String(e));}
    finally{if(task.current===handle){task.current=null;wait('');}}
  }
  async function replace(next:ReliefDocument,signal:AbortSignal,camera=reliefView()){
    if(signal.aborted)return;
    if((dirty||pending)&&!await confirmWorkbench(letter?'继续会替换当前浮雕字及折法参数。':'继续会替换当前网格及全部层高。',{
      title:letter?'放弃未保存的浮雕字设计？':'放弃未保存的方块设计？',accept:'放弃修改并继续',cancel:'返回编辑',danger:true}))return;
    if(signal.aborted)return;
    owner.current=crypto.randomUUID();update(start(next));mark(next);
    const isLetter=isLetterDesign(next);
    onLetterView(isLetter?camera:letterView());
    onBlockView(isLetter?reliefView():camera);
    mode(!isLetter&&(!!next.grid.gaps||!!next.strategy),1);setLevel(1);preview(null);
  }
  const newDesign=()=>run('正在新建…',signal=>replace(newRelief(true),signal));
  const open=(file?:File)=>run('正在打开设计…',async signal=>{
    const selected=file??await selectProjectFile(picker.current,'project');
    if(!selected||signal.aborted)return;
    // Older designs contain bounded voxel arrays. Freehand outlines may
    // exceed that size and must also reopen after vector erasure or mirroring.
    if(selected.size>256*1024){
      const header=await selected.slice(0,512).text();
      if(!/^\s*\{\s*"format"\s*:\s*"origami-relief"\s*,\s*"version"\s*:\s*4\s*,\s*"kind"\s*:\s*"drawing"/.test(header))
        throw Error('文件过大，请选择 .relief.json 设计。');
    }
    const {design:next,view}=readReliefFile(await selected.text());
    await replace(next,signal,view);
  });
  function output(format:ReliefFormat){
    const file=(suffix:string,mime:string,text:string)=>({name:title+suffix,mime,text});
    if(format==='json')return file('.relief.json','application/json',writeReliefFile(design,view));
    if(!ready||!result)throw Error(issue||'请先完成设计并等待核验。');
    const {doc,verified}=result;
    switch(format){
      case 'fold':return file('.fold','application/json',reliefFoldFile(doc,verified.graph));
      case 'cp':return file('.cp','text/plain',exportDocument(doc,'cp',{cpCoordinates:'original'}).text);
      case 'obj':return file('-折后纸面.obj','model/obj',reliefOBJ(verified));
    }
    const suffix=format==='simulator'?'-模拟器.svg':format==='print'?'-打印.svg':letter?'-目标轮廓.svg':'-方块.svg';
    if(letter&&letterJob.fold)return file(suffix,'image/svg+xml',letterSVG(letterJob.fold,design,format));
    if(!grid||!fold)throw Error('请等待折痕计算完成。');
    if(format==='view')return file(suffix,'image/svg+xml',spatial||view.pitch<5?voxelProjection(grid,view):reliefProjection(grid,view));
    return file(suffix,'image/svg+xml',reliefCreaseSVG(doc,fold.tops,grid,
      {extended:design.extended,color:design.tint?design.color:null,simulator:format==='simulator'}));
  }
  const save=(format:ReliefFormat)=>run('正在准备文件…',async signal=>{
    // Global save shortcuts can still arrive while an outline is open.
    // The status line already asks the user to close or cancel it.
    if(pending)return;
    const file=output(format),isDesign=format==='json';
    const receipt=await onSaveGridFile(file,isDesign);
    if(signal.aborted)return;
    if(receipt.status==='cancelled'){say('已取消保存。');return;}
    if(receipt.status==='browser'){say('已发起下载，请核对文件。');return;}
    if(isDesign){rememberNativeSave(receipt,'generate-file',owner.current);mark(design);}
    if(format==='cp')say('CP 只保留线位和山谷，不含折角。三维请用 FOLD。');
    else say('已保存 '+file.name);
  });
  const transfer=(target:'edit'|'sim')=>run('正在发送折痕副本…',async signal=>{
    if(!ready||!result||!onDesignTransfer)return;
    if(await onDesignTransfer(result.doc,target)&&!signal.aborted)
      say(target==='edit'?'已打开独立的折痕副本。':letter?'已送入三维模拟。':'已送入三维模拟。查看按目标折角还原的形状，请点「折后纸面」。');
  });
  useImperativeHandle(ref,()=>({
    status:()=>({name:title,present:true,dirty:dirty||pending,busy:locked}),
    pending:()=>({count:Number(dirty||pending),canSaveOnClose:dirty&&!locked&&!pending}),
    canImportGlyph:()=>!locked&&!pending,
    importGlyph:(glyph:GridGlyph,size:GridSize)=>startDrawing(size,glyph),
    saveOwner:()=>owner.current,newDesign,open,save:()=>save('json'),exportCP:()=>save('cp'),
  }));
  useLayoutEffect(()=>onStatus(),[active,dirty,pending,locked,design,baseline]);
  const supportMessage=fold?.supports.length?'独立悬空部分由 '+fold.supports.length+' 道双层纸墙支撑，沿底板'+
    (fold.supportAxis==='x'?'纵向':'横向')+'贯通。下方留空，可在「折后纸面」查看。':'';
  const jobError=painting||pending||empty?undefined:issue;
  const status=working||error||(pending?'请闭合轮廓以更新折痕，Esc 取消。':drag||painting?'松开提交笔画，按 Esc 取消。':
    notice||(empty?'请先在网格中画出笔画。':jobError||supportMessage||
    (calculation.running?'正在按当前高度计算折痕…':calculation.stopped?'已停止计算。':
      letter?'静态重建，尚未确认层序和实折。':!stats?.max?'点按网格或右侧底板，放上第一个方块。':
      '悬停网格可在折痕图定位对应顶面。切换「折后纸面」查看折角还原结果。')));
  const checked=fold?.verified;
  const letterFold=ready?letterJob.fold:undefined;
  const depth=letterFold?.layers;
  return <>
    <div className="gen-actions maze-files relief-files" role="group" aria-label="方块文件">
      <input ref={picker} type="file" hidden accept=".relief.json,.json" aria-label="打开方块设计"
        onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void open(f);}}/>
      <button disabled={locked} onClick={()=>void newDesign()} title="新建空白底板 Ctrl+N">新建</button>
      <button disabled={locked} onClick={()=>void open()} title="打开方块设计 Ctrl+O">打开</button>
      <button disabled={locked||pending} onClick={()=>void save('json')} title={letter?'保存浮雕字和折法参数 Ctrl+S':'保存每格层高和折法参数 Ctrl+S'}>保存设计</button>
      <button disabled={locked||!ready} onClick={()=>openDialog('export')}>导出…</button>
      <span className="gen-rule"/>
      <button className="gen-send" disabled={!ready||locked||!onDesignTransfer} onClick={()=>void transfer('edit')}>送到折痕编辑</button>
      <button className="maze-primary" title="送入动态模拟。直接查看折后形状请使用「折后纸面」。"
        disabled={!ready||locked||!onDesignTransfer} onClick={()=>void transfer('sim')}>三维模拟</button>
    </div>
    <div className="maze-content relief-content">
      <aside className="maze-controls" aria-label={letter?'浮雕字参数':'方块参数'} data-settings={settings}>
        <section>
          <header><h2>立方体凸出</h2>
            <button className="maze-compact-toggle" aria-expanded={settings} onClick={()=>showSettings(!settings)}>{settings?'收起参数':'折法参数'}</button>
            <button className="maze-link-trigger" title="输入英文或「爱」生成连续笔画浮雕，也可制作 3 × 5 方块字"
              disabled={locked||pending} onClick={()=>openDialog('text')}>文字转方块</button>
          </header>
          {!drawing&&<div className="maze-row relief-letter-examples" role="group" aria-label="连续笔画浮雕示例">
            <span>文字浮雕</span>
            {['V','LOVE','爱'].map(text=><button key={text} disabled={locked}
              aria-pressed={letter&&design.text===text} onClick={()=>applyLetter(text)}>{text}</button>)}
          </div>}
          {drawing?<DrawingControls tools={tools} locked={locked} size={drawing.size} resize={n=>startDrawing(n)}/>:
            <button className="relief-draw-trigger" disabled={locked} onClick={()=>startDrawing()}>网格自绘</button>}
          {letter?<ReliefHeightControl key={owner.current} design={design} fold={letterFold} suggestedRange={letterJob.issue?.heightRange} disabled={locked}
            commit={commit} travel={travel}/>:<>
          <div className="maze-row relief-samples" role="group" aria-label="高度示例">
            {(['stair','pyramid','ring','single'] as const).map(k=>
              <button key={k} disabled={locked} onClick={()=>example(k)}>{samples[k]}</button>)}
          </div>
          <div className="maze-row relief-samples" role="group" aria-label="讲义方块示例">
            {(['overhang','pair','car'] as const).map((k,i)=>
              <button key={k} disabled={locked} title={'MIT 第 5 讲 · 第 '+(i+4)+' 页'} onClick={()=>example(k)}>{samples[k]}</button>)}
          </div>
          </>}
          <div className="maze-row">
            <button title="撤销 Ctrl+Z" disabled={locked||!pending&&!past.length} onClick={()=>travel(true)}>撤销</button>
            <button title="重做 Ctrl+Y" disabled={locked||pending||!future.length} onClick={()=>travel(false)}>重做</button>
            {grid?<button disabled={locked||!stats?.count} onClick={()=>change({grid:emptyReliefGrid(grid.width,grid.height)})}>清空底板</button>:
              <button disabled={locked||pending} onClick={()=>example('stair')}>方块示例</button>}
          </div>
        </section>
        {grid&&<section>
          <div className="maze-switch maze-source" role="group" aria-label="搭建方式">
            <button disabled={locked} aria-pressed={!layered} onClick={()=>mode(false)}>整列高度</button>
            <button disabled={locked} aria-pressed={layered} onClick={()=>mode(true)}>逐层搭建</button>
          </div>
          <Parameter label="列数" value={grid.width} integer min={1} max={RELIEF_SIZE} disabled={locked}
            set={n=>change({grid:resizeReliefGrid(grid,n,grid.height)})}/>
          <Parameter label="行数" value={grid.height} integer min={1} max={RELIEF_SIZE} disabled={locked}
            set={n=>change({grid:resizeReliefGrid(grid,grid.width,n)})}/>
          {layered?<Parameter label="编辑第几层" value={slice} integer min={1} max={RELIEF_HEIGHT} disabled={locked}
            set={n=>setSlice(n)}/>:<Parameter label="画笔层高" value={level} integer min={1} max={RELIEF_HEIGHT} disabled={locked}
            set={n=>{setLevel(n);onBrush('set');}}/>}
          <p className="maze-sub">左键添加，右键删除。点顶面向上叠，点侧面向外接。调高「落点」后，点底板空位即可悬空放置。</p>
          {grid.gaps&&<p className="maze-sub">{layered?'网格只改当前层。金色虚线表示下方留空。':'带虚线的列有缺层，按指定高度设置将填实整列。'}</p>}
        </section>}
        <section>
          <h3>折痕设置</h3>
          {!letter&&<VoxelMethods design={design} disabled={locked} layered={layered} supported={current==='supported'}
            choose={(strategy,forceTerrain=false)=>change({strategy,forceTerrain})}/>}
          {supportMessage&&<p className="relief-support-note">{supportMessage}</p>}
          {fold&&ready&&<div className="relief-sheet-info" data-material={mm(fold.material)}>
            <p className="relief-efficiency" title="按同一成品方块边长折算用纸量">
              {current?constructionNames[current]:job.terrain?'正交地形':'单层凸出'} · {mm(fold.doc.paper.width/fold.verified.unit)} × {mm(fold.doc.paper.height/fold.verified.unit)} ＝ {mm(fold.material)} 格²
            </p>
            {fold.layers?<p className="relief-layer-stats" data-peak={fold.layers.peak} data-roof-faces={fold.layers.roofFaces}
              title="按最终姿态中有面积的共面重叠计算。整纸峰值包括底板、侧壁和内部折褶。">
              顶面 {fold.layers.roofFaces} 片 · 最厚 {fold.layers.roofPeak} 层<br/>整纸最厚 {fold.layers.peak} 层
            </p>:<p className="maze-sub">当前设计未统计共面层数</p>}
          </div>}
          <Parameter label="纸宽 (mm)" value={design.paperWidth} step={10} min={1} max={5000} disabled={locked}
            set={paperWidth=>commit({...design,paperWidth})}/>
          <label className="maze-lock"><input type="checkbox" checked={design.extended} disabled={locked}
            onChange={e=>commit({...design,extended:e.target.checked})}/>按折角区分颜色</label>
          <div className="maze-row">
            <label className="maze-lock"><input type="checkbox" checked={design.tint} disabled={locked}
              onChange={e=>commit({...design,tint:e.target.checked})}/>标记凸起顶面</label>
            <input type="color" className="relief-color" aria-label="顶面颜色" disabled={locked||!design.tint} value={design.color}
              onChange={e=>commit({...design,color:e.target.value})}/>
          </div>
        </section>
        {letter&&<section>
          <h3 className="relief-text-heading" title={design.text}>「{label}」{drawing?'网格浮雕':'连续斜笔'}</h3>
          {letterFold&&(drawing||design.text!=='爱')&&<p className="relief-efficiency">{letterFold.method}</p>}
          {letterFold&&depth&&<dl className="maze-stats">
            <dt>原纸尺寸</dt><dd>{mm(letterFold.doc.paper.width)} × {mm(letterFold.doc.paper.height)} mm</dd>
            <dt>折后尺寸</dt><dd>{mm(letterFold.footprint.width)} × {mm(letterFold.footprint.height)} mm</dd>
            <dt>折痕段数</dt><dd>{letterFold.creaseCount}</dd>
            <dt>顶面最厚</dt><dd>{depth.roofPeak} 层</dd>
            <dt>整纸最厚</dt><dd data-peak={depth.peak}>{depth.peak} 层{depth.peak>20?' · 待减厚':''}</dd>
          </dl>}
          {letterFold&&Math.max(letterFold.doc.paper.width,letterFold.doc.paper.height)>3*Math.min(letterFold.doc.paper.width,letterFold.doc.paper.height)&&
            <p className="maze-sub">这张纸较长。可在折痕图中点「分段看」检查细节，导出仍为整张。</p>}
          {depth&&depth.peak>20&&<details className="maze-about">
            <summary>查看厚区位置与面积</summary>
            <p>按静态纸面的共面重叠计算，21 层及以上区域共 {Number(depth.area21Plus.toPrecision(5))} mm²。</p>
            {depth.hotSpot&&<p>以折后底板左上角为原点，最厚区域内一点的坐标为（{depth.hotSpot.map(mm).join('，')}）mm。</p>}
          </details>}
          <p className="maze-sub">改变纸宽会按比例缩放字形和凸起高度。静态折角重建，实纸层序与路径待验证。</p>
        </section>}
        {grid&&stats&&<>
        <section>
          <h3>折后高度</h3>
          <dl className="maze-stats">
            <dt>体积</dt><dd>{stats.count} 单位格</dd>
            {checked&&!drag&&<>
              <dt>每层高度</dt><dd>{mm(checked.unit)} mm</dd>
              <dt>最高处</dt><dd>{mm(checked.unit*stats.max)} mm</dd>
              <dt>折痕段数</dt><dd>{fold!.creaseCount}</dd>
              {'checkedFaces' in checked&&typeof checked.checkedFaces==='number'&&<><dt>核对表面</dt><dd>{checked.checkedFaces} 个单位面</dd></>}
            </>}
          </dl>
          {checked&&ready&&<strong className="relief-verified" data-height={Math.max(...checked.heightMap.flat())}
            title={'按折角逐格还原，最大偏差 '+checked.maxError.toExponential(2)+' mm'}>
            已核对 {grid.width*grid.height} 格 · 最高 {Math.max(...checked.heightMap.flat())} 层
          </strong>}
        </section>
        <details className="maze-about"><summary>折法说明与来源</summary>
          <p>自动模式按成品方块等大的条件比较用纸。合并顶面后，其他位置的层数可能增加。点「凸出法」可比较原来的三种方案。悬挑可以从侧面接出，独立方块会增加薄纸支撑。</p>
          <p>「折后纸面」按实际折痕和折角还原。地形底部有折回的纸。核对高度不保证动态模拟收敛、纸层顺序或折叠过程无碰撞。</p>
          <p>参考 Polygami、Ovadya 的 Origami Transformers 与 Biswas、Demaine、Ku 的正交地形构造。</p>
        </details>
        </>}
      </aside>
      {letter?<ReliefLetterViews key={drawing?drawingKey:owner.current+':'+design.text} design={design} active={active}
        editText={()=>openDialog('text')}
        drawing={drawing?tools:undefined} locked={!!working||!!dialog}
        job={letterJob} view={view} onView={onLetterView}/>:
      <ReliefViews key={owner.current} design={design} active={active} disabled={!!working||!!dialog}
        drag={drag} preview={preview} commit={grid=>change({grid})} brush={brush} onBrush={onBrush} level={level}
        layer={layered?slice:undefined} placement={slice} resetKey={resetKey} onSlice={setSlice} view={view} onView={onBlockView} job={job}/>}
      <div className="maze-status" role={error||jobError?'alert':'status'} data-error={!!error||!!jobError}>
        <span>{status}</span>
        <span>{stats?stats.filled+' 格凸起 · 最高 '+stats.max+' 层':drawing?drawing.text+' · '+drawing.size+' 格':label+' · 连续斜笔'}{dirty||pending?' · 未保存修改':''}</span>
      </div>
    </div>
    {dialog==='text'&&<ReliefTextDialog level={level} initial={letter&&!drawing?design.text:undefined} close={()=>openDialog(undefined)}
      apply={grid=>{if(letter)mode(false,1);change({grid});}} applyLetter={applyLetter}/>}
    {dialog==='export'&&<ReliefExportDialog letter={letter?design.text:undefined} close={()=>openDialog(undefined)} save={format=>void save(format)}/>}
  </>;
});
export default ReliefGenerator;
