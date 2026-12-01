import {computeSimulationEndpointLayers} from '../engine/simEndpointLayers';
import type {FoldGraph} from '../core/types';

self.onmessage=(event:MessageEvent<{fold:FoldGraph;startingFace?:number}>)=>{
  try{self.postMessage({order:computeSimulationEndpointLayers(event.data.fold,event.data.startingFace)});}
  catch(error){self.postMessage({order:null,error:error instanceof Error?error.message:'无法确认平折显示层序。'});}
};
