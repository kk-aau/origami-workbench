import {useEffect,useRef,useState} from 'react';
import AppDialog from './AppDialog';
import {LOUPE_SIZE_PX,loupeWindow,loupeImageRect,loupeOffset,projectToLoupe,quadEdges} from './cpDetectCropLoupe';
import {appAsset} from '../app/webRuntime';
import {importDocument} from '../core/formats';
import initCpDetect,{cp_detect_auto_rectify_rgba,cp_detect_manual_rectify_rgba} from '../wasm/cpdetect/oristudio_cp_detect_wasm.js';

const MODEL_URL=appAsset('models/cp-detector/pixel-vertex-synthetic-20260916/model.onnx');
let initPromise:Promise<unknown>|null=null;
const ensureWasm=()=>initPromise??=initCpDetect();

type Rectified={width:number;height:number;data:Uint8ClampedArray};
type Point={x:number;y:number};
type Quad={top_left:Point;top_right:Point;bottom_right:Point;bottom_left:Point};
const QUAD_KEYS=['top_left','top_right','bottom_right','bottom_left'] as const;

async function fileToImageData(file:File):Promise<ImageData>{
  const bitmap=await createImageBitmap(file);
  try{
    const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
    const width=Math.max(1,Math.round(bitmap.width*scale)),height=Math.max(1,Math.round(bitmap.height*scale));
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context)throw Error('浏览器无法创建图像画布。');
    context.drawImage(bitmap,0,0,width,height);
    return context.getImageData(0,0,width,height);
  }finally{bitmap.close();}
}
function rectifyFromWasm(out:{width:number;height:number;rgba():Uint8Array;reportJson():string;free():void}){
  try{return{width:out.width,height:out.height,data:new Uint8ClampedArray(out.rgba())};}
  finally{out.free();}
}

