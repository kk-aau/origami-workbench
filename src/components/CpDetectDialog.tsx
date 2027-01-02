import {useId,useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import {CpDetectClient,type CpDetectProgress,type CpDetectResult,type CpDetectSolveOutcome} from '../app/cpDetectClient';
import {clipCorner,drawLoupe,frameQuad,LOUPE_SIZE_PX,loupeOffset,QUAD_KEYS,validCrop,type Point,type Quad} from './cpDetectCropLoupe';
import AppDialog from './AppDialog';
import './CpDetectDialog.css';

interface Props {
  onClose:()=>void;
  onOpen:(projectJson:string,name:string,review:boolean)=>Promise<void>;
}
type Picture={source:ImageData;fileName:string};
type Selection='original'|'solution'|'supplement';
type Ready=Picture & {
  kind:'ready';quad:Quad;rectified:ImageData;warning?:string;
  result?:CpDetectResult;solution?:CpDetectSolveOutcome;supplement?:CpDetectSolveOutcome;selected?:Selection;
};
type Rights=Picture & {kind:'rights';previous?:Ready};
type Stage={kind:'pick'} | Rights | Ready | {kind:'crop';base:Rights|Ready;quad:Quad};
type Job='decode'|'rectify'|'detect'|'auto'|'manual'|'review'|'import';
const labels:Record<Job,string>={
  decode:'正在读取图像',rectify:'正在矫正图像',detect:'正在检测折痕',
  auto:'正在自动求解（约 25 秒）',manual:'正在精确求解，可随时停止',
  review:'正在准备折痕工程',import:'正在打开折痕工程',
};
const nameFor=(fileName:string)=>fileName.replace(/\.[^.]+$/,'').trim()||'图像检测 CP';

export function detectionSolveMode({paperOnly,auxiliaryOnly,topology,solveInput,measurementWarning}:CpDetectResult){
  if(paperOnly||auxiliaryOnly||topology.blocked||!solveInput)return 'none';
  return topology.repairSites===0&&!measurementWarning?'auto':'manual';
}

// Preview, direct import and review must all refer to the same version.
export function detectionVersion(image:Pick<Ready,'selected'|'solution'|'supplement'|'result'>){
  if(!image.selected||image.selected==='original')return image.result;
  const solution=image[image.selected];
  if(image.selected==='supplement'&&!solution?.ok)return;
  if(!solution?.preview)return;
  const foldJson=solution.ok?solution.foldJson:solution.partialFoldJson;
  if(foldJson)return {foldJson,preview:solution.preview,edges:solution.edges};
}

export default function CpDetectDialog({onClose,onOpen}:Props){
  const [stage,setStage]=useState<Stage>({kind:'pick'});
  const [confirmed,setConfirmed]=useState(false);
  const [name,setName]=useState('');
  const [sideInput,setSideInput]=useState('300');
  const side=Number(sideInput);
  const validSide=Number.isFinite(side)&&side>0;
  const [model,setModel]=useState<File>();
  const modelInput=useRef<HTMLInputElement>(null);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [job,setJob]=useState<Job>(),[progress,setProgress]=useState<CpDetectProgress>();
  const [client]=useState(()=>new CpDetectClient(setProgress));
  const input=useRef<HTMLInputElement>(null),choose=useRef<HTMLButtonElement>(null);
  const active=useRef<{job:Job}|null>(null);
  const feedback=useRef<HTMLParagraphElement>(null);
  useLayoutEffect(()=>{feedback.current?.scrollIntoView({block:'nearest'});},[error,notice]);
  useLayoutEffect(()=>()=>{active.current=null;client.cancel();},[client]);

  function clearFeedback(){setError('');setNotice('');}
  function finish(){active.current=null;setJob(undefined);setProgress(undefined);}
  function stop(){
    const task=active.current;
    if(!task||task.job==='import')return;
    finish();
    client.cancel();
    setNotice(task.job==='auto'||task.job==='manual'?'已停止求解，可重新求解或导入现有结果。':'已停止，可重新尝试。');
  }
  // Guard even synchronously repeated clicks and late completions. Invalidate
  // the old task before cancelling so a retry cannot inherit its callbacks.
  async function run<T>(job:Job,request:()=>Promise<T>,accept:(value:T)=>void,fallback?:()=>void){
    if(active.current)return;
    const task={job};
    active.current=task;
    clearFeedback();setJob(job);
    let value:T;
    try{value=await request();}
    catch(cause){
      if(active.current!==task)return;
      finish();
      if(cause instanceof Error&&cause.name==='AbortError')setNotice('已取消，当前内容已保留。');
      else{
        setError(cause instanceof Error?cause.message:String(cause));
        fallback?.();
      }
      return;
    }
    if(active.current!==task)return;
    finish();
    accept(value);
  }

  function pick(file?:File){
    if(!file||active.current||(stage.kind!=='pick'&&stage.kind!=='ready'))return;
    if(!/^image\/(png|jpeg|webp|bmp|gif)$/i.test(file.type)&&!(file.type===''&&/\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name))){
      clearFeedback();setError('请选择 PNG、JPG 或 WebP 等位图文件。');return;
    }
    void run('decode',()=>client.decode(file),source=>{
      setConfirmed(false);
      setStage({kind:'rights',source,fileName:file.name,previous:stage.kind==='ready'?stage:undefined});
    });
  }
  function rectify(base:Rights|Ready,quad?:Quad){
    if((base.kind==='rights'&&!confirmed)||(quad&&!validCrop(quad)))return;
    const {source,fileName}=base;
    void run('rectify',()=>client.rectify(source,quad),image=>{
      if(base.kind==='rights')setName(nameFor(fileName));
      setStage({kind:'ready',source,fileName,...image});
    },()=>{
      if(!quad){
        setStage({kind:'crop',base,quad:frameQuad(source)});
        setNotice('自动矫正失败，请手动对齐纸张四角。');
      }
    });
  }
  function detect(image:Ready){
    void run('detect',()=>client.detect(image.rectified,model),result=>{
      const detected={...image,result};
      setStage(detected);
      if(detectionSolveMode(result)==='auto')solve(detected,'auto');
    });
  }
  function solve(image:Ready,mode:'auto'|'manual',supplement=false){
    const result=image.result;
    if(!result||detectionSolveMode(result)==='none')return;
    const proposal=supplement?result.supplement:undefined;
    const input=supplement?proposal?.solveInput:result.solveInput;
    if(!input||supplement&&mode!=='manual')return;
    const key=supplement?'supplement':'solution';
    void run(mode,()=>client.solve(input,mode,proposal,result.foldJson),outcome=>{
      if(image[key]?.ok&&!outcome.ok){
        setNotice('本次未取得更好的解，已保留上次接受的结果。');
        return;
      }
      const next:Ready={...image,[key]:outcome,selected:key};
      if(!detectionVersion(next)){setNotice(outcome.text);return;}
      if(!outcome.ok)setNotice(outcome.text);
      setStage(outcome.ok?next:{...next,selected:image.selected??'original'});
    });
  }
  function open(image:Ready,review:boolean){
    const fold=detectionVersion(image)?.foldJson;
    if(!fold){setError('没有可导入的折痕图。');return;}
    const title=name.trim()||nameFor(image.fileName);
    if(!validSide){setError('请输入大于 0 的纸张边长。');return;}
    void run('review',()=>client.review(fold,title,review?image.rectified:undefined,side),
      data=>void run('import',()=>onOpen(data,title,review),onClose));
  }

  const busy=!!job;
  const result=stage.kind==='ready'?stage.result:undefined;
  const footer=job
    ?<><Progress job={job} progress={progress}/>{job!=='import'&&
      <button type="button" onClick={stop}>{job==='manual'||job==='auto'?'停止求解':'停止'}</button>}</>
    :stage.kind==='pick'
    ?<button type="button" onClick={onClose}>取消</button>
    :stage.kind==='rights'
    ?<>
      <button type="button" onClick={()=>{clearFeedback();setStage(stage.previous??{kind:'pick'});}}>返回</button>
      <button type="button" className="primary" disabled={!confirmed} onClick={()=>rectify(stage)}>继续</button>
    </>
    :stage.kind==='crop'
    ?<>
      <button type="button" onClick={()=>{clearFeedback();setStage(stage.base);}}>取消裁剪</button>
      <button type="button" className="primary" disabled={!validCrop(stage.quad)} onClick={()=>rectify(stage.base,stage.quad)}>应用裁剪</button>
    </>
    :<>
      <button type="button" className="cp-detect-repick" onClick={()=>input.current?.click()}>重新选择</button>
      <button type="button" onClick={()=>{clearFeedback();setStage({kind:'crop',base:stage,quad:stage.quad});}}>调整裁剪</button>
      {result?<><button type="button" disabled={!validSide} onClick={()=>open(stage,true)} title="附带 50% 不透明度的矫正底图，在折痕编辑器中检查">检查并修复</button>
        <button type="button" className="primary" disabled={!validSide} onClick={()=>open(stage,false)}>
          {stage.selected==='supplement'?'导入补线候选':stage.selected==='solution'?'导入'+solutionLabel(stage.solution):stage.solution||stage.supplement?'导入原始识别':'导入为折痕工程'}
        </button></>
        :<button type="button" className="primary" onClick={()=>detect(stage)}>开始检测</button>}
    </>;

  return <AppDialog title="从图像检测 CP · 测试版" className="cp-detect" busy={busy} closeDisabled={busy}
    initialFocusRef={choose} onCancel={stop} onClose={onClose} footer={footer}>
    <input ref={input} hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" aria-label="折痕图像"
      onChange={event=>{const file=event.target.files?.[0];event.target.value='';pick(file);}}/>
    {stage.kind==='pick'&&<>
      <div className="cp-detect-drop" onDragOver={event=>event.preventDefault()}
        onDrop={event=>{event.preventDefault();event.stopPropagation();pick(event.dataTransfer.files[0]);}}>
        <svg width="50" height="50" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M4 15V4h11m18 0h11v11m0 18v11H33m-18 0H4V33"/>
          <path d="M11 11h26v26H11zM11 11l26 26M11 37l26-26"/><path strokeDasharray="3 2" d="M24 11v26M11 24h26"/>
        </svg>
        <strong>拖入一张折痕图，识别为可编辑的 CP</strong>
        <p>支持 PNG、JPG、WebP 等格式。纸边完整、线条清晰的图片效果更好。</p>
        <button ref={choose} type="button" className="ui-button primary" disabled={busy} onClick={()=>input.current?.click()}>选择图像…</button>
      </div>
      <p className="cp-detect-hint">图像仅在本设备处理，不会上传。默认使用折纸工坊内置模型。</p>
    </>}
    {stage.kind==='rights'&&<>
      <Preview image={stage.source} label="待检测的图像" caption={stage.fileName}/>
      <p>折痕图是设计者的作品。请仅使用自己的设计或已获授权的图像。</p>
      <label className="cp-detect-rights"><input type="checkbox" checked={confirmed} disabled={busy}
        onChange={event=>setConfirmed(event.target.checked)}/>我确认已合法取得这张折痕图，并有权使用它。</label>
    </>}
    {stage.kind==='crop'&&<Crop source={stage.base.source} quad={stage.quad} disabled={busy}
      onChange={quad=>{clearFeedback();setStage({...stage,quad});}}/>}
    {stage.kind==='ready'&&(result
      ?<>
        <Detection image={stage} result={result} disabled={busy} onSolve={supplement=>solve(stage,'manual',supplement)}
          onSelect={selected=>{clearFeedback();setStage({...stage,selected});}}/>
        <div className="cp-detect-project">
          <label className="cp-detect-name">工程名称<input type="text" value={name} placeholder={nameFor(stage.fileName)}
            disabled={job==='review'||job==='import'} onChange={event=>setName(event.target.value)}/></label>
          <label className="cp-detect-name">纸张边长 (mm)<input type="number" step="any" value={sideInput}
            aria-invalid={!validSide} disabled={job==='review'||job==='import'} onChange={event=>setSideInput(event.target.value)}/></label>
        </div>
        {validSide?<p className="cp-detect-hint">按正方形纸张导入。「检查并修复」会附上半透明底图。</p>
          :<p role="alert">请输入大于 0 的纸张边长。</p>}
      </>
      :<>
        <Preview image={stage.rectified} label="矫正后的折痕图像预览" caption={`矫正图像 · ${stage.rectified.width} × ${stage.rectified.height} px`}/>
        <p className="cp-detect-hint">{stage.warning||'请检查纸张四边是否完整。若仍有偏差，可调整裁剪后再检测。'}</p>
        <details className="cp-detect-model">
          <summary>高级选项 · {model?'本地模型（'+model.name+'）':'工坊内置模型'}</summary>
          <p>可选用 pixel-vertex-synthetic-20260916 的原始 model.onnx。检测时校验文件，仅在本机使用，关闭窗口后清除。</p>
          <input ref={modelInput} hidden type="file" accept=".onnx" aria-label="本地模型"
            onChange={event=>{
              const file=event.target.files?.[0];event.target.value='';
              if(file&&!active.current){clearFeedback();setModel(file);}
            }}/>
          <button type="button" className="ui-button" onClick={()=>modelInput.current?.click()} disabled={busy}>选择本地模型…</button>
          {model&&<button type="button" className="ui-button" onClick={()=>{clearFeedback();setModel(undefined);}} disabled={busy}>恢复内置模型</button>}
        </details>
      </>)}
    {notice&&<p ref={error?undefined:feedback} role="status">{notice}</p>}
    {error&&<p ref={feedback} role="alert">{error}</p>}
  </AppDialog>;
}

