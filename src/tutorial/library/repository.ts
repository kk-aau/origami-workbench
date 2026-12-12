import {sourcePlan,type PracticeSource} from './practice';
import {api} from '../../app/api';
import {WEB_APP} from '../../app/webRuntime';
import {browserRead,browserMutate} from '../../app/browserStorage';
import {catalog,compile,type Draft} from '../author/draft';
import {decodeDraft,encodeDraft} from '../author/storage';
import {loadTutorial} from '../schema';
import type {TutorialDocument} from '../contracts';

export const sha=async(text:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
export const hashPattern=/^[a-f0-9]{64}$/;
export const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export class Conflict extends Error{constructor(){super('另一窗口已更新此记录，当前修改仍在。可重新载入、导出或另存副本。');}}
export interface Release{sources?:PracticeSource[];id:string;number:number;digest:string;steps:number;created:string;draft:string;snapshot?:string;restartOnly?:boolean;isolated?:boolean;contentRevision?:string;capabilities?:string[]}
export interface Entry{authorSources?:string;id:string;rev:number;title:string;tags:string[];archived:boolean;updated:string;draft:string;previous?:string;workspaces:string[];steps:number;releases:Release[];origin?:string;legacyEvidence?:string;compatibility?:string;raw?:string}
interface Index{version:1;revision:number;entries:Entry[];builtinStarts?:Record<string,string>}
type Head={text:string|null;epoch:string};
const keyPattern=/^(?:index|backup|(?:blob|attempt)-[a-f0-9]{64})$/;
async function read(key:string):Promise<Head>{
  if(!keyPattern.test(key))throw Error('无效教学记录标识');
  if(WEB_APP)return {text:await browserRead<string>('tutorial:'+key)??null,epoch:'indexeddb'};
  return api<Head>('storage/tutorial?key='+key);
}
export function parseIndex(text:string|null):Index{
  if(text===null)return {version:1,revision:0,entries:[]};
  const v=JSON.parse(text) as Index;
  if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<0||!Array.isArray(v.entries)||v.entries.length>10000)throw Error('教学目录格式损坏或版本不兼容');
  if(v.builtinStarts!==undefined&&(!v.builtinStarts||typeof v.builtinStarts!=='object'||Array.isArray(v.builtinStarts)||Object.entries(v.builtinStarts).some(([id,key])=>!uuidPattern.test(id)||typeof key!=='string'||!/^attempt-[a-f0-9]{64}$/.test(key))))throw Error('内置教程学习索引损坏');
  const ids=new Set<string>();
  for(const e of v.entries){
    if(!e||!uuidPattern.test(e.id)||ids.has(e.id)||!Number.isSafeInteger(e.rev)||e.rev<1||typeof e.title!=='string'||typeof e.archived!=='boolean'||typeof e.updated!=='string'||!Number.isSafeInteger(e.steps)||e.steps<0||[e.raw,e.previous,e.legacyEvidence,e.authorSources].some(x=>x!==undefined&&!hashPattern.test(x))||!hashPattern.test(e.draft)||!Array.isArray(e.tags)||!e.tags.every(t=>typeof t==='string')||!Array.isArray(e.workspaces)||!e.workspaces.every(w=>typeof w==='string')||!Array.isArray(e.releases))throw Error('教学目录条目损坏');
    ids.add(e.id);const versions=new Set<string>();
    for(const r of e.releases){if(!r||!uuidPattern.test(r.id)||versions.has(r.id)||!Number.isSafeInteger(r.number)||r.number!==versions.size+1||!Number.isSafeInteger(r.steps)||r.steps<1||typeof r.created!=='string'||!hashPattern.test(r.digest)||!hashPattern.test(r.draft)||r.snapshot&&!hashPattern.test(r.snapshot))throw Error('正式版本索引损坏');versions.add(r.id);}
  }
  return v;
}
export class Repository{
  private constructor(readonly epoch:string){}
  static async open(){return new Repository((await read('index')).epoch);}
  async head(key:string){const h=await read(key);if(h.epoch!==this.epoch)throw Error('存储目录已切换，请重新打开中心');return h.text;}
  async cas(key:string,expected:string|null,text:string){
    if(!keyPattern.test(key)||new TextEncoder().encode(text).length>(key.startsWith('blob-')?48:4)*1024*1024)throw Error('教学记录超过容量或标识无效');
    if(WEB_APP)return browserMutate<string,boolean>('tutorial:'+key,value=>{if((value??null)!==expected)throw new Conflict();return {value:text,result:true};}).catch(e=>{if(e instanceof Conflict)return false;throw e;});
    const result=await api<{committed:boolean}>('storage/tutorial?key='+key,{epoch:this.epoch,expected:expected===null?null:await sha(expected),text});
    return result.committed;
  }
  async put(text:string){const hash=await sha(text),key='blob-'+hash,old=await this.head(key);
    if(old===null)await this.cas(key,null,text);
    if(await this.head(key)!==text)throw Error('教学记录回读摘要不一致');return hash;
  }
  async raw(hash:string){if(!hashPattern.test(hash))throw Error('无效记录摘要');const text=await this.head('blob-'+hash);if(text===null||await sha(text)!==hash)throw Error('教学记录缺失或摘要损坏，原件已保留');return text;}
  async index(){return parseIndex(await this.head('index'));}
  async rememberBuiltin(id:string,attemptKey:string){
    for(let tries=0;tries<12;tries++){
      const old=await this.head('index'),index=parseIndex(old);
      const prior=index.builtinStarts?.[id];
      if(prior===attemptKey||prior&&await this.head(prior)!==null)return;
      index.builtinStarts={...index.builtinStarts,[id]:attemptKey};
      index.revision++;
      const text=JSON.stringify(index);parseIndex(text);
      if(old)await this.backupIndex(old);
      if(await this.cas('index',old,text))return;
    }
    throw new Conflict();
  }
  async list(){return parseIndex(await this.head('index')).entries;}
  async draft(e:Entry){return decodeDraft(await this.raw(e.draft));}
  async definition(r:Release):Promise<TutorialDocument>{return loadTutorial(JSON.parse(await this.raw(r.digest)),catalog.registry);}
  async backupIndex(old:string){const backup=await this.head('backup');if(backup){try{if(parseIndex(backup).revision>=parseIndex(old).revision)return;}catch{await this.put(backup);}}await this.cas('backup',backup,old);}
  async change(id:string,expected:number,update:(e:Entry|undefined)=>Entry):Promise<Entry>{
    for(let tries=0;tries<12;tries++){
      const old=await this.head('index'),index=parseIndex(old),pos=index.entries.findIndex(e=>e.id===id),current=index.entries[pos];
      if((current?.rev??0)!==expected)throw new Conflict();
      const next=update(current);next.rev=expected+1;next.updated=new Date().toISOString();
      if(pos<0)index.entries.push(next);else index.entries[pos]=next;
      index.revision++;const text=JSON.stringify(index);parseIndex(text);
      if(old)await this.backupIndex(old);
      if(await this.cas('index',old,text))return next;
    }
    throw new Conflict();
  }
  async recover(){const old=await this.head('index'),bak=await this.head('backup');if(!bak)throw Error('没有已确认目录备份');parseIndex(bak);if(old)await this.put(old);if(!await this.cas('index',old,bak))throw new Conflict();}
  async save(d:Draft,entry?:Entry,extras:Partial<Pick<Entry,'origin'|'raw'|'compatibility'|'authorSources'>>={}){
    const hash=await this.put(encodeDraft(d)),id=entry?.id??crypto.randomUUID();
    return this.change(id,entry?.rev??0,old=>({...old??{tags:[],archived:false,releases:[]},...extras,id,rev:0,title:d.title,draft:hash,previous:old?.draft,steps:d.steps.filter(s=>s.enabled).length,workspaces:[...new Set(d.steps.map(s=>s.workspaceId))],updated:''}));
  }
  async publish(e:Entry,d:Draft,snapshot?:string,sources?:PracticeSource[]){
    if(e.compatibility)throw Error('此旧版记录需在 V1 中运行');
    const encoded=encodeDraft(d),hash=e.draft;
    // A verified v1 blob can still be published without rewriting its index or bytes.
    if(await sha(encoded)!==hash&&encodeDraft(await this.draft(e))!==encoded)throw Error('请先保存当前草稿');
    const definition=compile(d),digest=await this.put(JSON.stringify(definition));
    if(sources)sourcePlan(definition,{sources,snapshot});
    return this.change(e.id,e.rev,old=>({...old!,releases:[...old!.releases,{id:crypto.randomUUID(),number:old!.releases.length+1,digest,draft:hash,snapshot,...sources?{sources}:{},isolated:definition.steps.some(s=>s.practice==='isolated'),restartOnly:!!definition.dynamicSlots?.length||definition.steps.some(s=>s.modules.some(m=>['core.diagramLineStart','core.diagramLine','core.newCrease','core.toolState','core.solvedCP','core.cpTransfer'].includes(m.type))),created:new Date().toISOString(),steps:definition.steps.length}]}));
  }
}