/** 主页「我的折痕」→ 从图像检测 CP：ori-studio cp-detect 的像素模型管线。 */
export default function CpDetectDialog({onClose,onImport,onReview}:{onClose:()=>void;onImport:(foldJson:string,name:string)=>void;onReview?:(projectJson:string,name:string)=>void}){
  const [stage,setStage]=useState<'pick'|'rights'|'busy'|'ready'|'detected'>('pick');
  const [busyText,setBusyText]=useState('');
  const [error,setError]=useState('');
  const [source,setSource]=useState<{width:number;height:number;data:Uint8ClampedArray}|null>(null);
  const [sourceUrl,setSourceUrl]=useState('');
  const [rectified,setRectified]=useState<Rectified|null>(null);
  const [quad,setQuad]=useState<Quad|null>(null);
  const [cropping,setCropping]=useState(false);
  const [dragging,setDragging]=useState<number|null>(null);
  const [foldJson,setFoldJson]=useState<string|null>(null);
  const [edges,setEdges]=useState(0);
  const [name,setName]=useState('图像检测 CP');
  const [sourceName,setSourceName]=useState('');
  const [hasSolveInput,setHasSolveInput]=useState(false);
  const [solving,setSolving]=useState(false);
  const [solveOutcome,setSolveOutcome]=useState<{ok:boolean;text:string;foldJson?:string;partialFoldJson?:string}|null>(null);
  const [topology,setTopology]=useState<{blocked:boolean;repairSites:number}|null>(null);
  const [modelProgress,setModelProgress]=useState<{loaded:number;total:number}|null>(null);
  const [rightsChecked,setRightsChecked]=useState(false);
  const worker=useRef<Worker|null>(null);
  const preview=useRef<HTMLCanvasElement|null>(null);
  const detectedPreview=useRef<HTMLCanvasElement|null>(null);
  const sourceImg=useRef<HTMLImageElement|null>(null);
  const loupeRef=useRef<HTMLCanvasElement|null>(null);
  const [pane,setPane]=useState<{width:number;height:number}|null>(null);
  const input=useRef<HTMLInputElement|null>(null);

  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;},[]);
  useEffect(()=>{
    const canvas=preview.current;if(!canvas||!rectified)return;
    canvas.width=rectified.width;canvas.height=rectified.height;
    canvas.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(rectified.data),rectified.width,rectified.height),0,0);
  },[rectified,stage,cropping]);

  useEffect(()=>{if(detectedPreview.current&&foldJson)drawFoldPreview(detectedPreview.current,foldJson);},[foldJson,stage]);

  useEffect(()=>{
    const canvas=loupeRef.current, img=sourceImg.current;
    if(dragging===null||!quad||!canvas||!img||!source)return;
    drawLoupe(canvas,img,quad,quad[QUAD_KEYS[dragging]],source);
  },[dragging,quad,source]);

  function reset(){setStage('pick');setSource(null);setSourceUrl('');setRectified(null);setQuad(null);setCropping(false);setFoldJson(null);setError('');setBusyText('');setEdges(0);setHasSolveInput(false);setSolving(false);setSolveOutcome(null);setRightsChecked(false);if(input.current)input.current.value='';}

  async function pick(file:File|undefined){
    if(!file)return;
    if(!file.type.startsWith('image/')){setError('请选择 PNG、JPG、WebP 等图像文件。');return;}
    setError('');setFoldJson(null);setSolveOutcome(null);setHasSolveInput(false);setStage('busy');setBusyText('正在读取图像…');
    try{
      const image=await fileToImageData(file);
      setSource({width:image.width,height:image.height,data:image.data});
      setSourceUrl(URL.createObjectURL(file));
      setSourceName(file.name.replace(/\.[^.]+$/,''));
      setRightsChecked(false);
      setStage('rights');
    }catch(cause){
      setError('无法读取这张图像：'+(cause instanceof Error?cause.message:String(cause)));setStage('pick');
    }
  }

  async function confirmRights(){
    if(!source||!rightsChecked)return;
    setError('');setStage('busy');setBusyText('正在定位纸张轮廓并矫正图像…');
    const image=source;
    try{
      await ensureWasm();
      const out=cp_detect_auto_rectify_rgba(new Uint8Array(image.data.buffer,image.data.byteOffset,image.data.byteLength),image.width,image.height,1024);
      let report:any={};
      try{report=JSON.parse(out.reportJson());}catch{}
      setQuad(report?.source_quad??null);
      setRectified(rectifyFromWasm(out));
      setStage('ready');
    }catch(cause){
      setError('无法自动定位纸张边界，请手动拖动四个角裁剪。（'+(cause instanceof Error?cause.message:String(cause))+'）');
      setQuad({top_left:{x:0,y:0},top_right:{x:image.width,y:0},bottom_right:{x:image.width,y:image.height},bottom_left:{x:0,y:image.height}});
      setCropping(true);setStage('ready');
    }
  }

  function startCrop(){
    if(!source)return;
    setQuad(q=>q??{top_left:{x:0,y:0},top_right:{x:source.width,y:0},bottom_right:{x:source.width,y:source.height},bottom_left:{x:0,y:source.height}});
    setCropping(true);setError('');
  }
  function applyCrop(){
    if(!source||!quad)return;
    setStage('busy');setBusyText('正在按手动裁剪矫正图像…');setError('');
    try{
      const out=cp_detect_manual_rectify_rgba(new Uint8Array(source.data.buffer,source.data.byteOffset,source.data.byteLength),source.width,source.height,1024,JSON.stringify(quad));
      setRectified(rectifyFromWasm(out));setCropping(false);setFoldJson(null);setSolveOutcome(null);setHasSolveInput(false);
      setStage('ready');
    }catch(cause){setError('手动裁剪矫正失败：'+(cause instanceof Error?cause.message:String(cause)));setStage('ready');}
  }

  function detect(){
    if(!rectified)return;
    setError('');setSolveOutcome(null);setStage('busy');setBusyText('正在检测折痕…（首次会加载约 1.5 MB 的检测模型）');
    try{
      if(!worker.current){
        worker.current=new Worker(new URL('../workers/cpDetectWeb.worker.ts',import.meta.url),{type:'module'});
      }
      worker.current.onmessage=(event:MessageEvent)=>{
        const data=event.data;
        if(data?.type==='result'&&typeof data.foldJson==='string'){
          setFoldJson(data.foldJson);
          try{setEdges(JSON.parse(data.foldJson).edges_vertices?.length??0);}catch{setEdges(0);}
          setHasSolveInput(!!data.hasSolveInput);
          const topo=candidateTopology(data.report);
          setTopology(topo);
          (window as any).__lastCpDetectReport = data.report;
          setStage('detected');
          if(data.hasSolveInput&&!topo.blocked&&topo.repairSites===0){
            setSolving(true);setSolveOutcome(null);
            worker.current?.postMessage({type:'solve',timeoutSeconds:25});
          }
        }else if(data?.type==='model-progress'){
          setModelProgress({loaded:Number(data.loaded)||0,total:Number(data.total)||0});
        }else if(data?.type==='error'){
          setError('图像检测失败：'+String(data.message??'未知错误'));setStage('ready');
        }else if(data?.type==='solved'){
          setSolving(false);
          const result=data.result??{};
          const report=result.solved?.movement_report??{};
          const status=result.solved?.status;
          if(report.accepted&&result.fold){
            setSolveOutcome({ok:true,text:status==='solved'?'精确求解成功：已找到精确解。':'求解已接受（近似），已返回改进后的坐标。',foldJson:JSON.stringify(result.fold)});
          }else if(report.timed_out){
            const partial=result.partial_fold?JSON.stringify(result.partial_fold):undefined;
            setSolveOutcome({ok:false,text:'精确求解超时，没有得到可接受的结果。'+(partial?'可导入部分求解结果。':'仍可导入原始识别结果。'),partialFoldJson:partial});
          }else{
            const reasons=(report.rejection_reasons??[]).join(', ');
            setSolveOutcome({ok:false,text:'精确求解未接受'+(reasons?'：'+reasons:'')+'。仍可导入原始识别结果。'});
          }
        }else if(data?.type==='solve-error'){
          setSolving(false);setSolveOutcome({ok:false,text:'精确求解出错：'+String(data.message??'未知错误')});
        }
      };
      worker.current.onerror=(event)=>{setError('图像检测 worker 出错：'+(event.message||'未知错误'));setStage('ready');setSolving(false);};
      worker.current.postMessage({type:'detect',modelUrl:MODEL_URL,width:rectified.width,height:rectified.height,rgba:rectified.data.buffer,threshold:0.35});
    }catch(cause){setError('图像检测无法启动：'+(cause instanceof Error?cause.message:String(cause)));setStage('ready');}
  }

  function solveExact(){
    if(!worker.current||!hasSolveInput)return;
    setSolving(true);setSolveOutcome(null);
    worker.current.postMessage({type:'solve',timeoutSeconds:25});
  }

  function stopSolve(){
    worker.current?.terminate();worker.current=null;setSolving(false);
    setSolveOutcome({ok:false,text:'已停止精确求解。可导入原始识别结果，或再试一次。'});
  }

  async function reviewAndFix(){
    if(!foldJson||!onReview)return;
    try{
      const projectName=name.trim()||sourceName||'图像检测 CP';
      const {doc}=importDocument(foldJson,'fold',projectName);
      if(rectified){
        const canvas=document.createElement('canvas');canvas.width=rectified.width;canvas.height=rectified.height;
        const context=canvas.getContext('2d');if(!context)throw Error('无法创建底图画布。');
        context.putImageData(new ImageData(new Uint8ClampedArray(rectified.data),rectified.width,rectified.height),0,0);
        const dataUrl=canvas.toDataURL('image/png');
        (doc as any).background={name:'检测底图',dataUrl,width:rectified.width,height:rectified.height,opacity:0.5,visible:true,placement:{origin:[0,0],axis:[1/rectified.width,0]}};
      }
      onReview(JSON.stringify(doc),projectName);
    }catch(cause){setError('检查并修复无法启动：'+(cause instanceof Error?cause.message:String(cause)));}
  }

  function moveDrag(event:React.PointerEvent<SVGSVGElement>){
    if(dragging===null||!quad||!source)return;
    const rect=event.currentTarget.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const x=Math.max(0,Math.min(source.width,(event.clientX-rect.left)/rect.width*source.width));
    const y=Math.max(0,Math.min(source.height,(event.clientY-rect.top)/rect.height*source.height));
    setQuad({...quad,[QUAD_KEYS[dragging]]:{x,y}});
  }

  const busy=stage==='busy'||solving;
  const footer=stage==='detected'
    ?<>
      {hasSolveInput&&!solveOutcome&&<button type="button" onClick={solveExact} disabled={busy}>{solving?'精确求解中…':'精确求解'}</button>}
      {solving&&<button type="button" onClick={stopSolve}>停止求解</button>}
      <button type="button" onClick={reset} disabled={busy}>重新选择</button>
      {solveOutcome?.foldJson
        ?<><button type="button" onClick={()=>onImport(foldJson??'',name.trim()||sourceName||'图像检测 CP')} disabled={busy}>导入原始识别</button><button type="button" className="diagram-library-primary" onClick={()=>onImport(solveOutcome.foldJson??'',name.trim()||sourceName||'图像检测 CP')} disabled={busy}>导入精确求解结果</button></>
        :solveOutcome?.partialFoldJson
          ?<><button type="button" onClick={()=>onImport(foldJson??'',name.trim()||sourceName||'图像检测 CP')} disabled={busy}>导入原始识别</button><button type="button" className="diagram-library-primary" onClick={()=>onImport(solveOutcome.partialFoldJson??'',name.trim()||sourceName||'图像检测 CP')} disabled={busy}>导入部分求解结果</button></>
          :<button type="button" className="diagram-library-primary" onClick={()=>onImport(foldJson??'',name.trim()||sourceName||'图像检测 CP')} disabled={busy}>导入为折痕工程</button>}
      {onReview&&<button type="button" onClick={()=>void reviewAndFix()} disabled={busy} title="在折痕编辑器中打开候选 CP，并附带 50% 不透明度的矫正图作为底图">检查并修复</button>}
    </>
    :stage==='ready'&&cropping
      ?<><button type="button" onClick={()=>setCropping(false)} disabled={busy}>取消裁剪</button><button type="button" className="diagram-library-primary" onClick={applyCrop} disabled={busy}>应用裁剪</button></>
      :stage==='ready'
        ?<><button type="button" onClick={reset} disabled={busy}>重新选择</button><button type="button" onClick={startCrop} disabled={busy}>调整裁剪</button><button type="button" className="diagram-library-primary" onClick={detect} disabled={busy}>开始检测</button></>
        :stage==='rights'
          ?<><button type="button" onClick={reset} disabled={busy}>返回</button><button type="button" className="diagram-library-primary" onClick={()=>void confirmRights()} disabled={!rightsChecked||busy}>继续</button></>
          :<><button type="button" onClick={onClose} disabled={busy}>取消</button></>;

  return <AppDialog title="从图像检测 CP" onClose={onClose} size="medium" className="modal" busy={busy} closeDisabled={busy} footer={footer}>
    {error&&<div className="callout warning" role="alert">{error}</div>}
    {stage==='pick'&&<>
      <p className="note">把折痕线稿图像交给 ori-studio 的 cp-detector 模型，自动找出棱边与顶点，生成可编辑的折痕图（CP）。</p>
      <div className="diagram-library-empty" onDragOver={event=>{event.preventDefault();}} onDrop={event=>{event.preventDefault();void pick(event.dataTransfer?.files?.[0]);}}>
        <p>选择或拖入一张折痕图案图像（PNG / JPG / WebP）。纸张四边清晰、线条干净的图像效果最好。</p>
        <input ref={input} type="file" accept="image/*" style={{display:'none'}} onChange={event=>void pick(event.target.files?.[0])}/>
        <button type="button" className="diagram-library-primary" onClick={()=>input.current?.click()}>选择图像…</button>
        <p className="note" style={{marginTop:8}}>检测器：ori-studio cp-detector <code>pixel-vertex-synthetic-20260916</code>（1.5 MB，首次使用时下载，仅在本设备上推理）。</p>
      </div>
    </>}
    {stage==='rights'&&source&&<>
      <p className="note">折痕图是设计者的作品。请只检测你有权使用的折痕图：你自己设计的、已公开供他人折叠的，或设计者已授权你使用的。图像仅在本设备上处理，不会被上传。</p>
      <img src={sourceUrl} alt="待检测的图像" draggable={false} style={{display:'block',maxWidth:'100%',maxHeight:300,border:'1px solid var(--line,#aaa)',borderRadius:6}}/>
      <label style={{display:'flex',gap:8,alignItems:'flex-start',marginTop:8}}>
        <input type="checkbox" checked={rightsChecked} onChange={event=>setRightsChecked(event.target.checked)}/>
        <span>我确认此折痕图是通过合法途径获得的，并且我有权使用它。</span>
      </label>
    </>}
    {busy&&<p role="status">{busyText||(solving?'正在精确求解（最长约 25 秒）…':'')}{modelProgress&&modelProgress.total>0&&stage==='busy'&&` 模型 ${(modelProgress.loaded/1048576).toFixed(1)} / ${(modelProgress.total/1048576).toFixed(1)} MB`}</p>}
    {stage==='ready'&&cropping&&source&&quad&&<>
      <p className="note">拖动四个角，把纸张四边对齐折痕图案的边缘，然后「应用裁剪」。</p>
      <div style={{position:'relative',display:'inline-block',maxWidth:'100%',lineHeight:0}}>
        <img ref={sourceImg} src={sourceUrl} alt="原图" draggable={false} style={{display:'block',maxWidth:'100%',maxHeight:420}}/>
        <svg viewBox={`0 0 ${source.width} ${source.height}`} style={{position:'absolute',left:0,top:0,width:'100%',height:'100%',touchAction:'none'}}
          onPointerMove={moveDrag} onPointerUp={()=>setDragging(null)} onPointerCancel={()=>setDragging(null)}>
          <polygon points={QUAD_KEYS.map(k=>`${quad[k].x},${quad[k].y}`).join(' ')} fill="rgba(245,158,11,0.15)" stroke="#f59e0b" strokeWidth={Math.max(1,source.width/400)}/>
          {QUAD_KEYS.map((key,index)=><circle key={key} cx={quad[key].x} cy={quad[key].y} r={Math.max(8,source.width/90)} fill="#fff" stroke="#f59e0b" strokeWidth={Math.max(1,source.width/400)} style={{cursor:'grab'}}
            onPointerDown={event=>{event.preventDefault();(event.currentTarget as Element).setPointerCapture?.(event.pointerId);const r=sourceImg.current?.getBoundingClientRect();if(r)setPane({width:r.width,height:r.height});setDragging(index);}}/>)}
        </svg>
        {dragging!==null&&pane&&quad&&source&&(()=>{
          const h=quad[QUAD_KEYS[dragging]];
          const off=loupeOffset({x:h.x/source.width*pane.width,y:h.y/source.height*pane.height},pane);
          return <canvas ref={loupeRef} aria-hidden="true" data-testid="cp-detect-crop-loupe"
            style={{position:'absolute',left:`calc(${h.x/source.width*100}% + ${off.x}px)`,top:`calc(${h.y/source.height*100}% + ${off.y}px)`,width:LOUPE_SIZE_PX,height:LOUPE_SIZE_PX,pointerEvents:'none',zIndex:10}}/>;
        })()}
      </div>
    </>}
    {stage!=='pick'&&!cropping&&rectified&&<>
      <p className="note">已矫正的图像（{rectified.width} × {rectified.height}）：</p>
      <canvas ref={preview} style={{width:'min(100%, 360px)',height:'auto',display:'block',border:'1px solid var(--line, #aaa)',borderRadius:6}} aria-label="矫正后的折痕图像预览"/>
    </>}
    {stage==='detected'&&foldJson&&<>
      <p className="note" role="status">检测完成：识别到 <strong>{edges}</strong> 条棱边。</p>
      <canvas ref={detectedPreview} style={{width:'min(100%, 420px)',height:'auto',display:'block',border:'1px solid var(--line, #aaa)',borderRadius:6,background:'#fff'}} aria-label="检测到的折痕图预览"/>
      <p className="note">红 = 山折，蓝 = 谷折，深灰 = 边界，浅灰 = 其他。</p>
      {solveOutcome&&<p className="note" role="status">{solveOutcome.text}</p>}
      {topology&&(topology.blocked||topology.repairSites>0)&&<p className="note" role="status">{topology.blocked?'识别出的折痕拓扑存在阻断性问题，无法自动精确求解；可直接导入后在折痕编辑器中修复。':`识别到 ${topology.repairSites} 处拓扑修复点（奇度顶点 / Maekawa / 边界 / 退化边等）。可导入后在折痕编辑器中修复，或按「精确求解」尝试。`}</p>}
      <label className="select-field">工程名称<input type="text" value={name} onChange={event=>setName(event.target.value)}/></label>
      <p className="note">导入后会在折痕文档库中新建一个折痕工程，可继续编辑、平折或导出。</p>
    </>}
  </AppDialog>;
}