function Progress({job,progress}:{job:Job;progress?:CpDetectProgress}){
  const model=progress?.stage==='model'?progress:null;
  const measured=progress&&progress.total>0?progress:null;
  const label=model?'正在加载模型':progress?.stage==='inference'?'正在识别线条与顶点':
    progress?.stage==='boundary'?'正在复核纸边交点':progress?.stage==='compile'?'正在生成折痕图':
    progress?.stage==='measure'?'正在测量图像中的折痕':progress?.stage==='supplement'?'正在复核可能漏掉的线':
    progress?.stage==='refit'?'正在收紧交点位移并重新求解':labels[job];
  const kb=model&&model.total>0&&model.total<1048576;
  const size=(bytes:number)=>(bytes/(kb?1024:1048576)).toFixed(1);
  return <span className="cp-detect-progress" role="status">
    {label}… {model?`${size(model.loaded)}${model.total>0?' / '+size(model.total):''} ${kb?'KB':'MB'}`:
      measured&&`${measured.loaded} / ${measured.total}`}
    <progress aria-label={label} max={measured?.total??1} value={measured?.loaded}/>
  </span>;
}

function Preview({image,label,caption}:{image:ImageData;label:string;caption:string}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{ref.current?.getContext('2d')?.putImageData(image,0,0);},[image]);
  return <figure className="cp-detect-preview">
    <figcaption>{caption}</figcaption>
    <canvas ref={ref} width={image.width} height={image.height} role="img" aria-label={label}/>
  </figure>;
}

