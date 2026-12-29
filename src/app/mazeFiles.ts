import type {Doc} from '../core/types';
import {mazeCreaseFile,type MazeCPFormat} from './mazeExport';

type ExportFile=ReturnType<typeof mazeCreaseFile>;
export function prepareMazeFile(doc:Doc,format:MazeCPFormat,signal:AbortSignal):Promise<ExportFile>{
  signal.throwIfAborted();
  if(doc.segments.length<2000||typeof Worker==='undefined')return Promise.resolve(mazeCreaseFile(doc,format));
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('../workers/mazeExport.worker.ts',import.meta.url),{type:'module'});
    function stop(){signal.removeEventListener('abort',cancel);worker.terminate();}
    function cancel(){stop();reject(signal.reason);}
    signal.addEventListener('abort',cancel,{once:true});
    worker.onmessage=({data}:{data:{file:ExportFile}|{error:string}})=>{
      stop();
      if('file' in data)resolve(data.file);
      else reject(Error(data.error));
    };
    worker.onerror=worker.onmessageerror=()=>{stop();reject(Error('折痕文件生成失败，请重试。'));};
    try{worker.postMessage({doc,format});}catch(e){stop();reject(e);}
  });
}
