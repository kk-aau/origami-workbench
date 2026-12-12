import {storageSessionToken} from './api';
import {documentScopeHeaders} from './documentRequestScope';
import {WEB_APP} from './webRuntime';

export interface PhotoIllustrationSettings {
  mode:'structure'|'classic';
  resolution:number;
  colors:number;
  brightness:number;
  paperEdges:boolean;
}
export const DEFAULT_PHOTO_ILLUSTRATION_SETTINGS:PhotoIllustrationSettings={
  mode:'structure',resolution:800,colors:8,brightness:1,paperEdges:true
};
export interface PhotoIllustrationResult {
  svg:string;
  width:number;
  height:number;
  addedStrokes:number;
}

export async function generatePhotoIllustration(file:File,settings:PhotoIllustrationSettings,signal:AbortSignal):Promise<PhotoIllustrationResult>{
  signal.throwIfAborted();
  if(WEB_APP)throw new Error('请在折纸工坊桌面版使用本机照片转换引擎。');
  const url='/api/photo-illustration/'+crypto.randomUUID();
  const headers={...documentScopeHeaders(),'X-Zhezhi-Token':storageSessionToken()};
  const cancel=()=>{void fetch(url,{method:'DELETE',headers}).catch(()=>{});};
  signal.addEventListener('abort',cancel,{once:true});
  try{
    const response=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream',
      'X-Zhezhi-Photo-Options':encodeURIComponent(JSON.stringify({...settings,name:file.name}))},body:file,signal});
    const result=await response.json();
    if(!response.ok)throw new Error(result?.error||'本机照片转换引擎未能完成任务。');
    if(typeof result.svg!=='string'||!result.svg.length||!Number.isFinite(result.width)||result.width<=0||
      !Number.isFinite(result.height)||result.height<=0)throw new Error('照片转换引擎返回的插图无效。');
    signal.throwIfAborted();
    return result;
  }finally{signal.removeEventListener('abort',cancel);}
}