function solutionLabel(solution?:CpDetectSolveOutcome){
  if(!solution?.ok)return '部分求解结果';
  return solution.exact?'精确求解结果':'近似求解结果';
}

function Detection({image,result,disabled,onSolve,onSelect}:{
  image:Ready;result:CpDetectResult;disabled:boolean;onSolve:(supplement:boolean)=>void;onSelect:(selected:Selection)=>void;
}){
  const {solution,supplement,selected='original'}=image;
  const versionName=useId();
  const {blocked}=result.topology;
  const proposal=result.supplement;
  const extra=selected==='supplement'&&proposal;
  const repairSites=extra?extra.repairSites:result.topology.repairSites;
  const measured=extra?extra.measuredLines:result.measuredLines;
  const label=solutionLabel(solution);
  const current=selected==='original'?undefined:image[selected];
  const caption=selected==='original'?'原始识别':extra?'补线 · '+solutionLabel(supplement):label;
  const {preview,edges}=detectionVersion(image)??{};
  return <>
    <div className="cp-detect-pair">
      <Preview image={image.rectified} label="矫正后的折痕图像预览" caption="矫正图像"/>
      {preview&&<Preview image={preview} label="检测到的折痕图预览" caption={`${caption}${edges==null?'':' · '+edges+' 条边'}`}/>}
    </div>
    <div className="cp-detect-legend">
      <span>山折</span><span>谷折</span><span>边界</span><span>其他</span>
    </div>
    <div className="cp-detect-solve">
      <div role="status">
        {result.paperOnly?'只检测到纸边，未检测到内部折痕。可检查四角或手动修复。':
          result.auxiliaryOnly?'只检测到纸边和辅助线，没有可求解的内部折线。可导入检查并继续绘制。':
          blocked?'折痕拓扑未通过检查，无法求解。请先检查并修复。':
          repairSites>0?`识别到 ${repairSites} 处拓扑问题。请检查交点、山谷方向和纸边。`:
          !result.solveInput?'缺少求解数据，可检查或导入原始识别结果。':null}
        {current&&<p>{current.text}</p>}
        {result.measurementWarning&&<p>{result.measurementWarning}</p>}
        {result.supplementWarning&&<p>{result.supplementWarning}</p>}
        {!!measured&&<p className="cp-detect-hint">已测量 {measured} 段图像线条{extra?'，本版本另含 '+extra.added+' 段补线，橙色标出新增位置。':'。'}
          {current?.ok&&current.maxMovement!=null&&current.maxMovement>0&&
            '最大移动约为纸边长的 '+(current.maxMovement*100).toFixed(3)+'%。'}
        </p>}
      </div>
      {detectionSolveMode(result)!=='none'&&!solution?.exact&&
        <button type="button" className="ui-button" disabled={disabled} onClick={()=>onSolve(false)}>
          {extra?'求解原始识别':'精确求解'}
        </button>}
    </div>
    {proposal&&!supplement&&<div className="cp-detect-proposal">
      <span>对照原图发现 {proposal.added} 段可能漏线。可单独试算，保留原图。</span>
      <button type="button" className="ui-button" disabled={disabled} onClick={()=>onSolve(true)}>试算补线</button>
    </div>}
    {(solution||supplement)&&<div role="group" aria-label="预览和导入版本" className="cp-detect-choice">
      <label><input type="radio" name={versionName} checked={selected==='original'} disabled={disabled} onChange={()=>onSelect('original')}/>原始识别</label>
      {solution&&<label><input type="radio" name={versionName} checked={selected==='solution'} disabled={disabled} onChange={()=>onSelect('solution')}/>{label}</label>}
      {supplement&&<label><input type="radio" name={versionName} checked={selected==='supplement'} disabled={disabled} onChange={()=>onSelect('supplement')}/>补线{solutionLabel(supplement)}</label>}
    </div>}
  </>;
}

