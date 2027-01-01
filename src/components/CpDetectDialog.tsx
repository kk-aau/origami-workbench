import {useEffect,useRef,useState} from 'react';
import AppDialog from './AppDialog';
import {appAsset} from '../app/webRuntime';
import initCpDetect,{cp_detect_auto_rectify_rgba} from '../wasm/cpdetect/oristudio_cp_detect_wasm.js';

const MODEL_URL=appAsset('models/cp-detector/pixel-vertex-synthetic-20260916/model.onnx');
let initPromise:Promise<unknown>|null=null;
const ensureWasm=()=>initPromise??=initCpDetect();

type Rectified={width:number;height:number;data:Uint8ClampedArray};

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

/** 主页「我的折痕」→ 从图像检测 CP：ori-studio cp-detect 的像素模型管线。 */
export default function CpDetectDialog({onClose,onImport}:{onClose:()=>void;onImport:(foldJson:string,name:string)=>void}){
  const [stage,setStage]=useState<'pick'|'busy'|'ready'|'detected'>('pick');
  const [busyText,setBusyText]=useState('');
  const [error,setError]=useState('');
  const [rectified,setRectified]=useState<Rectified|null>(null);
  const [foldJson,setFoldJson]=useState<string|null>(null);
  const [edges,setEdges]=useState(0);
  const [name,setName]=useState('图像检测 CP');
  const [sourceName,setSourceName]=useState('');
  const worker=useRef<Worker|null>(null);
  const preview=useRef<HTMLCanvasElement|null>(null);
  const input=useRef<HTMLInputElement|null>(null);

  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;},[]);
  useEffect(()=>{
    const canvas=preview.current;if(!canvas||!rectified)return;
    canvas.width=rectified.width;canvas.height=rectified.height;
    canvas.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(rectified.data),rectified.width,rectified.height),0,0);
  },[rectified]);

  async function pick(file:File|undefined){
    if(!file)return;
    if(!file.type.startsWith('image/')){setError('请选择 PNG、JPG、WebP 等图像文件。');return;}
    setError('');setFoldJson(null);setStage('busy');setBusyText('正在定位纸张轮廓并矫正图像…');
    try{
      const image=await fileToImageData(file);
      await ensureWasm();
      const out=cp_detect_auto_rectify_rgba(new Uint8Array(image.data.buffer,image.data.byteOffset,image.data.byteLength),image.width,image.height,1024);
      let data:Uint8ClampedArray;
      let width:number,height:number;
      try{data=new Uint8ClampedArray(out.rgba());width=out.width;height=out.height;}finally{out.free();}
      setRectified({width,height,data});
      setSourceName(file.name.replace(/\.[^.]+$/,''));
      setStage('ready');
    }catch(cause){
      setError('无法从这张图像定位纸张边界。请换一张折痕线稿清晰、纸张四边完整的图像。（'+(cause instanceof Error?cause.message:String(cause))+'）');
      setStage('pick');
    }
  }

  function detect(){
    if(!rectified)return;
    setError('');setStage('busy');setBusyText('正在检测折痕…（首次会加载约 1.5 MB 的检测模型）');
    try{
      if(!worker.current){
        worker.current=new Worker(new URL('../workers/cpDetectWeb.worker.ts',import.meta.url),{type:'module'});
      }
      worker.current.onmessage=(event:MessageEvent)=>{
        const data=event.data;
        if(data?.type==='result'&&typeof data.foldJson==='string'){
          setFoldJson(data.foldJson);
          try{setEdges(JSON.parse(data.foldJson).edges_vertices?.length??0);}catch{setEdges(0);}
          setStage('detected');
        }else if(data?.type==='error'){
          setError('图像检测失败：'+String(data.message??'未知错误'));setStage('ready');
        }
      };
      worker.current.onerror=(event)=>{setError('图像检测 worker 出错：'+(event.message||'未知错误'));setStage('ready');};
      worker.current.postMessage({type:'detect',modelUrl:MODEL_URL,width:rectified.width,height:rectified.height,rgba:rectified.data.buffer,threshold:0.35});
    }catch(cause){setError('图像检测无法启动：'+(cause instanceof Error?cause.message:String(cause)));setStage('ready');}
  }

  function reset(){
    setStage('pick');setRectified(null);setFoldJson(null);setError('');setBusyText('');setEdges(0);
    if(input.current)input.current.value='';
  }

  const busy=stage==='busy';
  const footer=stage==='detected'
    ?<><button type="button" onClick={reset} disabled={busy}>重新选择</button><button type="button" className="diagram-library-primary" onClick={()=>onImport(foldJson??'',name.trim()||sourceName||'图像检测 CP')}>导入为折痕工程</button></>
    :stage==='ready'
      ?<><button type="button" onClick={reset} disabled={busy}>重新选择</button><button type="button" className="diagram-library-primary" onClick={detect} disabled={busy}>开始检测</button></>
      :<><button type="button" onClick={onClose} disabled={busy}>取消</button></>;

  return <AppDialog title="从图像检测 CP" onClose={onClose} size="medium" className="modal" busy={busy} closeDisabled={busy} footer={footer}>
    {error&&<div className="callout warning" role="alert">{error}</div>}
    {stage==='pick'&&<>
      <p className="note">把折痕线稿图像交给 ori-studio 的 cp-detector 模型，自动找出棱边与顶点，生成可编辑的折痕图（CP）。</p>
      <div className="diagram-library-empty">
        <p>选择一张折痕图案图像（PNG / JPG / WebP）。纸张四边清晰、线条干净的图像效果最好。</p>
        <input ref={input} type="file" accept="image/*" style={{display:'none'}} onChange={event=>void pick(event.target.files?.[0])}/>
        <button type="button" className="diagram-library-primary" onClick={()=>input.current?.click()}>选择图像…</button>
      </div>
    </>}
    {busy&&<p role="status">{busyText}</p>}
    {rectified&&stage!=='pick'&&<>
      <p className="note">已矫正的图像（{rectified.width} × {rectified.height}）：</p>
      <canvas ref={preview} style={{width:'min(100%, 360px)',height:'auto',display:'block',border:'1px solid var(--line, #aaa)',borderRadius:6}} aria-label="矫正后的折痕图像预览"/>
    </>}
    {stage==='detected'&&foldJson&&<>
      <p className="note" role="status">检测完成：识别到 <strong>{edges}</strong> 条棱边。</p>
      <label className="select-field">工程名称<input type="text" value={name} onChange={event=>setName(event.target.value)}/></label>
      <p className="note">导入后会在折痕文档库中新建一个折痕工程，可继续编辑、平折或导出。</p>
    </>}
  </AppDialog>;
}
