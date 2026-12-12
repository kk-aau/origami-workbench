import {readMiuraHuffmanRecipe} from '../../app/miuraHuffmanCP';
import {initialStep} from '../routePolicy';
import {importDiagramProject} from '../../app/diagramProject';
import {compile} from '../author/draft';
import {decodeDraft,encodeDraft,fileLimit} from '../author/storage';
import type {TutorialDocument} from '../contracts';
import {Repository,sha,type Entry,type Release} from './repository';
export const packageLimit=48*1024*1024, snapshotLimit=24*1024*1024;
export async function originalText(file:File){return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer());}
export function limitedJSON(text:string,limit:number,project?:'diagram'|'edit'){
 if(new TextEncoder().encode(text).length>limit)throw Error('文件超过大小限制');
 const value=JSON.parse(text.replace(/^\uFEFF/,''));let count=0;
 // The native Miura/Huffman generator records a Mathematica function name in its provenance.
 const nativeSources=new Set<object>();
 function remember(doc:typeof value){
   const recipe=doc&&readMiuraHuffmanRecipe(doc),source=doc?.metadata?.originalMiuraHuffman?.source;
   if(recipe&&source?.constructor===(recipe.model==='huffman'?'MakeTHuffmanGrid':'MakeTMiuraMarsOri'))nativeSources.add(source);
 }
 if(project==='edit')remember(value);
 if(project==='diagram'&&Array.isArray(value?.states))for(const state of value.states)remember(state?.doc);
 function check(v:unknown,depth:number){if(++count>1200000||depth>96)throw Error('数据结构过深或过大');
   if(typeof v==='number'&&!Number.isFinite(v))throw Error('非有限数值');
   if(v&&typeof v==='object')for(const [k,x] of Object.entries(v)){if((k==='constructor'&&!nativeSources.has(v))||k==='__proto__'||k==='prototype')throw Error('文件含保留字段');check(x,depth+1);}
 }
 check(value,0);return value;
}
export function validateSnapshot(text:string){
 const raw=limitedJSON(text,snapshotLimit,'diagram');
 function scan(v:unknown){if(typeof v==='string'&&(/^(?:https?:\/\/|file:|[A-Z]:[\\/]|\\\\|javascript:)/i.test(v)))throw Error('工程含外部资源或本机路径，请移除后重试');if(v&&typeof v==='object')Object.values(v).forEach(scan);}
 scan(raw);return importDiagramProject(text);
}
export function manifest(doc:TutorialDocument,projectHash:string){
 const first=initialStep(doc);if(doc.steps.some(s=>s.workspaceId!==first.workspaceId||s.documentRef!==first.documentRef||s.viewportId!==first.viewportId))throw Error('当前只支持单文档同视口教学包');
 return {format:'diagram-project',nativeVersion:1,capabilities:doc.workspaceDependencies.flatMap(d=>d.capabilities),workspace:first.workspaceId,document:first.documentRef,viewport:first.viewportId,projectHash,steps:doc.steps.length,targets:doc.targets.map(t=>({id:t.id,kind:t.kind,branch:t.branchId,state:t.stateId,phase:t.phase,businessStep:t.businessStepId}))};
}
export async function exportPackage(repo:Repository,e:Entry,r:Release){
 if(!r.snapshot)throw Error('此正式版本缺少可移植折序工程，请从原工程创建新版本');
 const document=await repo.definition(r),project=await repo.raw(r.snapshot),draft=await repo.raw(r.draft);
 validateSnapshot(project);const dependencies=manifest(document,r.snapshot);
 const payload={title:e.title,draft,definition:await repo.raw(r.digest),dependencies,project};
 const text=JSON.stringify({format:'zhezhi-tutorial-package',version:1,hash:await sha(JSON.stringify(payload)),payload});
 if(new Blob([text]).size>packageLimit)throw Error('教程包超过 48 MiB');return text;
}
export async function readPackage(text:string){
 const env=limitedJSON(text,packageLimit);if(env?.format!=='zhezhi-tutorial-package'||env.version!==1||!env.payload||env.hash!==await sha(JSON.stringify(env.payload)))throw Error('教程包版本或摘要校验失败');
 const {draft,definition,dependencies,project}=env.payload;if(typeof draft!=='string'||typeof definition!=='string'||typeof project!=='string'||new Blob([draft,definition]).size>fileLimit*2)throw Error('教程包组成无效');
 const d=decodeDraft(draft),doc=compile(d);if(JSON.stringify(doc)!==definition||JSON.stringify(manifest(doc,await sha(project)))!==JSON.stringify(dependencies)||dependencies.workspace!=='diagram')throw Error('教程包定义与工程依赖不一致');
 const parsed=validateSnapshot(project);for(const t of doc.targets){if(t.stateId&&!parsed.states.some(s=>s.id===t.stateId)||t.businessStepId&&!parsed.steps.some(s=>s.id===t.businessStepId))throw Error('快照缺少目标所需的步骤或状态');}
 return {d,doc,project,dependencies};
}
export async function importPackage(repo:Repository,p:Awaited<ReturnType<typeof readPackage>>){
 const id=crypto.randomUUID(),draft=await repo.put(encodeDraft(p.d)),snapshot=await repo.put(p.project),digest=await repo.put(JSON.stringify(p.doc)),created=new Date().toISOString();
 return repo.change(id,0,()=>({id,rev:1,title:p.d.title,tags:[],archived:false,updated:created,draft,workspaces:['diagram'],steps:p.doc.steps.length,releases:[{id:crypto.randomUUID(),number:1,draft,digest,snapshot,steps:p.doc.steps.length,created}]}));
}