type Corner=keyof Quad;
const cornerNames:Record<Corner,string>={top_left:'左上角',top_right:'右上角',bottom_right:'右下角',bottom_left:'左下角'};
const arrows:Record<string,Point>={
  ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1},
};
function Crop({source,quad,disabled,onChange}:{
  source:ImageData;quad:Quad;disabled:boolean;onChange:(quad:Quad)=>void;
}){
  const image=useRef<HTMLCanvasElement>(null),loupe=useRef<HTMLCanvasElement>(null);
  const [drag,setDrag]=useState<{key:Corner;id:number;from:Point;anchor:Point;pane:DOMRect}>();
  const {width,height}=source;
  const handle=drag&&quad[drag.key];
  useLayoutEffect(()=>{image.current?.getContext('2d')?.putImageData(source,0,0);},[source]);
  useLayoutEffect(()=>{
    if(handle&&image.current&&loupe.current)drawLoupe(loupe.current,image.current,quad,handle);
  },[handle,quad]);

  function move(event:PointerEvent<HTMLButtonElement>){
    if(!drag||disabled||event.pointerId!==drag.id)return;
    const {key,pane,anchor,from}=drag;
    onChange({...quad,[key]:clipCorner({
      x:anchor.x+(event.clientX-from.x)*width/pane.width,
      y:anchor.y+(event.clientY-from.y)*height/pane.height,
    },source)});
  }
  const px=drag&&handle?{x:handle.x/width*drag.pane.width,y:handle.y/height*drag.pane.height}:null;
  const offset=drag&&px?loupeOffset(px,drag.pane):null;
  return <>
    <p>拖动四角对齐纸边。选中角点后可用方向键微调。</p>
    <div className="cp-detect-crop" style={{width:`min(100%, ${50*width/height}dvh)`}}>
      <canvas ref={image} width={width} height={height} role="img" aria-label="原图"/>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
        <polygon points={QUAD_KEYS.map(key=>`${quad[key].x},${quad[key].y}`).join(' ')} vectorEffect="non-scaling-stroke"/>
      </svg>
      {QUAD_KEYS.map(key=><button key={key} type="button" aria-label={cornerNames[key]} disabled={disabled}
        style={{left:`${quad[key].x/width*100}%`,top:`${quad[key].y/height*100}%`}}
        onKeyDown={event=>{
          const delta=arrows[event.key];if(!delta)return;
          event.preventDefault();
          const step=event.shiftKey?10:1;
          onChange({...quad,[key]:clipCorner({x:quad[key].x+delta.x*step,y:quad[key].y+delta.y*step},source)});
        }}
        onPointerDown={event=>{
          const pane=image.current?.getBoundingClientRect();
          if(!pane?.width||!pane.height||drag||event.button!==0||!event.isPrimary)return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDrag({key,id:event.pointerId,from:{x:event.clientX,y:event.clientY},anchor:quad[key],pane});
        }}
        onPointerMove={move} onLostPointerCapture={event=>{if(drag?.id===event.pointerId)setDrag(undefined);}}/>)}
      {px&&offset&&<canvas ref={loupe} aria-hidden="true" className="cp-detect-loupe" data-testid="cp-detect-crop-loupe"
        style={{left:px.x+offset.x,top:px.y+offset.y,width:LOUPE_SIZE_PX,height:LOUPE_SIZE_PX}}/>}
    </div>
    {!validCrop(quad)&&<p role="alert">请按顺时针排列四角，避免交叉或重叠。</p>}
  </>;
}
