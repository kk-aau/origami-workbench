import {useEffect,useRef,useState,type RefObject} from 'react';
import AppDialog from './AppDialog';
import type {DiagramWorkspaceHandle} from './DiagramWorkspace';
import type {PreparedDiagramImage} from '../app/diagramImageImport';
import {DEFAULT_PHOTO_ILLUSTRATION_SETTINGS,generatePhotoIllustration,type PhotoIllustrationResult,type PhotoIllustrationSettings} from '../app/photoIllustrationTask';
import {preparePhotoIllustrationImage} from '../app/diagramPhotoIllustration';
import {parsePhotoIllustration,photoIllustrationSVG} from '../app/photoIllustrationArtwork';
import {photoDestinations,photoSteps,placePhoto,type PhotoDestination,type PhotoStepList} from '../app/photoIllustrationPlacement';
import {convertSVGToPDFPage,safeName,saveDownload} from '../app/api';
import './PhotoIllustrationWorkspace.css';

type Props={
  open:boolean;onClose:()=>void;diagram:RefObject<DiagramWorkspaceHandle|null>;
  onOpenDiagram:(image:PreparedDiagramImage)=>Promise<void>;onPlaced:(id:string)=>void;
};
type PreviewMode='原图'|'折图'|'对照';
type Output={source:File;settings:PhotoIllustrationSettings;result:PhotoIllustrationResult};
const errorText=(error:unknown)=>error instanceof Error?error.message:String(error);
const imageAccept='image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
function singlePagePDFSource(source:string){
  const art=parsePhotoIllustration(source),{width,height}=art.box;
  // The native page converter takes SVG user units as PDF points.
  const [pageW,pageH]=width>height?[841.89,595.28]:[595.28,841.89];
  const scale=Math.min((pageW-48)/width,(pageH-48)/height);
  const w=width*scale,h=height*scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pageW}" height="${pageH}" viewBox="0 0 ${pageW} ${pageH}">${photoIllustrationSVG(art,(pageW-w)/2,(pageH-h)/2,w,h)}</svg>`;
}
function usePreviewURL(blob:Blob|undefined){
  const [url,setURL]=useState('');
  useEffect(()=>{
    if(!blob){setURL('');return;}
    const next=URL.createObjectURL(blob);setURL(next);return ()=>URL.revokeObjectURL(next);
  },[blob]);
  return url;
}
function PhotoGlyph(){
  return <svg aria-hidden="true" viewBox="0 0 44 44" width="58" height="58" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><rect x="4" y="6" width="36" height="32" rx="3"/><circle cx="15" cy="16" r="3"/><path d="m5 32 10-10 7 6 8-13 10 13M22 28l7 9 1-22"/></svg>;
}
export default function PhotoIllustrationWorkspace({open,onClose,diagram,onOpenDiagram,onPlaced}:Props){
  const [source,setSource]=useState<File>(),[settings,setSettings]=useState({...DEFAULT_PHOTO_ILLUSTRATION_SETTINGS});
  const [output,setOutput]=useState<Output>(),[resultBlob,setResultBlob]=useState<Blob>();
  const [mode,setMode]=useState<PreviewMode>('原图'),[busy,setBusy]=useState(''),[error,setError]=useState(''),[note,setNote]=useState('');
  const [picker,setPicker]=useState(false),[choices,setChoices]=useState<PhotoDestination[]>([]),[target,setTarget]=useState('');
  const [stepList,setStepList]=useState<PhotoStepList>(),[step,setStep]=useState(''),[loadingTargets,setLoadingTargets]=useState(false),[targetError,setTargetError]=useState('');
  const input=useRef<HTMLInputElement>(null),job=useRef<AbortController|null>(null);
  const originalURL=usePreviewURL(source),resultURL=usePreviewURL(resultBlob);
  const fresh=!!output&&output.source===source&&Object.keys(settings).every(k=>settings[k as keyof PhotoIllustrationSettings]===output.settings[k as keyof PhotoIllustrationSettings]);
  const name=source?safeName(source.name.replace(/\.[^.]+$/,'')):'折图';
  useEffect(()=>()=>{job.current?.abort();},[]);
  useEffect(()=>{
    if(!picker)return;
    let live=true;
    setLoadingTargets(true);setTargetError('');setChoices([]);setTarget('');
    photoDestinations(diagram).then(items=>{if(live){setChoices(items);setTarget(items[0]?.id??'open');}}).catch(e=>{if(live)setTargetError(errorText(e));})
      .finally(()=>{if(live)setLoadingTargets(false);});
    return ()=>{live=false;};
  },[picker,diagram]);
  useEffect(()=>{
    setStepList(undefined);setStep('');
    if(!picker||!target||target==='open')return;
    let live=true;setTargetError('');
    photoSteps(target,diagram).then(list=>{if(live){setStepList(list);setStep(list.activeId);}}).catch(e=>{if(live)setTargetError(errorText(e));});
    return ()=>{live=false;};
  },[target,picker,diagram]);
  const stop=()=>{job.current?.abort();job.current=null;setBusy('');};
  const close=()=>{stop();setPicker(false);onClose();};
  function choose(file:File|undefined){
    if(!file)return;
    if(!/\.(?:jpe?g|png|webp)$/i.test(file.name)&&!['image/jpeg','image/png','image/webp'].includes(file.type)){
      setError('请选择 JPG、PNG 或 WebP 照片。');return;
    }
    stop();setSource(file);setOutput(undefined);setResultBlob(undefined);setMode('原图');setError('');setNote('');
  }
  function adjust<K extends keyof PhotoIllustrationSettings>(key:K,value:PhotoIllustrationSettings[K]){
    setSettings(previous=>({...previous,[key]:value}));setNote('');setError('');
  }
  async function run(label:string,action:(signal:AbortSignal)=>Promise<void>,inPicker=false){
    if(job.current)return;
    const controller=new AbortController();job.current=controller;setBusy(label);setError('');setTargetError('');setNote('');
    try{await action(controller.signal);}
    catch(e){if(!controller.signal.aborted)(inPicker?setTargetError:setError)(errorText(e));}
    finally{if(job.current===controller){job.current=null;setBusy('');}}
  }
  function generate(){
    if(!source)return;
    void run('正在生成折图',async signal=>{
      const result=await generatePhotoIllustration(source,settings,signal);signal.throwIfAborted();
      setOutput({source,settings,result});setResultBlob(new Blob([result.svg],{type:'image/svg+xml;charset=utf-8'}));setMode('对照');
    });
  }
  function save(format:'svg'|'pdf'){
    if(!fresh||!output||!resultBlob)return;
    void run('正在导出 '+format.toUpperCase(),async signal=>{
      const blob=format==='svg'?resultBlob:new Blob([new Uint8Array(await convertSVGToPDFPage(singlePagePDFSource(output.result.svg),signal))],{type:'application/pdf'});
      signal.throwIfAborted();const saved=await saveDownload(blob,name+'-折图.'+format,{signal});
      if(!signal.aborted&&saved.status!=='cancelled')setNote(format.toUpperCase()+' 已导出。');
    });
  }
  function insert(){
    if(!output||!fresh||!target||target!=='open'&&(!stepList||!step))return;
    void run('正在插入步骤',async signal=>{
      const image=await preparePhotoIllustrationImage(output.result.svg,name,signal);signal.throwIfAborted();
      if(target==='open')await onOpenDiagram(image);
      else if(stepList)await placePhoto(target,diagram,{image,projectKey:stepList.projectKey,stepId:step});
      setPicker(false);onClose();if(target!=='open')onPlaced(target);
    },true);
  }
  if(!open)return null;
  const showOriginal=mode!=='折图'||!output,showResult=mode!=='原图'&&!!output;
  return <AppDialog title="照片转折图" size="workspace" className="photo-workspace" bodyClassName="photo-body" onClose={close} closeDisabled={busy==='正在插入步骤'}>
    <div className="photo-main">
      <section className="photo-stage">
        <header><h3>图像预览</h3><div className="photo-modes" aria-label="预览方式">{(['原图','对照','折图'] as const).map(v=><button type="button" key={v} aria-pressed={mode===v} disabled={!source||v!=='原图'&&!output} onClick={()=>setMode(v)}>{v}</button>)}</div></header>
        <div className={'photo-preview'+(showOriginal&&showResult?' split':'')} onDragOver={e=>{e.preventDefault();}} onDrop={e=>{e.preventDefault();if(!busy)choose(e.dataTransfer.files[0]);}}>
          {!source?<div className="photo-empty"><PhotoGlyph/><h3>选择一张折纸照片</h3><p>拖入 JPG、PNG 或 WebP 文件</p><button className="primary" onClick={()=>input.current?.click()}>选择照片</button></div>:<>
            {showOriginal&&<figure><figcaption>原图</figcaption>{originalURL&&<img src={originalURL} alt="原始折纸照片"/>}</figure>}
            {showResult&&<figure><figcaption>折图</figcaption>{resultURL&&<img src={resultURL} alt="生成的矢量折图"/>}</figure>}
          </>}
        </div>
        <div className="photo-source"><span title={source?.name}>{source?.name??'尚未选择照片'}</span>{source&&<button disabled={!!busy} onClick={()=>input.current?.click()}>更换照片</button>}</div>
        <input ref={input} type="file" hidden accept={imageAccept} aria-label="折纸照片文件" onChange={e=>{choose(e.target.files?.[0]);e.target.value='';}}/>
      </section>
      <aside className="photo-panel">
        <div className="photo-panel-head"><h3>转换参数</h3><button disabled={!!busy} onClick={()=>{setSettings({...DEFAULT_PHOTO_ILLUSTRATION_SETTINGS});setNote('');setError('');}}>恢复默认</button></div>
        <fieldset disabled={!!busy}>
          <label>转换模式<select aria-label="转换模式" value={settings.mode} onChange={e=>adjust('mode',e.target.value==='classic'?'classic':'structure')}>
            <option value="structure">结构优先</option><option value="classic">经典</option>
          </select><small>{settings.mode==='structure'?'辨认纸片交叠的边缘和浅色折面。':'沿用原有的纸面轮廓和色块。'}</small></label>
          <label>分析分辨率<select aria-label="分析分辨率" value={settings.resolution} onChange={e=>adjust('resolution',Number(e.target.value))}>{[320,600,800,1200,1600].map(v=><option value={v} key={v}>{v} px{v===800?'（默认）':''}</option>)}</select><small>按照片长边取样，影响轮廓细节和处理时间。</small></label>
          <label><span>色块数量 <output>{settings.colors}</output></span><input aria-label="色块数量" type="range" min="2" max="24" step="1" value={settings.colors} onChange={e=>adjust('colors',Number(e.target.value))}/></label>
          <label><span>提亮强度 <output>{Math.round(settings.brightness*100)}%</output></span><input aria-label="提亮强度" type="range" min="0" max="2" step=".05" value={settings.brightness} onChange={e=>adjust('brightness',Number(e.target.value))}/></label>
          <label className="photo-check"><input type="checkbox" checked={settings.paperEdges} onChange={e=>adjust('paperEdges',e.target.checked)}/>增强纸边</label>
        </fieldset>
        <button className="primary photo-generate" disabled={!source||!!busy} onClick={generate}>{output?'重新生成折图':'生成折图'}</button>
        {busy==='正在生成折图'&&<button onClick={()=>{stop();setNote('生成已取消。');}}>取消生成</button>}
        <div className="photo-outputs"><h3>使用折图</h3><button disabled={!fresh||!!busy} onClick={()=>setPicker(true)}>插入折序步骤…</button><div><button disabled={!fresh||!!busy} onClick={()=>save('svg')}>导出 SVG</button><button disabled={!fresh||!!busy} title="A4 单页，根据折图自动选择横向或纵向" onClick={()=>save('pdf')}>导出 PDF</button></div></div>
        {error&&<p role="alert" className="photo-error">{error}</p>}
        <p role="status" className="photo-note">{busy||note||(output&&!fresh?'参数已更改，重新生成后即可插入或导出。':'')}</p>
      </aside>
    </div>
    {picker&&<AppDialog title="插入折序步骤" size="small" className="photo-placement" onClose={()=>setPicker(false)} closeDisabled={!!busy} footer={<><button disabled={!!busy} onClick={()=>setPicker(false)}>取消</button><button className="primary" disabled={!!busy||!target||loadingTargets||target!=='open'&&(!step||!stepList)} onClick={insert}>{busy||'插入'}</button></>}>
      {loadingTargets?<p role="status">正在读取折序工程…</p>:<>
        {choices.length>0&&<label>折序工程<select aria-label="折序工程" value={target} onChange={e=>setTarget(e.target.value)}>{choices.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>}
        {stepList&&<label>目标步骤<select aria-label="目标步骤" value={step} onChange={e=>setStep(e.target.value)}>{stepList.steps.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
        {target==='open'&&<p>打开折序绘图，将折图插入当前步骤。</p>}
      </>}
      {targetError&&<p role="alert" className="photo-error">{targetError}</p>}
    </AppDialog>}
  </AppDialog>;
}