function drawLoupe(canvas:HTMLCanvasElement,image:HTMLImageElement,quad:Quad,center:Point,size:{width:number;height:number}){
  const ratio=typeof window==='undefined'?1:(window.devicePixelRatio??1);
  canvas.width=LOUPE_SIZE_PX*ratio;canvas.height=LOUPE_SIZE_PX*ratio;
  const context=canvas.getContext('2d');if(!context)return;
  context.setTransform(ratio,0,0,ratio,0,0);
  context.fillStyle='#fff';context.fillRect(0,0,LOUPE_SIZE_PX,LOUPE_SIZE_PX);
  const w=loupeWindow(center,size.width,size.height);
  const rect=loupeImageRect(w,size.width,size.height);
  if(rect){
    const scale=image.naturalWidth>0?image.naturalWidth/size.width:1;
    context.imageSmoothingEnabled=false;
    context.drawImage(image,rect.sx*scale,rect.sy*scale,rect.sw*scale,rect.sh*scale,rect.dx,rect.dy,rect.dw,rect.dh);
  }
  context.lineWidth=1.5;context.strokeStyle='#3b82f6';
  context.beginPath();
  for(const [from,to] of quadEdges(quad)){const a=projectToLoupe(from,w),b=projectToLoupe(to,w);context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);}
  context.stroke();
  const mid=LOUPE_SIZE_PX/2,arm=14,gap=5;
  context.lineWidth=1;context.strokeStyle='rgba(0,0,0,0.75)';
  context.beginPath();
  context.moveTo(mid-arm,mid);context.lineTo(mid-gap,mid);
  context.moveTo(mid+gap,mid);context.lineTo(mid+arm,mid);
  context.moveTo(mid,mid-arm);context.lineTo(mid,mid-gap);
  context.moveTo(mid,mid+gap);context.lineTo(mid,mid+arm);
  context.stroke();
}

