import {initialStep} from '../routePolicy';
import {Repository,parseIndex,sha,Conflict,type Entry} from './repository';
import {limitedJSON,packageLimit,validateSnapshot} from './portable';
import {compile} from '../author/draft';
import {decodeDraft} from '../author/storage';
const refs=(e:Entry)=>[e.draft,e.previous,e.raw,e.legacyEvidence,...e.releases.flatMap(r=>[r.draft,r.digest,r.snapshot,r.baked])].filter((s):s is string=>!!s);
export async function definitionBackup(repo:Repository){
 const entries=await repo.list(),blobs:Record<string,string>={};let bytes=0;
 for(const e of entries){
   if(e.legacyEvidence){const record=JSON.parse(await repo.raw(e.legacyEvidence));const text=JSON.stringify({source:e.raw,origin:e.origin,mapping:record.mapping});e.legacyEvidence=await sha(text);blobs[e.legacyEvidence]=text;}
   for(const id of refs(e)){if(Object.hasOwn(blobs,id))continue;const text=await repo.raw(id);bytes+=new Blob([text]).size;if(bytes>packageLimit)throw Error('备份超过 48 MiB，请逐版本导出');blobs[id]=text;}
 }
 const payload={entries,blobs},text=JSON.stringify({format:'zhezhi-tutorial-backup',version:1,digest:await sha(JSON.stringify(payload)),payload});if(new Blob([text]).size>packageLimit)throw Error('备份超过 48 MiB，请逐版本导出');return text;
}
export async function restoreDefinitions(repo:Repository,text:string){
 const env=limitedJSON(text,packageLimit);if(env.format!=='zhezhi-tutorial-backup'||env.version!==1||!env.payload||await sha(JSON.stringify(env.payload))!==env.digest)throw Error('个人定义备份摘要或版本错误');
 const {entries,blobs}=env.payload;parseIndex(JSON.stringify({version:1,revision:0,entries}));const required=new Set<string>((entries as Entry[]).flatMap(refs));
 if(!blobs||Object.keys(blobs).length!==required.size)throw Error('备份资源清单不一致');
 for(const id of required)if(typeof blobs[id]!=='string'||await sha(blobs[id])!==id)throw Error('缺少资源或内容不符');
 for(const e of entries as Entry[]){decodeDraft(blobs[e.draft]);if(e.previous)decodeDraft(blobs[e.previous]);
   if(e.compatibility&&e.releases.length)throw Error('兼容原文不能包含可运行版本');
   for(const r of e.releases){const doc=compile(decodeDraft(blobs[r.draft]));if(JSON.stringify(doc)!==blobs[r.digest])throw Error('正式版本与作者定义不符');if(r.snapshot){if(initialStep(doc).workspaceId==='diagram')validateSnapshot(blobs[r.snapshot]);else limitedJSON(blobs[r.snapshot],packageLimit,'edit');}}
 }
 for(const id of required)await repo.put(blobs[id]);
 const restored=(entries as Entry[]).map(e=>({...e,id:crypto.randomUUID(),rev:1,updated:new Date().toISOString()}));
 for(let n=0;n<12;n++){const head=await repo.head('index'),index=parseIndex(head);index.entries.push(...restored);index.revision++;const value=JSON.stringify(index);parseIndex(value);
   if(head)await repo.backupIndex(head);if(await repo.cas('index',head,value))return restored.length;
 }throw new Conflict();
}
