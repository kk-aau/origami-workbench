import {forwardRef,useEffect,useImperativeHandle,useLayoutEffect,useRef,useState} from 'react';
import {exportDocument} from '../core/formats';
import {rememberNativeSave} from '../app/nativeSaveReceipt';
import {selectProjectFile} from '../app/selectProjectFile';
import {confirmWorkbench} from '../ui/decisions';
import {constructionNames,newRelief,readReliefDesign,reliefDesignFile,reliefTitle,reliefView,type ReliefDesign} from '../app/reliefDesign';
import {emptyReliefGrid,RELIEF_HEIGHT,RELIEF_SIZE,reliefSample,reliefStats,resizeReliefGrid,type ReliefGrid} from '../app/reliefGrid';
import {reliefCreaseSVG,reliefFoldFile,reliefOBJ} from '../app/reliefExport';
import type {ReliefBrush} from '../app/reliefPaint';
import {reliefProjection} from '../app/reliefProjection';
import {voxelProjection} from '../app/voxelProjection';
import VoxelMethods from './VoxelMethods';
import type {GenerationHandle,GenerationProps} from './GenerationWorkspace';
import Parameter from './GenerationParameter';
import {useReliefFold} from './useReliefFold';
import {ReliefExportDialog,ReliefTextDialog,type ReliefFormat} from './ReliefDialogs';
import ReliefViews from './ReliefViews';
import './MazeGenerator.css';
import './ReliefGenerator.css';

type History={past:ReliefDesign[];current:ReliefDesign;future:ReliefDesign[]};
const start=(current:ReliefDesign):History=>({current,past:[],future:[]});
const same=(a:ReliefDesign,b:ReliefDesign)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const samples={stair:'阶梯',pyramid:'阶塔',ring:'方环',single:'单层',overhang:'悬挑',pair:'并排双块',car:'小汽车'} as const;
const mm=(n:number)=>Number(n.toFixed(3));

