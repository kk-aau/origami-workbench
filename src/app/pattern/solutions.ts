import type {Doc,FlatFoldResult} from '../../core/types';
import {api,apiSerialized} from '../api';
import {WEB_APP} from '../webRuntime';
import {acquireModelSurface} from '../modelOverlapTask';
import {hasCompleteModelSurface} from '../modelRenderMode';
import {tessConstructionKey} from '../tessellation';
import {readPattern} from './document';
import {evaluatePattern} from './evaluate';
import {independent} from './methods';
import type {Mesh,PatternDocument,XY} from './model';
import {patternCopy,patternOutput,type PatternCandidate} from './output';
import {needsBackgroundCalculation,startPatternJob} from './tasks';
import {isSolutionId,readSolution,readSolutionRecord,readSolutionSummary,
  type PatternSolutionInput,type PatternSolutionSummary,type PatternSolutionRecord} from './solutionSchema';
export type {PatternSolutionInput,PatternSolutionSummary,PatternSolutionRecord} from './solutionSchema';

export interface SolutionCandidate {
  source:PatternDocument;
  mesh:Mesh;
  engine:PatternCandidate;
  readonly cpOnly:boolean;
}

/** Only constructions derived from the editor's mesh can be saved as a pair. */
export function solutionChoice(source:PatternDocument,mesh:Mesh|undefined,engine:PatternCandidate,
  blocked?:string):{candidate?:SolutionCandidate;unavailable?:string}{
  if(blocked)return {unavailable:blocked};
  if(independent(source.fold.method))return {unavailable:'当前方法独立生成，未使用这张母网。请选用母网折法。'};
  if(!mesh?.faces.length)return {unavailable:'请先识别闭合的母面，或建立方格、螺旋。'};
  const out=patternOutput(engine);
  if(out.tiling)return {unavailable:'母网排布只有辅助线。请选择一种折法生成山谷线。'};
  if(!out.ready||out.spatial||!out.assigned||(!out.canCopyCP&&!out.canAdopt)){
    return {unavailable:engine.tessError||'请先在实时预览或折痕图中完成本次生成。'};
  }
  return {candidate:{source,mesh,engine,cpOnly:!out.canAdopt||!out.solved}};
}

async function cancellable<T>(job:{promise:Promise<T>;cancel:()=>void},signal:AbortSignal){
  const cancel=()=>job.cancel();
  if(signal.aborted)cancel();
  signal.addEventListener('abort',cancel,{once:true});
  try{
    const value=await job.promise;
    signal.throwIfAborted();
    return value;
  }finally{signal.removeEventListener('abort',cancel);}
}

async function frontEdges(flat:FlatFoldResult,signal:AbortSignal):Promise<[XY,XY][]>{
  const reply=await cancellable(acquireModelSurface(flat,'front'),signal);
  if(reply.status!=='complete')throw Error(reply.message);
  if(!hasCompleteModelSurface(reply))throw Error('折后纸面未确认，无法保存折后轮廓。');
  const edges:[XY,XY][]=[];
  if(reply.exact){
    const {vertexXY:xy,boundaryVertices:v}=reply.exact;
    const point=(i:number):XY=>[xy[2*i],xy[2*i+1]];
    for(let i=0;i<v.length;i+=2){
      const a=point(v[i]),b=point(v[i+1]);
      if(a[0]!==b[0]||a[1]!==b[1])edges.push([a,b]);
    }
  }else{
    for(const {a,b} of reply.boundaries.edges)edges.push([a,b]);
  }
  if(!edges.length)throw Error('折后轮廓为空，未保存方案。');
  return edges;
}

