import {compile,sameView,type Draft,type DraftStep} from './draft';
import {hashPattern,Repository,sha,type Entry,type Release} from '../library/repository';
import {sourcePlan,type PracticeSource} from '../library/practice';
export type Verified=Record<string,{signature:string;source:PracticeSource;builtinSource?:true}>;

// A copy starts with the verified blank project. Editing a caption or a
// colour must not require reproducing all later states in the author's file.
function builtinSignature(d:Draft,s:DraftStep,source:PracticeSource){
  const bindings=s.modules.map(m=>[m.id,m.type,m.enabled,m.targetIds]);
  const targets=d.targets.filter(t=>sameView(t,s));
  return sha(JSON.stringify([source.hash,s.workspaceId,s.documentRef,s.viewportId,s.practice,s.work,bindings,targets]));
}
export async function builtinSources(d:Draft,release:Release):Promise<Verified>{
  const plan=sourcePlan(compile(d),release),verified:Verified={};
  for(const s of d.steps.filter(s=>s.enabled)){
    const source=plan.find(v=>v.document===s.documentRef)!;
    verified[s.id]={source,signature:await builtinSignature(d,s,source),builtinSource:true};
  }
  return verified;
}
export function signature(d:Draft,s:DraftStep){
  const scoped=d.targets.filter(t=>sameView(t,s));
  if(!s.work&&!s.viewportId.endsWith('-window'))return sha(JSON.stringify([s,scoped]));
  const used=new Set(s.modules.flatMap(m=>m.targetIds)),index=new Map(scoped.map(t=>[t.id,t]));
  for(const id of used)for(const member of index.get(id)?.members??[])used.add(member);
  // Renaming the lesson, editing guide text or changing a highlight must not
  // discard verified work. References and the actual document remain bound.
  const identity=s.work?[s.workspaceId,s.documentRef,s.viewportId,s.work,s.modules.filter(m=>m.enabled&&m.targetIds.length).map(m=>[m.type,m.targetIds])]:s;
  return sha(JSON.stringify([identity,scoped.filter(t=>used.has(t.id))]));
}
export async function checkedSources(d:Draft,verified:Verified){
  const rows=new Map<string,PracticeSource>();
  for(const s of d.steps.filter(s=>s.enabled)){
    const record=verified[s.id];
    const digest=record?.builtinSource===true?await builtinSignature(d,s,record.source):await signature(d,s);
    const hit=verified[s.id]??(s.work?Object.values(verified).find(v=>v.signature===digest&&v.source.document===s.documentRef):undefined);
    if(!hit||hit.source.workspace!==s.workspaceId||hit.source.document!==s.documentRef||!hashPattern.test(hit.source.hash)||hit.signature!==digest)
      throw Error(s.name+' · 请在实际工作台验证本步视口');
    const source=hit.source;
    const old=rows.get(s.documentRef);if(old&&old.hash!==source.hash)throw Error('同一个工程的快照已经改变，请重新验证');
    if(old){if(!old.viewports.includes(s.viewportId))old.viewports.push(s.viewportId);}else rows.set(s.documentRef,{...source,viewports:[s.viewportId]});
  }
  for(const [i,s] of d.steps.entries())if(s.enabled&&s.modules.some(m=>m.enabled&&m.type==='core.cpTransfer'&&m.config.direction==='open')){
    const next=(d.flow?d.steps:d.steps.slice(i+1)).find(st=>st.enabled&&st.workspaceId==='edit');if(!next)throw Error('CP 转移缺少折痕编辑步骤');rows.get(next.documentRef)!.from=s.documentRef;
  }
  return sourcePlan(compile(d),{sources:[...rows.values()]});
}
export function sameSources(left:PracticeSource[],right:PracticeSource[]){
 const normalized=(rows:PracticeSource[])=>rows.map(s=>[s.workspace,s.document,s.hash,s.from??'',[...s.viewports].sort()]).sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
 return JSON.stringify(normalized(left))===JSON.stringify(normalized(right));
}
/** Recover the practice of an imported legacy draft for an isolated author run. */
export async function archivedPracticeSources(repo:Repository,d:Draft):Promise<PracticeSource[]|undefined>{
 const doc=compile(d),digest=await sha(JSON.stringify(doc));
 const {builtins,builtinEntry}=await import('../library/builtins');
 const builtin=builtins.find(b=>b.digest===digest);
 if(builtin)return sourcePlan(doc,(await builtinEntry(repo,builtin)).r);
 const {decodeDraft}=await import('./storage');
 let match:PracticeSource[]|undefined;
 for(const item of await repo.list()){
   for(const r of item.releases){
     if(r.digest!==digest||decodeDraft(await repo.raw(r.draft)).id!==d.id)continue;
     const next=sourcePlan(doc,r);
     if(match&&!sameSources(match,next))throw Error('旧教程对应多个练习工程，请在实际工作台验证本步视口');
     match=next;
   }
 }
 return match;
}
export async function releaseSources(repo:Repository,d:Draft,e?:Entry,expected?:PracticeSource[]):Promise<{r:Release;e:Entry}|undefined>{
 const doc=compile(d),digest=await sha(JSON.stringify(doc));
 if(e){
   const item=(await repo.list()).find(item=>item.id===e.id);
   if(!item)return;
   const r=[...item.releases].reverse().find(r=>r.digest===digest&&(!expected||sameSources(sourcePlan(doc,r),expected)));
   if(r)return {r,e:item};
   return;
 }
 const {builtins,builtinEntry}=await import('../library/builtins');
 const builtin=builtins.find(b=>b.digest===digest);
 if(builtin){const stored=await builtinEntry(repo,builtin);if(!expected||sameSources(sourcePlan(doc,stored.r),expected))return stored;}
}