const ReliefGenerator=forwardRef<GenerationHandle,GenerationProps>(function ReliefGenerator(
  {active,onSaveGridFile,onStatus,onDesignTransfer},ref){
  const [history,update]=useState(()=>start(newRelief()));
  const {current:design,past,future}=history,{grid}=design;
  const [baseline,mark]=useState(design);
  const [view,onView]=useState(reliefView);
  const [brush,onBrush]=useState<ReliefBrush>('add'),[level,setLevel]=useState(1);
  const [layered,layers]=useState(false),[slice,setSlice]=useState(1);
  const [resetKey,resetView]=useState(0);
  const [settings,showSettings]=useState(false);
  const [drag,preview]=useState<ReliefGrid|null>(null);
  const [dialog,openDialog]=useState<'export'|'text'>();
  const [notice,say]=useState(''),[error,fail]=useState(''),[working,wait]=useState('');
  const owner=useRef(crypto.randomUUID()),picker=useRef<HTMLInputElement>(null);
  const task=useRef<AbortController|null>(null);
  const job=useReliefFold(design,active);
  const {fold}=job;
  const {width,height}=grid,stats=reliefStats(drag??grid);
  const ready=!!fold&&!drag&&!!stats.max,dirty=!same(design,baseline),locked=!!working||!!drag;
  const title=reliefTitle(grid,job.method);
  const spatial=layered||!!grid.gaps;
  const current=job.method;

  function clear(){say('');fail('');}
  function change(partial:Partial<ReliefDesign>){
    if(task.current)return;
    clear();
    update(h=>{
      const next={...h.current,...partial};
      if(next.grid.gaps&&next.forceTerrain){next.forceTerrain=false;next.strategy=undefined;}
      return same(next,h.current)?h:{past:[...h.past.slice(-99),h.current],current:next,future:[]};
    });
  }
  function mode(value:boolean,layer=slice){
    layers(value);setSlice(layer);onBrush('add');
  }
  function example(id:keyof typeof samples){
    const spatial=id==='overhang'||id==='pair'||id==='car';
    change({grid:reliefSample(id),strategy:spatial&&id!=='car'?'side':undefined,forceTerrain:false});
    resetView(n=>n+1);
    mode(spatial,id==='overhang'?2:1);
    onView(id==='car'?{yaw:28,pitch:32}:id==='overhang'?{yaw:30,pitch:21}:reliefView());
  }
  function travel(undo:boolean){
    if(locked||task.current)return;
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
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||document.querySelector('dialog[open]')||
         (e.target as Element)?.closest?.('input,textarea,[contenteditable]'))return;
      const k=e.key.toLowerCase();
      if(k==='z'||k==='y'){e.preventDefault();e.stopPropagation();travel(k==='z'&&!e.shiftKey);}
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  },[active,locked]);
  useEffect(()=>()=>{task.current?.abort();task.current=null;},[]);
  async function run(status:string,fn:(signal:AbortSignal)=>Promise<void>){
    if(task.current||drag)return;
    const handle=new AbortController();task.current=handle;
    wait(status);clear();
    try{await fn(handle.signal);}
    catch(e){if(!handle.signal.aborted)fail(e instanceof Error?e.message:String(e));}
    finally{if(task.current===handle){task.current=null;wait('');}}
  }
  async function replace(next:ReliefDesign,signal:AbortSignal,camera=reliefView()){
    if(signal.aborted)return;
    if(dirty&&!await confirmWorkbench('继续会替换当前网格及全部层高。',{
      title:'放弃未保存的方块设计？',accept:'放弃修改并继续',cancel:'返回编辑',danger:true}))return;
    if(signal.aborted)return;
    owner.current=crypto.randomUUID();update(start(next));mark(next);
    onView(camera);mode(!!next.grid.gaps||!!next.strategy,1);setLevel(1);preview(null);
  }
  const newDesign=()=>run('正在新建…',signal=>replace(newRelief(true),signal));
  const open=(file?:File)=>run('正在打开设计…',async signal=>{
    const selected=file??await selectProjectFile(picker.current,'project');
    if(!selected||signal.aborted)return;
    if(selected.size>256*1024)throw Error('文件过大，请选择 .relief.json 设计。');
    const {design:next,view}=readReliefDesign(await selected.text());
    await replace(next,signal,view);
  });
  function output(format:ReliefFormat){
    const file=(suffix:string,mime:string,text:string)=>({name:title+suffix,mime,text});
    if(format==='json')return file('.relief.json','application/json',reliefDesignFile(design,view));
    if(!ready||!fold)throw Error(job.error||'请先完成方块设计并等待核验。');
    const {doc,tops,verified}=fold;
    switch(format){
      case 'fold':return file('.fold','application/json',reliefFoldFile(doc,verified.graph));
      case 'cp':return file('.cp','text/plain',exportDocument(doc,'cp',{cpCoordinates:'original'}).text);
      case 'obj':return file('-折后纸面.obj','model/obj',reliefOBJ(verified));
      case 'view':return file('-方块.svg','image/svg+xml',spatial||view.pitch<5?voxelProjection(grid,view):
        reliefProjection(grid,view.pitch<5?{...view,pitch:35}:view));
      default:return file(format==='simulator'?'-模拟器.svg':'-打印.svg','image/svg+xml',
        reliefCreaseSVG(doc,tops,grid,{extended:design.extended,color:design.tint?design.color:null,simulator:format==='simulator'}));
    }
  }
  const save=(format:ReliefFormat)=>run('正在准备文件…',async signal=>{
    const file=output(format),isDesign=format==='json';
    const receipt=await onSaveGridFile(file,isDesign);
    if(signal.aborted)return;
    if(receipt.status==='cancelled'){say('已取消保存。');return;}
    if(receipt.status==='browser'){say('已发起下载，请核对文件。');return;}
    if(isDesign){rememberNativeSave(receipt,'generate-file',owner.current);mark(design);}
    say(format==='cp'?'CP 不含目标折角。保留层高请另存设计或导出 FOLD。':'已保存 '+file.name);
  });
  const transfer=(target:'edit'|'sim')=>run('正在发送折痕副本…',async signal=>{
    if(!ready||!fold||!onDesignTransfer)return;
    if(await onDesignTransfer(fold.doc,target)&&!signal.aborted)
      say(target==='edit'?'已打开独立的折痕副本。':'已送入三维模拟。查看按目标折角还原的形状，请点「折后纸面」。');
  });
  useImperativeHandle(ref,()=>({
    status:()=>({name:title,present:true,dirty,busy:locked}),
    pending:()=>({count:Number(dirty),canSaveOnClose:dirty&&!locked}),
    saveOwner:()=>owner.current,newDesign,open,save:()=>save('json'),exportCP:()=>save('cp'),
  }));
  useLayoutEffect(()=>onStatus(),[active,dirty,locked,design,baseline]);
  const supportMessage=fold?.supports.length?'独立悬空部分由 '+fold.supports.length+' 道双层纸墙支撑，沿底板'+
    (fold.supportAxis==='x'?'纵向':'横向')+'贯通。下方留空，可在「折后纸面」查看。':'';
  const status=working||error||notice||(drag?'松开提交笔画，按 Esc 取消。':job.error||supportMessage||
    (job.running?'正在按当前高度计算折痕…':job.stopped?'已停止计算。':!stats.max?'点按网格或右侧底板，放上第一个方块。':
      '悬停网格可在折痕图定位对应顶面。切换「折后纸面」查看折角还原结果。'));
  const checked=fold?.verified;
  return <>
    <div className="gen-actions maze-files relief-files" role="group" aria-label="方块文件">
      <input ref={picker} type="file" hidden accept=".relief.json,.json" aria-label="打开方块设计"
        onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void open(f);}}/>
      <button disabled={locked} onClick={()=>void newDesign()} title="新建空白底板 Ctrl+N">新建</button>
      <button disabled={locked} onClick={()=>void open()} title="打开方块设计 Ctrl+O">打开</button>
      <button disabled={locked} onClick={()=>void save('json')} title="保存每格层高和折法参数 Ctrl+S">保存设计</button>
      <button disabled={locked||!ready} onClick={()=>openDialog('export')}>导出…</button>
      <span className="gen-rule"/>
      <button className="gen-send" disabled={!ready||locked||!onDesignTransfer} onClick={()=>void transfer('edit')}>送到折痕编辑</button>
      <button className="maze-primary" title="送入动态模拟。直接查看折后形状请使用「折后纸面」。"
        disabled={!ready||locked||!onDesignTransfer} onClick={()=>void transfer('sim')}>三维模拟</button>
    </div>
    <div className="maze-content relief-content">
      <aside className="maze-controls" aria-label="方块参数" data-settings={settings}>
        <section>
          <header><h2>立方体凸出</h2>
            <button className="maze-compact-toggle" aria-expanded={settings} onClick={()=>showSettings(!settings)}>{settings?'收起参数':'折法参数'}</button>
            <button className="maze-link-trigger" disabled={locked} onClick={()=>openDialog('text')}>文字转方块</button>
          </header>
          <div className="maze-row relief-samples" role="group" aria-label="高度示例">
            {(['stair','pyramid','ring','single'] as const).map(k=>
              <button key={k} disabled={locked} onClick={()=>example(k)}>{samples[k]}</button>)}
          </div>
          <div className="maze-row relief-samples" role="group" aria-label="讲义方块示例">
            {(['overhang','pair','car'] as const).map((k,i)=>
              <button key={k} disabled={locked} title={'MIT 第 5 讲 · 第 '+(i+4)+' 页'} onClick={()=>example(k)}>{samples[k]}</button>)}
          </div>
          <div className="maze-row">
            <button title="撤销 Ctrl+Z" disabled={locked||!past.length} onClick={()=>travel(true)}>撤销</button>
            <button title="重做 Ctrl+Y" disabled={locked||!future.length} onClick={()=>travel(false)}>重做</button>
            <button disabled={locked||!stats.count} onClick={()=>change({grid:emptyReliefGrid(width,height)})}>清空底板</button>
          </div>
        </section>
        <section>
          <div className="maze-switch maze-source" role="group" aria-label="搭建方式">
            <button disabled={locked} aria-pressed={!layered} onClick={()=>mode(false)}>整列高度</button>
            <button disabled={locked} aria-pressed={layered} onClick={()=>mode(true)}>逐层搭建</button>
          </div>
          <Parameter label="列数" value={width} integer min={1} max={RELIEF_SIZE} disabled={locked}
            set={n=>change({grid:resizeReliefGrid(grid,n,height)})}/>
          <Parameter label="行数" value={height} integer min={1} max={RELIEF_SIZE} disabled={locked}
            set={n=>change({grid:resizeReliefGrid(grid,width,n)})}/>
          {layered?<Parameter label="编辑第几层" value={slice} integer min={1} max={RELIEF_HEIGHT} disabled={locked}
            set={n=>setSlice(n)}/>:<Parameter label="画笔层高" value={level} integer min={1} max={RELIEF_HEIGHT} disabled={locked}
            set={n=>{setLevel(n);onBrush('set');}}/>}
          <p className="maze-sub">左键添加，右键删除。点顶面向上叠，点侧面向外接。调高「落点」后，点底板空位即可悬空放置。</p>
          {grid.gaps&&<p className="maze-sub">{layered?'网格只改当前层。金色虚线表示下方留空。':'带虚线的列有缺层，按指定高度设置将填实整列。'}</p>}
        </section>
        <section>
          <h3>折痕设置</h3>
          <VoxelMethods design={design} disabled={locked} layered={layered} supported={current==='supported'}
            choose={(strategy,forceTerrain=false)=>change({strategy,forceTerrain})}/>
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
            set={paperWidth=>change({paperWidth})}/>
          <label className="maze-lock"><input type="checkbox" checked={design.extended} disabled={locked}
            onChange={e=>change({extended:e.target.checked})}/>按折角区分颜色</label>
          <div className="maze-row">
            <label className="maze-lock"><input type="checkbox" checked={design.tint} disabled={locked}
              onChange={e=>change({tint:e.target.checked})}/>标记凸起顶面</label>
            <input type="color" className="relief-color" aria-label="顶面颜色" disabled={locked||!design.tint} value={design.color}
              onChange={e=>change({color:e.target.value})}/>
          </div>
        </section>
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
            已核对 {width*height} 格 · 最高 {Math.max(...checked.heightMap.flat())} 层
          </strong>}
        </section>
        <details className="maze-about"><summary>折法说明与来源</summary>
          <p>自动模式按成品方块等大的条件比较用纸。合并顶面后，其他位置的层数可能增加。点「凸出法」可比较原来的三种方案。悬挑可以从侧面接出，独立方块会增加薄纸支撑。</p>
          <p>「折后纸面」按实际折痕和折角还原。地形底部有折回的纸。核对高度不保证动态模拟收敛、纸层顺序或折叠过程无碰撞。</p>
          <p>参考 Polygami、Ovadya 的 Origami Transformers 与 Biswas、Demaine、Ku 的正交地形构造。</p>
        </details>
      </aside>
      <ReliefViews key={owner.current} design={design} active={active} disabled={!!working||!!dialog}
        drag={drag} preview={preview} commit={grid=>change({grid})} brush={brush} onBrush={onBrush} level={level}
        layer={layered?slice:undefined} placement={slice} resetKey={resetKey} onSlice={setSlice} view={view} onView={onView} job={job}/>
      <div className="maze-status" role={error||job.error?'alert':'status'} data-error={!!error||!!job.error}>
        <span>{status}</span>
        <span>{stats.filled} 格凸起 · 最高 {stats.max} 层{dirty?' · 未保存修改':''}</span>
      </div>
    </div>
    {dialog==='text'&&<ReliefTextDialog level={level} close={()=>openDialog(undefined)} apply={grid=>change({grid})}/>}
    {dialog==='export'&&<ReliefExportDialog close={()=>openDialog(undefined)} save={format=>void save(format)}/>}
  </>;
});
export default ReliefGenerator;
