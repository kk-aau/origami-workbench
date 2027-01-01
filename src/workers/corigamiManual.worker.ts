import {rebuildManual} from '../app/corigami/manualGeometry';
import type {ManualReply,ManualRequest} from '../app/corigami/manual';

self.onmessage=({data}:MessageEvent<ManualRequest>)=>{
  if(data?.type!=='run'||!Number.isSafeInteger(data.id))return;
  const {id}=data;
  try{
    const result=rebuildManual(data.input.source,data.input.lines);
    self.postMessage({id,type:'result',result} satisfies ManualReply);
  }catch(error){
    const message=error instanceof Error?error.message:'手改折叠计算失败。';
    self.postMessage({id,type:'error',message} satisfies ManualReply);
  }
};