function candidateTopology(report:any):{blocked:boolean;repairSites:number}{
  const d=report?.quality_report?.compiler_report?.topology_diagnostics;
  if(!d)return {blocked:false,repairSites:0};
  if((d.blockers?.length??0)>0)return {blocked:true,repairSites:0};
  const c=d.combinatorial??{};
  const flagged=new Set<number>([...(c.odd_degree_vertices??[]),...(c.maekawa_failures??[]),...(c.boundary_failures??[])]);
  return {blocked:false,repairSites:flagged.size+(c.degenerate_edges?.length??0)+(c.unmodeled_crossings?.length??0)};
}

function drawFoldPreview(canvas:HTMLCanvasElement,foldJson:string){
  let fold:any;try{fold=JSON.parse(foldJson);}catch{return;}
  const coords:number[][]=fold.vertices_coords??[];const edges:number[][]=fold.edges_vertices??[];const assignments:string[]=fold.edges_assignment??[];
  if(!coords.length||!edges.length)return;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const p of coords){if(!p)continue;minX=Math.min(minX,p[0]);minY=Math.min(minY,p[1]);maxX=Math.max(maxX,p[0]);maxY=Math.max(maxY,p[1]);}
  const span=Math.max(maxX-minX,maxY-minY)||1;
  const size=520,pad=12,scale=(size-2*pad)/span;
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.lineCap='round';
  for(let i=0;i<edges.length;i++){
    const [a,b]=edges[i];const pa=coords[a],pb=coords[b];if(!pa||!pb)continue;
    const t=assignments[i];
    ctx.strokeStyle=t==='M'?'#c0392b':t==='V'?'#2d6cdf':t==='B'?'#444':'#9aa0a6';
    ctx.lineWidth=t==='B'?2:1.4;
    ctx.beginPath();ctx.moveTo(pad+(pa[0]-minX)*scale,pad+(pa[1]-minY)*scale);ctx.lineTo(pad+(pb[0]-minX)*scale,pad+(pb[1]-minY)*scale);ctx.stroke();
  }
}
