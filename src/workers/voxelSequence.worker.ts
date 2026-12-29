import {voxelSequence} from '../app/voxelSequence';
import type {ReliefInput} from '../app/reliefFold';

self.onmessage=({data}:{data:{input:ReliefInput;completed:number}})=>{
  try{self.postMessage({paper:voxelSequence(data.input,data.completed)});}
  catch(error){self.postMessage({error:error instanceof Error?error.message:'无法核验本批姿态。'});}
};
