import {inspect22} from '../app/explori/flat';
import type {FlatReply22,FlatRequest22} from '../app/explori/material';
import {installFlatComputationProgress} from '../core/flatComputationProgress';

const send = (reply:FlatReply22)=>self.postMessage(reply);
const progress = (text:string)=>send({kind:'progress',text});
self.onmessage = ({data:{candidate,paperWidth,mode}}:MessageEvent<FlatRequest22>)=>{
  installFlatComputationProgress(({label})=>progress(label));
  try {
    send({kind:'result',result:inspect22(candidate,paperWidth,mode,progress)});
  } catch (error) {
    send({kind:'error',text:error instanceof Error ? error.message : String(error)});
  } finally {
    installFlatComputationProgress();
  }
};
