import {rasterizeDiagramThumbnail} from './diagramThumbnailRaster';
import {resolveDiagramPDFRasterDpi} from './diagramPDFLayout';

// Covers an entire A3 sheet at 600 dpi. Limit a single canvas even for
// imported oversize placements or an unusually wide cropped view.
const MAX_SIDE=12_000,MAX_PIXELS=72_000_000;
type Size={width:number;height:number};

export function diagramPDFPanelPixels(view:Size,box:Size,aspect='xMidYMid meet',rasterDpi?:number,target:'折图'|'整页'='折图'):Size {
  if(![view.width,view.height,box.width,box.height].every(n=>Number.isFinite(n)&&n>0))throw Error('PDF 折图的绘图范围或排版尺寸无效。');
  let {width,height}=box;
  if(!/\bnone\b/.test(aspect)){
    const scales=[box.width/view.width,box.height/view.height];
    const fit=/\bslice\b/.test(aspect)?Math.max(...scales):Math.min(...scales);
    width=view.width*fit;height=view.height*fit;
  }
  if(![width,height].every(n=>Number.isFinite(n)&&n>0))throw Error('PDF 折图的图像尺寸无效。');
  const requested=resolveDiagramPDFRasterDpi(rasterDpi),scaleRequested=requested/72;
  const pixels={width:Math.max(1,Math.round(width*scaleRequested)),height:Math.max(1,Math.round(height*scaleRequested))};
  if(Math.max(pixels.width,pixels.height)<=MAX_SIDE&&pixels.width*pixels.height<=MAX_PIXELS)return pixels;

  const scale=Math.min(MAX_SIDE/width,MAX_SIDE/height,Math.sqrt(MAX_PIXELS/width/height));
  const w=Math.max(1,Math.min(MAX_SIDE,Math.round(width*scale)));
  const h=Math.max(1,Math.min(MAX_SIDE,Math.floor(MAX_PIXELS/w),Math.round(height*scale)));
  if(rasterDpi!==undefined){
    const supported=Math.floor(Math.min(w/width,h/height)*72);
    const advice=supported>=1?`请使用 ${supported} DPI 或更低，或缩小排版尺寸。`:'请缩小排版尺寸。';
    throw Error(`按 ${requested} DPI 导出时，当前${target}超过画布容量。${advice}`);
  }
  return {width:w,height:h};
}

function pngDataURL(png:Blob,signal?:AbortSignal):Promise<string> {
  signal?.throwIfAborted();
  if(!png.size||png.type!=='image/png')throw Error('PDF 折图 PNG 编码失败。');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader(),abort=()=>reader.abort();
    reader.onloadend=()=>{
      signal?.removeEventListener('abort',abort);
      if(signal?.aborted)reject(signal.reason);
      else if(reader.error||typeof reader.result!=='string'||!reader.result.startsWith('data:image/png;base64,'))reject(Error('无法读取 PDF 折图的 PNG 图像。'));
      else resolve(reader.result);
    };
    signal?.addEventListener('abort',abort,{once:true});
    try{reader.readAsDataURL(png);}catch(error){signal?.removeEventListener('abort',abort);reject(error);}
  });
}

/** The caller has already resolved page-relative pens, dashes and inherited
 * fonts. Sample the complete SVG in drawing coordinates, then place the PNG
 * back into the same viewBox, retaining the original meet/slice alignment. */
export async function rasterizeDiagramPDFPanel(svg:string,box:Size,signal?:AbortSignal,rasterDpi?:number):Promise<string> {
  signal?.throwIfAborted();
  const doc=new DOMParser().parseFromString(svg,'image/svg+xml'),root=doc.documentElement;
  const ns='http://www.w3.org/2000/svg';
  if(root.namespaceURI!==ns||root.localName!=='svg'||doc.getElementsByTagName('parsererror').length)throw Error('无法读取 PDF 折图的 SVG。');
  const bounds=root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if(!bounds||bounds.length!==4||!bounds.every(Number.isFinite))throw Error('PDF 折图缺少有效的绘图范围。');
  const [x,y,width,height]=bounds,pixels=diagramPDFPanelPixels({width,height},box,root.getAttribute('preserveAspectRatio')??undefined,rasterDpi);
  const output=doc.createElementNS(ns,'svg'),image=doc.createElementNS(ns,'image');
  for(const key of ['id','x','y','width','height','viewBox','preserveAspectRatio','transform','overflow']){
    const attr=root.getAttribute(key);if(attr!==null)output.setAttribute(key,attr);
  }
  for(const key of ['x','y','transform'])root.removeAttribute(key);
  // The raster stores the full viewBox. Only the output viewport should
  // letterbox or crop it, including when integer pixels round the aspect.
  root.setAttribute('preserveAspectRatio','none');
  if(document.fonts)await document.fonts.ready;
  signal?.throwIfAborted();
  const serializer=new XMLSerializer();
  const blob=await rasterizeDiagramThumbnail(serializer.serializeToString(root),{...pixels,signal});
  image.setAttribute('x',String(x));image.setAttribute('y',String(y));
  image.setAttribute('width',String(width));image.setAttribute('height',String(height));
  image.setAttribute('preserveAspectRatio','none');
  image.setAttribute('href',await pngDataURL(blob,signal));
  output.append(image);
  return serializer.serializeToString(output);
}
