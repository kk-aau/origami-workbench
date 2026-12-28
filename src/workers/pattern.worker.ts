import type {PatternReply,PatternRequest} from '../app/pattern/tasks';
import {applySolution,solveSketch,solveVariableCandidates} from '../app/pattern/constraints';
import {evaluatePattern} from '../app/pattern/evaluate';
import {recognizeFaces} from '../app/pattern/topology';
import {transformSketch} from '../app/pattern/operations';

function compute({kind,input}:PatternRequest){
  switch(kind){
    case 'evaluate':return evaluatePattern(input.doc);
    case 'solve':return applySolution(input.doc,solveSketch(input.doc,input.pinned));
    case 'inverse':return solveVariableCandidates(input.doc,input.name);
    case 'faces':return recognizeFaces(input.doc,input.coords);
    case 'transform':return transformSketch(input,input.spec);
  }
}
self.onmessage=({data}:MessageEvent<PatternRequest>)=>{
  try{self.postMessage({ok:true,value:compute(data)} satisfies PatternReply);}
  catch(e){self.postMessage({ok:false,error:e instanceof Error?e.message:String(e)} satisfies PatternReply);}
};