export async function captureSolution(candidate:SolutionCandidate,name:string,signal:AbortSignal):Promise<PatternSolutionInput>{
  signal.throwIfAborted();
  const {engine,cpOnly}=candidate;
  const source=readPattern(candidate.source);
  const valid=solutionChoice(source,candidate.mesh,engine);
  if(!valid.candidate||(!cpOnly&&valid.candidate.cpOnly))throw Error(valid.unavailable||'当前结果已改变，请重新生成。');
  const evaluated=needsBackgroundCalculation(source)
    ?await cancellable(startPatternJob('evaluate',{doc:source}),signal):evaluatePattern(source);
  const mesh=evaluated.mesh;
  if(!mesh||!evaluated.params||tessConstructionKey(evaluated.params)!==engine.tessParamKey||
    JSON.stringify(mesh.vertices)!==JSON.stringify(candidate.mesh.vertices)||
    JSON.stringify(mesh.faces)!==JSON.stringify(candidate.mesh.faces)){
    throw Error('源稿、母网与折痕属于不同的输入，未保存方案。');
  }
  const original=patternCopy(engine,source,cpOnly?'cp':'adopt');
  const cp:Doc={schemaVersion:2,name:name.trim(),paper:{...original.paper},
    segments:original.segments.map(({id,a,b,assignment,angle})=>({id,a,b,assignment,angle}))};
  const flat=patternOutput(engine).flat;
  if(!cpOnly&&!flat)throw Error('未取得当前方案的折后几何。');
  const front=cpOnly?[]:await frontEdges(flat!,signal);
  signal.throwIfAborted();
  return readSolution({format:'zhezhi-pattern-solution',version:1,id:crypto.randomUUID(),
    name:cp.name,source,mesh:{vertices:mesh.vertices,faces:mesh.faces},cp,front});
}

const endpoint='pattern-solutions';
// Keep the schema and the editor out of unrelated worker bundles. The web
// adapter is reachable only from the library, never through the shared API.
async function request<T>(path:string,value?:unknown,signal?:AbortSignal):Promise<T>{
  if(WEB_APP){
    const {browserSolutionRequest}=await import('../browserPatternSolutions');
    return await browserSolutionRequest(path,value===undefined?'GET':'POST',value,signal) as T;
  }
  return api<T>(path,value,signal);
}
export async function listSolutions(signal?:AbortSignal){
  const raw=await request<{items:unknown[];invalid:number}>(endpoint,undefined,signal);
  if(!Array.isArray(raw?.items)||!Number.isSafeInteger(raw.invalid)||raw.invalid<0)throw Error('无法读取方案目录。');
  let invalid=raw.invalid;
  const items:PatternSolutionSummary[]=[],ids=new Set<string>();
  for(const entry of raw.items){
    try{
      const summary=readSolutionSummary(entry);
      if(ids.has(summary.id))throw Error('重复的方案标识。');
      ids.add(summary.id);items.push(summary);
    }catch{invalid++;}
  }
  return {items,invalid};
}
export async function getSolution(id:string,signal?:AbortSignal){
  if(!isSolutionId(id))throw Error('无效的方案标识。');
  return readSolutionRecord(await request<unknown>(endpoint+'/'+id,undefined,signal),id);
}
export async function archiveSolution(summary:PatternSolutionSummary,archived:boolean){
  const {id,revision}=readSolutionSummary(summary);
  const reply=readSolutionSummary(await request<unknown>(endpoint+'/'+id+'/archive',{archived,revision}));
  if(reply.id!==id||reply.archived!==archived)throw Error('方案归档回执不一致，请刷新。');
  return reply;
}
export async function saveSolution(candidate:SolutionCandidate,name:string,signal:AbortSignal,
  onWrite?:()=>void):Promise<PatternSolutionRecord>{
  const input=await captureSolution(candidate,name,signal);
  signal.throwIfAborted();
  onWrite?.();
  // Once the durable write begins, closing the dialog must not silently cancel
  // the acknowledgment. The immutable ID is also the recovery key.
  const payload=JSON.stringify(input);
  const summary=readSolutionSummary(await (WEB_APP?request(endpoint,input):apiSerialized<unknown>(endpoint,payload)));
  if(summary.id!==input.id)throw Error('方案保存回执标识错误，请刷新。');
  const saved=await getSolution(input.id);
  if(saved.summary.revision!==summary.revision||JSON.stringify(saved.item)!==payload)
    throw Error('方案写入后复读不一致，请刷新核对，原工程未改变。');
  return saved;
}
