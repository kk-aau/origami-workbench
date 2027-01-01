import type {VerifyReply,VerifyRequest} from '../app/corigami/verify';
import {verifyBase} from '../app/corigami/verifyBase';
import {installFlatComputationProgress} from '../core/flatComputationProgress';

self.onmessage=({data:{id,input}}:MessageEvent<VerifyRequest>)=>{
  const send=(reply:VerifyReply)=>self.postMessage(reply);
  let variant='';
  installFlatComputationProgress(({label,detail})=>send({id,type:'progress',stage:[variant,label,detail].filter(Boolean).join(' · ')}));
  try{
    const result=verifyBase(input.mesh,input.paperWidth,name=>{variant=name;});
    send({id,type:'result',result});
  }catch(error){
    send({id,type:'error',message:error instanceof Error?error.message:String(error)});
  }finally{installFlatComputationProgress();}
};
