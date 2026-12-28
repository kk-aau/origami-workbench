import {forwardRef,useEffect,useImperativeHandle,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {loadPixelBoard,pixelBoardShapes,type PixelBoardAtlas} from '../app/pixelBoardData';
import {pixelBoardFactors,pixelBoardFile,pixelBoardFrameLabel,pixelBoardModel,readPixelBoard,type PixelBoardDesign} from '../app/pixelBoard';
import {boardPattern,centroid,pointIndex,tracePaper,type BoardView,type Point} from '../app/pixelBoardInteraction';
import {selectProjectFile} from '../app/selectProjectFile';
import {rememberNativeSave} from '../app/nativeSaveReceipt';
import {confirmWorkbench} from '../ui/decisions';
import type {GenerationHandle,GenerationProps} from './GenerationWorkspace';
import PixelBoardFolded from './PixelBoardFolded';
import PixelBoardPaper from './PixelBoardPaper';
import './PixelBoardGenerator.css';

type Design={atlas:PixelBoardAtlas;value:PixelBoardDesign};
const initial=():PixelBoardDesign=>({grid:140,frame:'o32',pattern:boardPattern('motif')});
const label=(grid:number)=>grid+' 等分　'+({132:'11 × 3 × 4',140:'7 × 5 × 4',144:'9 × 4 × 4'}[grid]);
const signature=(d:PixelBoardDesign)=>[d.grid,d.frame,...d.pattern].join('/');
const problem=(e:unknown)=>e instanceof Error?e.message:String(e);
function startingPoint(atlas:PixelBoardAtlas):Point{
  return atlas.n===132?[-Math.min(atlas.span*.62,21),-atlas.span*.23]:[-47,-12];
}

const PixelBoardGenerator=forwardRef<GenerationHandle,GenerationProps>(function PixelBoardGenerator({active,onSaveGridFile,onStatus},ref){
  const picker=useRef<HTMLInputElement>(null),owner=useRef(crypto.randomUUID());
  const [design,setDesign]=useState<Design>();
  const [baseline,setBaseline]=useState('');
  const [message,setMessage]=useState(''),[error,setError]=useState('');
  const [working,setWorking]=useState('');
  const intent=useRef<AbortController|null>(null);
  const [guide,setGuide]=useState(0);
  const [linked,setLinked]=useState(false);
  const [cell,setCell]=useState(166);
  const [view,setView]=useState<BoardView>('layout');
  const [trace,setTrace]=useState<Point>([-47,-12]);
  const [focus,locate]=useState(0);
  const [inspected,setInspected]=useState<{region:number;layer:number}>();
  const [past,setPast]=useState<string[][]>([]),[future,setFuture]=useState<string[][]>([]);
  const dirty=!!design&&signature(design.value)!==baseline;
  const busy=!!working;
  const model=useMemo(()=>design&&pixelBoardModel(design.atlas,design.value),[design]);
  const index=useMemo(()=>design&&pointIndex(design.atlas),[design?.atlas]);
  const traces=useMemo(()=>model&&index&&view==='trace'?tracePaper(model,index,trace):[],[model,index,view,trace]);
  const region=inspected?.region??model?.heaviest??0,layer=inspected?.layer??0;
  const paper=useMemo(()=>{
    if(view!=='depth'||!model)return [];
    const id=model.regions[region]?.stack[layer];if(id===undefined)return [];
    return model.atlas.faces[id].map<Point>(v=>[model.vertices[v][0],model.vertices[v][1]]);
  },[model,region,layer,view]);
  function clearNotice(){setMessage('');setError('');}
  async function run(note:string,job:(signal:AbortSignal)=>Promise<void>){
    if(intent.current)return;
    const op=new AbortController();intent.current=op;
    clearNotice();setWorking(note);
    try{await job(op.signal);}
    catch(e){if(!op.signal.aborted)setError(problem(e));}
    finally{if(intent.current===op){intent.current=null;setWorking('');}}
  }
  function show(next:Design,reset:boolean){
    setDesign(next);setView('layout');setGuide(0);setCell(166);setTrace(startingPoint(next.atlas));setInspected(undefined);
    if(reset){
      owner.current=crypto.randomUUID();
      setPast([]);setFuture([]);setLinked(false);setBaseline(signature(next.value));
    }
  }
  async function prepare(value:PixelBoardDesign,signal:AbortSignal){
    if(design&&value.grid===design.value.grid&&value.frame===design.value.frame)return {atlas:design.atlas,value};
    const atlas=await loadPixelBoard(value.grid,value.frame,signal);
    return {atlas,value};
  }
  const confirmReplace=()=>!dirty||confirmWorkbench('当前翻色板还没有保存。继续会丢失本次修改。',{
    title:'替换翻色板？',accept:'放弃修改并继续',cancel:'返回编辑',danger:true,
  });
  const newDesign=()=>run('正在准备翻色板…',async signal=>{
    if(!await confirmReplace())return;
    const next=await prepare(initial(),signal);
    if(!signal.aborted)show(next,true);
  });
  const open=(file?:File)=>run('正在打开设计…',async signal=>{
    const picked=file??await selectProjectFile(picker.current,'project');
    if(!picked||signal.aborted)return;
    const value=readPixelBoard(await picked.text());
    if(signal.aborted||!await confirmReplace())return;
    const next=await prepare(value,signal);
    if(signal.aborted)return;
    show(next,true);setMessage('已按图案、等分和轮廓重建折痕与层序。');
  });
  const save=(format:'cp'|'svg'|'json')=>run('正在准备文件…',async signal=>{
    if(!model)return;
    const file=pixelBoardFile(model,format,guide);
    const receipt=await onSaveGridFile(file,format==='json');
    if(signal.aborted)return;
    if(receipt.status==='cancelled'){setMessage('已取消保存。');return;}
    if(receipt.status==='browser'){setMessage('已发起下载，请在浏览器中核对文件。');return;}
    if(format==='json'){
      rememberNativeSave(receipt,'generate-file',owner.current);
      setBaseline(signature(model.design));
    }
    setMessage(format==='cp'?'已导出 CP。请另存层序文件以保留指定叠法。':'已保存 '+file.name);
  });
  function choose(grid:number,frame:string){
    if(!design)return;
    void run('正在读取离线数据…',async signal=>{
      const next=await prepare({...design.value,grid,frame},signal);
      if(!signal.aborted)show(next,false);
    });
  }
  useEffect(()=>{
    if(!active||design||intent.current||error)return;
    void newDesign();
  },[active,design,error]);
  useEffect(()=>()=>{intent.current?.abort();intent.current=null;},[]);
  function change(pattern:string[],begin:boolean){
    if(!design||intent.current)return;
    clearNotice();setInspected(undefined);
    if(begin)setPast(last=>[...last.slice(-99),design.value.pattern]);
    setFuture([]);setDesign({...design,value:{...design.value,pattern}});
  }
  function travel(back:boolean){
    const pattern=back?past.at(-1):future[0];
    if(!design||!pattern||intent.current)return;
    clearNotice();setInspected(undefined);
    setPast(back?past.slice(0,-1):[...past,design.value.pattern]);
    setFuture(back?[design.value.pattern,...future]:future.slice(1));
    setDesign({...design,value:{...design.value,pattern}});
  }
  useEffect(()=>{
    if(!active)return;
    const handle=(e:KeyboardEvent)=>{
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]'))return;
      const key=e.key.toLowerCase();
      if(key==='z'||key==='y'){e.preventDefault();e.stopPropagation();travel(key==='z'&&!e.shiftKey);}
    };
    window.addEventListener('keydown',handle,true);
    return ()=>window.removeEventListener('keydown',handle,true);
  },[active,design,past,future]);
  useImperativeHandle(ref,() => ({
    status:()=>({name:design?'向心翻色板 · '+design.value.grid+' 等分':'向心翻色板',dirty,busy,present:!!design}),
    pending:()=>({count:Number(dirty),canSaveOnClose:dirty&&!busy}),
    saveOwner:()=>design?owner.current:undefined,
    newDesign,open,save:()=>save('json'),exportCP:()=>save('cp'),
  }));
  useLayoutEffect(()=>onStatus(),[active,dirty,busy,design?.value.grid,baseline]);
  const atlas=design?.atlas;
  return <>
    <div className="gen-actions pb-actions" role="group" aria-label="翻色板文件">
      <input ref={picker} type="file" hidden accept=".oripixel.json,.json" aria-label="打开翻色板层序文件"
        onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void open(f);}}/>
      <button disabled={busy} title="新建翻色板（Ctrl+N）" onClick={()=>void newDesign()}>新建</button>
      <button disabled={busy} title="打开层序文件（Ctrl+O）" onClick={()=>void open()}>打开</button>
      <button disabled={busy||!design} title="保存图案、折痕和完整层序（Ctrl+S）" onClick={()=>void save('json')}>保存层序</button>
      <span className="gen-rule"/>
      <button disabled={busy||!design} onClick={()=>void save('svg')}>打线图 SVG</button>
      <button className="pb-primary" disabled={busy||!design} onClick={()=>void save('cp')}>导出 CP</button>
    </div>
    <div className="pb-body" data-grid={atlas?.n} data-frame={atlas?.shape} data-ready={!!model&&!busy} aria-busy={busy}>
      {atlas&&model&&<div className="pb-options">
        <label>正方形纸<select id="pb-grid" disabled={busy} value={atlas.n} onChange={e=>{
          const grid=Number(e.target.value),list=pixelBoardShapes[grid];
          choose(grid,list.includes(atlas.shape)?atlas.shape:list[0]);
        }}>{[140,144,132].map(n=><option key={n} value={n}>{label(n)}</option>)}</select></label>
        <label>折后轮廓<select id="pb-frame" disabled={busy} value={atlas.shape} onChange={e=>choose(atlas.n,e.target.value)}>
          {pixelBoardShapes[atlas.n].map(k=><option key={k} value={k}>{pixelBoardFrameLabel(k)}</option>)}
        </select></label>
        <label>打线参考<select id="pb-guides" disabled={busy} value={guide} onChange={e=>setGuide(Number(e.target.value))}>
          <option value="0">不显示定位线</option>
          {pixelBoardFactors(atlas.n).map((n,i)=><option key={n} value={n}>第 {i+1} 步 · {n} 等分</option>)}
        </select></label>
        <span className="pb-tag" title="采用理想零厚度纸张，实际折叠路径和纸厚尚未验证">整纸静态平折已验证 · 未实折</span>
      </div>}
      {model&&atlas&&<div className="pb-content" inert={busy||!active}>
        <PixelBoardPaper model={model} view={view} guide={guide} cell={cell} linked={linked} traces={traces} paper={paper}
          focus={focus} onCell={i=>{setCell(i);setView('spots');}} onTrace={setTrace}/>
        <PixelBoardFolded model={model} view={view} setView={v=>{setView(v);setInspected(undefined);}}
          traces={traces} selectTrace={key=>{
            const [x,y]=atlas.tips[cell];
            setTrace(key==='tip'?[x*.9995,y*.9995]:key==='little'?centroid(atlas.angle):startingPoint(atlas));
          }}
          cell={cell} setCell={setCell} linked={linked} toggle={()=>setLinked(v=>!v)}
          region={region} layer={layer} inspect={(i,j)=>setInspected({region:i,layer:j})} focus={()=>locate(n=>n+1)}
          onPattern={change} undo={()=>travel(true)} canUndo={!!past.length} disabled={busy}
          preset={kind=>change(kind==='invert'?model.design.pattern.map(row=>row.replace(/[01]/g,t=>t==='1'?'0':'1')):boardPattern(kind),true)}/>
      </div>}
      <div className="pb-feedback" role={error?'alert':'status'}>
        {error||working||message||(!model?'正在加载向心翻色板…':
          (model.fractional?'该轮廓含分数折点，可放大 SVG 定位。':'折点均在整格或半格上。')+
          'CP 只保留折痕，保存层序可恢复图案。'+(model.peak>=80?'此方案局部较厚。':''))}
        {error&&!model&&<button onClick={()=>void newDesign()}>重新加载</button>}
      </div>
    </div>
  </>;
});
export default PixelBoardGenerator;
