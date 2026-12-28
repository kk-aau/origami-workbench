import type {TutorialDocument} from '../contracts';
import type {Repository} from './repository';
import {hashPattern,sha} from './identity';
import {sourcePlan,type PracticeSource} from './practice';

type Store=Pick<Repository,'put'|'raw'|'head'|'cas'>;

// Use a separate domain within the host's mutable key namespace. No lesson
// attempt or catalog entry points to this author-only lookup.
async function pointer(doc:TutorialDocument,sources:PracticeSource[]){
  const metadata={...doc.metadata};
  delete metadata.guideTopics;
  const lesson={...doc,metadata:Object.keys(metadata).length?metadata:undefined};
  const plan=sourcePlan(doc,{sources}).map(s=>({...s,viewports:[...s.viewports].sort()}))
    .sort((a,b)=>a.workspace<b.workspace?-1:1);
  const binding=await sha(JSON.stringify(['tutorial.author.trialBake/v1',lesson,plan],(_,v)=>
    v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
  return 'attempt-'+binding;
}

export async function saveTrialBake(repo:Store,doc:TutorialDocument,sources:PracticeSource[],raw:string):Promise<string>{
  JSON.parse(raw);
  const key=await pointer(doc,sources),old=await repo.head(key);
  const baked=await repo.put(raw);
  if(await repo.raw(baked)!==raw)throw Error('试播成果回读不一致');
  const text=JSON.stringify({version:1,key,baked});
  if(old!==text&&!await repo.cas(key,old,text)&&await repo.head(key)!==text)
    throw Error('另一窗口已更新试播成果，请重新试播');
  if(await repo.head(key)!==text)throw Error('试播成果索引回读不一致');
  return baked;
}

export async function findTrialBake(repo:Store,doc:TutorialDocument,sources:PracticeSource[]):Promise<string|undefined>{
  const key=await pointer(doc,sources),text=await repo.head(key);
  if(text===null)return;
  try{
    const value=JSON.parse(text);
    if(value?.version!==1||value.key!==key||typeof value.baked!=='string'||!hashPattern.test(value.baked))return;
    JSON.parse(await repo.raw(value.baked));
    return value.baked;
  }catch{
    // A missing optional artifact must not prevent ordinary publication.
    return;
  }
}
