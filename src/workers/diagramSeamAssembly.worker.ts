import {finishSeamAssembly,initializeSeamAngles,prepareSeamAssembly,seamPose,solveSeamJoins} from '../app/diagramSeamAssembly';
import {buildSeamLayers} from '../app/diagramSeamLayers';
import type {SeamWorkerRequest} from '../app/diagramSeamAssemblyTask';

let previewScene:Extract<SeamWorkerRequest,{kind:'preview'}>['scene'];
self.onmessage=({data}:MessageEvent<SeamWorkerRequest>)=>{
  try{
    let value;
    switch(data.kind){
      case 'prepare': value=prepareSeamAssembly(data.doc,data.before,data.previous,data.fixed);break;
      case 'initialize': value=initializeSeamAngles(data.model,data.cuts);break;
      case 'preview': {
        if(data.scene)previewScene=data.scene;
        if(!previewScene)throw Error('三维预览的材料面尚未准备好。');
        const pose=seamPose(previewScene.model,previewScene.cuts,data.angles,data.kinds);
        const layers=buildSeamLayers(pose.faces);
        value={pose,layers};
        break;
      }
      case 'join': value=solveSeamJoins(data.model,data.cuts,data.angles,data.axes,data.joins,data.links,data.kinds);break;
      case 'finish': value=finishSeamAssembly(data.model,data.cuts,data.angles,data.joins,data.kinds);break;
    }
    self.postMessage({ok:true,value});
  }catch(error){
    self.postMessage({ok:false,message:error instanceof Error?error.message:String(error)});
  }
};
