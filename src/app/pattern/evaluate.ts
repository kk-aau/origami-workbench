import {compilePattern} from './compile';
import {arrayMesh} from './array';
import {solveSketch} from './constraints';
import {evaluateScalar,evaluateVariables} from './expressions';
import {spiralMesh} from './spiral';
import type {Mesh,PatternDocument,Resolve,Values,XY} from './model';
import type {TessParams} from '../tessellationParameters';

export interface Evaluation {
  coords:Record<string,XY>;
  values:Values;
  mesh?:Mesh;
  params:TessParams|null;
  spiralInfo?:Omit<ReturnType<typeof spiralMesh>,'mesh'>;
  dof?:number;
  residual?:number;
  error?:string;
  stage:'empty'|'parameters'|'geometry'|'array'|'compile'|'ready';
}

const message=(e:unknown)=>e instanceof Error?e.message:String(e);
const empty:Mesh={vertices:[],faces:[],sourceIds:[],faceIds:[]};

/** Show only the user's own draft while waiting for an expensive solve. */
export function unsolvedDraft(doc:PatternDocument):Evaluation{
  const result:Evaluation={coords:Object.create(null),values:Object.create(null),params:null,stage:'geometry'};
  try{result.values=evaluateVariables(doc.variables);}catch{/* The exact error comes back from the solver. */}
  for(const p of doc.points){
    try{result.coords[p.id]=[evaluateScalar(p.x,result.values),evaluateScalar(p.y,result.values)];}
    catch{/* A formula that cannot be evaluated must not invent a point. */}
  }
  return result;
}

/** A diagnostic always describes the current draft. Keep enough of that draft
 * visible to repair it, but never emit a request from a partially solved mesh. */
export function evaluatePattern(doc:PatternDocument):Evaluation{
  const result:Evaluation={coords:Object.create(null),values:Object.create(null),params:null,stage:'parameters'};
  const resolve:Resolve=v=>evaluateScalar(v,result.values);
  const independent=doc.fold.method==='woven'||doc.fold.method==='pleat';
  try{
    result.values=evaluateVariables(doc.variables);
    if(doc.source==='sketch'){
      result.stage='geometry';
      const solution=solveSketch(doc);
      result.coords=solution.coords;
      result.dof=solution.dof;
      result.residual=solution.residual;
      result.stage='array';
      if(doc.faces.length)result.mesh=arrayMesh(doc,solution.coords,resolve);
    }else{
      result.stage='array';
      const {mesh,...info}=spiralMesh(doc.spiral,resolve);
      result.mesh=mesh;result.spiralInfo=info;result.residual=info.residual;
    }
  }catch(e){
    if(doc.source==='sketch'&&result.stage!=='array'){
      result.coords=unsolvedDraft(doc).coords;
    }
    if(!independent||result.stage==='parameters'){result.error=message(e);return result;}
  }
  if(!independent&&!result.mesh?.faces.length){result.stage='empty';return result;}
  result.stage='compile';
  try{
    result.params=compilePattern(doc,result.mesh??empty,resolve);
    result.stage='ready';
  }catch(e){result.error=message(e);}
  return result;
}

