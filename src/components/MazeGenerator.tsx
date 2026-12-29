import {forwardRef,useCallback,useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {safeName} from '../app/api';
import {rememberNativeSave} from '../app/nativeSaveReceipt';
import {selectProjectFile} from '../app/selectProjectFile';
import {confirmWorkbench} from '../ui/decisions';
import {emptyMazeGrid,randomMazeGrid,resizeMazeGrid,MAZE_MAX_SIDE,type MazeGrid} from '../app/mazeGrid';
import {mazeFold} from '../app/mazeFold';
import {mazeProjection} from '../app/mazeProjection';
import {mazeGridSVG} from '../app/mazeExport';
import {prepareMazeFile} from '../app/mazeFiles';
import {firstCamera,lectureMaze,mazeDesignFile,mazeGrid,mazeTitle,newMaze,parseMazeLink,readMazeDesign,type MazeDesign} from '../app/mazeDesign';
import type {GenerationHandle,GenerationProps} from './GenerationWorkspace';
import {MazeExportDialog,MazeLinkDialog,type MazeFormat} from './MazeDialogs';
import Parameter from './GenerationParameter';
import MazeViews,{type MazeTool} from './MazeViews';
import './MazeGenerator.css';

interface History {past:MazeDesign[];current:MazeDesign;future:MazeDesign[]}
const start=(current:MazeDesign):History=>({past:[],current,future:[]});
const message=(e:unknown)=>e instanceof Error?e.message:String(e);
const same=(a:MazeDesign,b:MazeDesign)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const mm=(n:number)=>String(Number(n.toFixed(n<1?3:2)));
const ownerTitle=(design:MazeDesign)=>safeName(mazeTitle(design).replace(' · ','-'));

const MazeGenerator=forwardRef<GenerationHandle,GenerationProps>(function MazeGenerator(
  {active,onStatus,onSaveGridFile,onDesignTransfer},ref){
  const [history,replace]=useState(()=>start(newMaze()));
  const {current:design,past,future}=history;
  const [baseline,markSaved]=useState(design);
  const [camera,setCamera]=useState(firstCamera);
  const [settings,showSettings]=useState(false);
  const [drag,preview]=useState<MazeGrid>();
  const [tool,setTool]=useState<MazeTool>('auto');
  const [notice,say]=useState(''),[error,fail]=useState('');
  const [working,showJob]=useState(''),[canCancel,enableCancel]=useState(false);
  const [dialog,showDialog]=useState<'link'|'export'>();
  const task=useRef<AbortController|null>(null);
  const picker=useRef<HTMLInputElement>(null),owner=useRef(crypto.randomUUID());
  const busy=!!working,locked=busy||!!drag,dirty=!same(baseline,design);
  const picture=useMemo(()=>{
    try{
      const grid=drag??mazeGrid(design);
      const doc=mazeFold(grid,design.channel,design.lock0,design.paperWidth,design.lecture);
      doc.name=mazeTitle(design);
      const walls=grid.rows.reduce((n,row)=>n+row.replaceAll('x','').length,0);
      const creaseCount=doc.segments.reduce((n,s)=>n+Number(s.assignment!=='B'),0);
      const pitch=doc.paper.width/(grid.width+1);
      const height=pitch/(design.channel+2);
      return {doc,grid,walls,creaseCount,height};
    }catch(e){return {error:message(e)};}
  },[design,drag]);
  const {grid,doc}=picture;
  const clear=useCallback(()=>{fail('');say('');},[]);
  const commit=useCallback((next:MazeDesign)=>{
    if(task.current)return;
    clear();preview(undefined);
    replace(h=>same(next,h.current)?h:{current:next,past:[...h.past.slice(-99),h.current],future:[]});
  },[clear]);
  const onEdit=useCallback((grid:MazeGrid,phase:'preview'|'commit'|'cancel')=>{
    if(phase==='commit')commit({...design,mode:'draw',grid});
    else preview(phase==='preview'?grid:undefined);
  },[commit,design]);
  function changeGrid(fn:()=>MazeGrid){
    try{commit({...design,mode:'draw',grid:fn()});}catch(e){fail(message(e));}
  }
  function resize(width:number,height:number,fromStart?:boolean){
    if(grid)changeGrid(()=>resizeMazeGrid(grid,width,height,fromStart?width-grid.width:0,fromStart?height-grid.height:0));
  }
  function travel(undo:boolean){
    if(locked)return;
    clear();
    replace(h=>{
      const dest=undo?h.past.at(-1):h.future[0];
      if(!dest)return h;
      return undo?{past:h.past.slice(0,-1),current:dest,future:[h.current,...h.future]}:
        {past:[...h.past,h.current],current:dest,future:h.future.slice(1)};
    });
  }
  useEffect(()=>{
    if(!active)return;
    function key(e:KeyboardEvent){
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||document.querySelector('dialog[open]')||
        (e.target as Element)?.closest?.('input,textarea,[contenteditable]'))return;
      const k=e.key.toLowerCase();
      if(k==='z'||k==='y'){e.preventDefault();e.stopPropagation();travel(k==='z'&&!e.shiftKey);}
    }
    window.addEventListener('keydown',key,true);
    return()=>window.removeEventListener('keydown',key,true);
  },[active,locked]);
  useEffect(()=>()=>{task.current?.abort();task.current=null;},[]);
  async function run(title:string,work:(signal:AbortSignal)=>Promise<void>){
    if(task.current||drag)return;
    const job=new AbortController();task.current=job;showJob(title);clear();
    try{await work(job.signal);}
    catch(e){if(!job.signal.aborted)fail(message(e));}
    finally{if(task.current===job){task.current=null;showJob('');enableCancel(false);}}
  }
  function reset(next:MazeDesign,view=firstCamera()){
    owner.current=crypto.randomUUID();setCamera(view);setTool('auto');
    replace(start(next));markSaved(next);preview(undefined);
  }
  function confirmReplace(){
    return !dirty||confirmWorkbench('当前迷宫有未保存的修改，继续会替换文字和手绘稿。',{
      title:'替换折纸迷宫？',accept:'放弃修改并继续',cancel:'返回编辑',danger:true});
  }
  const newDesign=()=>run('正在新建…',async signal=>{
    if(await confirmReplace()&&!signal.aborted)reset(newMaze('draw'));
  });
  const open=(file?:File)=>run('正在打开设计…',async signal=>{
    const selected=file??await selectProjectFile(picker.current,'project');
    if(!selected||signal.aborted)return;
    if(selected.size>256*1024)throw Error('设计文件过大，请选择 .maze.json 文件。');
    const next=readMazeDesign(await selected.text());
    if(!signal.aborted&&await confirmReplace()&&!signal.aborted)reset(next.design,next.camera);
  });
  function load(raw:string){
    const next=parseMazeLink(raw),d=next.design;
    commit({...design,channel:d.channel,lock0:d.lock0,lecture:d.lecture,mode:d.mode,
      ...(d.mode==='draw'?{grid:d.grid}:{text:d.text})});
    setCamera(next.camera);setTool('auto');say('已导入迷宫。可撤销本次修改。');
  }
  const save=(format:MazeFormat)=>run('正在准备文件…',async signal=>{
    if(!doc||!grid)throw Error(picture.error||'请先完成迷宫设计。');
    const name=ownerTitle(design);
    let file:{text:string;name:string;mime:string};
    if(format==='json')file={name:name+'.maze.json',text:mazeDesignFile(design,camera),mime:'application/json'};
    else if(format==='walls'||format==='view')file={name:name+(format==='view'?'-立体.svg':'-墙线.svg'),
      text:format==='view'?mazeProjection(grid,design.channel,camera):mazeGridSVG(grid),mime:'image/svg+xml'};
    else{
      enableCancel(true);
      const result=await prepareMazeFile(doc,format,signal);
      enableCancel(false);file={name:name+result.suffix,mime:result.mime,text:result.text};
    }
    if(signal.aborted)return;
    const receipt=await onSaveGridFile(file,format==='json');
    if(signal.aborted)return;
    if(receipt.status==='cancelled'){say('已取消保存。');return;}
    if(receipt.status==='browser'){say('已发起下载，请核对文件。');return;}
    if(format==='json'){rememberNativeSave(receipt,'generate-file',owner.current);markSaved(design);}
    say(format==='cp'?'已导出 CP。要保留折角和纸张尺寸，请另存 FOLD。':'已保存 '+file.name);
  });
  const transfer=(target:'edit'|'sim')=>run('正在发送折痕副本…',async signal=>{
    if(!doc||!onDesignTransfer)return;
    if(await onDesignTransfer(doc,target)&&!signal.aborted)say('已将独立副本送到'+(target==='edit'?'折痕编辑':'三维模拟')+'。');
  });
  useImperativeHandle(ref,()=>({
    status:()=>({name:mazeTitle(design),dirty,busy:locked,present:true}),
    pending:()=>({count:Number(dirty),canSaveOnClose:dirty&&!locked&&!!doc}),
    saveOwner:()=>owner.current,newDesign,open,save:()=>save('json'),exportCP:()=>save('cp'),
  }));
  useLayoutEffect(()=>onStatus(),[active,dirty,locked,design,baseline]);
  const text=design.mode==='text';
  const status=working||error||notice||(!grid?picture.error:
    picture.walls===0?'空白网格也会生成底板折痕。点击虚线添加第一面墙。':
    text?'可以直接修改墙线，第一笔会转为手绘稿。':'一次拖动记作一笔，可用 Ctrl+Z 撤销。');
  return <>
    <div className="gen-actions maze-files" role="group" aria-label="迷宫文件">
      <input ref={picker} hidden type="file" accept=".maze.json,.json" aria-label="打开迷宫设计"
        onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void open(f);}}/>
      <button disabled={locked} onClick={()=>void newDesign()} title="新建空白迷宫 Ctrl+N">新建</button>
      <button disabled={locked} onClick={()=>void open()} title="打开迷宫设计 Ctrl+O">打开</button>
      <button disabled={locked||!doc} onClick={()=>void save('json')} title="保存文字、墙线与折法参数 Ctrl+S">保存设计</button>
      <button disabled={locked||!doc} onClick={()=>showDialog('export')}>导出…</button>
      <span className="gen-rule"/>
      <button className="gen-send" disabled={!doc||locked||!onDesignTransfer} onClick={()=>void transfer('edit')}>送到折痕编辑</button>
      <button className="maze-primary" disabled={!doc||locked||!onDesignTransfer} onClick={()=>void transfer('sim')}>三维模拟</button>
    </div>
    <div className="maze-content">
      <aside className="maze-controls" aria-label="迷宫参数" data-settings={settings}>
        <section>
          <header><h2>折纸迷宫</h2>
            <button className="maze-compact-toggle" aria-expanded={settings} onClick={()=>showSettings(!settings)}>{settings?'收起参数':'折法参数'}</button>
            <button className="maze-link-trigger" title="粘贴原站链接或复制当前图案链接" disabled={locked} onClick={()=>showDialog('link')}>导入链接</button>
          </header>
          <div className="maze-switch maze-source" role="group" aria-label="迷宫来源">
            <button disabled={locked} aria-pressed={text} onClick={()=>commit({...design,mode:'text'})}>文字排版</button>
            <button disabled={locked} aria-pressed={!text} onClick={()=>commit({...design,mode:'draw'})}>自由绘制</button>
          </div>
          <div className="maze-row">
            <button disabled={locked} onClick={()=>commit(lectureMaze(design,7))}>讲义迷宫</button>
            <button disabled={locked} onClick={()=>commit(lectureMaze(design,9))}>三岔示例</button>
          </div>
          {text?<><textarea className="maze-text" aria-label="迷宫文字" rows={3} spellCheck={false} maxLength={4096}
            value={design.text} disabled={locked} placeholder="输入字母或数字，回车换行"
            onChange={e=>commit({...design,text:e.target.value})}
            onPaste={e=>{
              const v=e.clipboardData.getData('text').trim();
              if(!/^https?:\/\/(www\.)?erikdemaine\.org\/fonts\/maze\/?\?/i.test(v))return;
              e.preventDefault();try{load(v);}catch(cause){fail(message(cause));}
            }}/>
            <p className="maze-sub">英文字母、数字和部分标点，回车换行。</p>
            <div className="maze-examples">{['123','MAZE','FOLD'].map(s=>
              <button key={s} disabled={locked} aria-pressed={s===design.text} onClick={()=>commit({...design,text:s})}>{s}</button>)}</div>
          </>:<>
            <Parameter label="列数" min={0} max={MAZE_MAX_SIDE} integer value={design.grid.width}
              disabled={locked} set={(w,shift)=>resize(w,design.grid.height,shift)}/>
            <Parameter label="行数" min={0} max={MAZE_MAX_SIDE} integer value={design.grid.height}
              disabled={locked} set={(h,shift)=>resize(design.grid.width,h,shift)}/>
            <div className="maze-row">
              <button disabled={locked||!grid||!grid.width||!grid.height}
                onClick={()=>grid&&changeGrid(()=>randomMazeGrid(grid.width,grid.height))}>随机迷宫</button>
              <button disabled={locked||!grid||!picture.walls} onClick={()=>grid&&changeGrid(()=>emptyMazeGrid(grid.width,grid.height))}>清空墙线</button>
            </div>
            <p className="maze-sub">按住 Shift 点 ±，从左侧或顶部增减。</p>
          </>}
          <div className="maze-row">
            <button disabled={!past.length||locked} onClick={()=>travel(true)} title="Ctrl+Z">撤销</button>
            <button disabled={!future.length||locked} onClick={()=>travel(false)} title="Ctrl+Y">重做</button>
          </div>
        </section>
        <section>
          <h3>折法参数</h3>
          <Parameter label="通道宽 / 墙高" min={1} max={10000} value={design.channel} disabled={locked}
            set={channel=>commit({...design,channel})}/>
          <Parameter label="纸宽 (mm)" min={1} max={5000} step={10} value={design.paperWidth} disabled={locked}
            set={paperWidth=>commit({...design,paperWidth})}/>
          <label className="maze-lock"><input type="checkbox" checked={design.lecture??false} disabled={locked}
            onChange={e=>commit({...design,lecture:e.target.checked})}/>讲义三岔口</label>
          <label className="maze-lock"><input type="checkbox" checked={design.lock0} disabled={locked}
            onChange={e=>commit({...design,lock0:e.target.checked})}/>锁定无墙交点</label>
          <p className="maze-sub">{design.lock0&&design.channel<2?'锁定时底层纸角可能外露，可将通道比例调至 2 或更大。':'锁定会改变没有墙线相接的交点折法。'}</p>
        </section>
        {doc&&grid&&<section>
          <h3>纸张与折痕</h3>
          <dl className="maze-stats">
            <dt>展开纸张</dt><dd>{mm(doc.paper.width)} × {mm(doc.paper.height)} mm</dd>
            <dt>通道宽</dt><dd>{mm(picture.height*design.channel)} mm</dd>
            <dt>墙高</dt><dd>{mm(picture.height)} mm</dd>
            <dt>墙段 / 折线</dt><dd>{picture.walls} / {picture.creaseCount}</dd>
          </dl>
        </section>}
        <details className="maze-about"><summary>折法与来源</summary>
          <p>立体图显示目标墙体。折痕图按每个交点的连接方向生成。用三维模拟观察实际折叠，复杂图案未验证连续无碰撞。</p>
          <p>Erik Demaine、Martin Demaine、Jason Ku，2010。Origami Maze Font · Folding Any Orthogonal Maze</p>
        </details>
      </aside>
      {doc&&grid?<MazeViews key={owner.current} grid={grid} doc={doc} channel={design.channel} camera={camera} setCamera={setCamera}
        active={active} disabled={busy||!!dialog} tool={tool} setTool={setTool} onEdit={onEdit}/>:
        <div className="maze-no-grid"><strong>{picture.error}</strong>
          <button onClick={()=>commit({...design,mode:'draw'})}>切换到自由绘制</button></div>}
      <div className="maze-status" role={error?'alert':'status'} data-error={!!error||!doc}>
        <span>{status}</span>
        {canCancel&&<button onClick={()=>{task.current?.abort();say('已停止导出。');}}>停止</button>}
        <span>{dirty?'未保存修改':'折纸迷宫'}</span>
      </div>
    </div>
    {dialog==='link'&&<MazeLinkDialog design={design} camera={camera} valid={!!doc} load={load} close={()=>showDialog(undefined)}/>}
    {dialog==='export'&&<MazeExportDialog close={()=>showDialog(undefined)} save={kind=>void save(kind)}/>}
  </>;
});
export default MazeGenerator;
