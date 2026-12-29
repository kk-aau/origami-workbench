import {mazeCreaseFile,type MazeCPFormat} from '../app/mazeExport';
import type {Doc} from '../core/types';

self.onmessage=({data}:{data:{doc:Doc;format:MazeCPFormat}})=>{
  try{self.postMessage({file:mazeCreaseFile(data.doc,data.format)});}
  catch(error){self.postMessage({error:error instanceof Error?error.message:'折痕文件生成失败。'});}
};
