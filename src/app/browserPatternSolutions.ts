import {browserDatabase,browserMutate,browserRead,initializeBrowserStorage} from './browserStorage';
import {
  isSolutionId,readSolution,solutionLimit,
  type PatternSolutionInput,type PatternSolutionRecord,type PatternSolutionSummary,
} from './pattern/solutionSchema';

const prefix='pattern-solution:';
async function hash(text:string){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
type Stored={text:string;updated:string;archived:boolean;revision:string};
const fail=(message:string,status=400,code?:string)=>Object.assign(new Error(message),{status,code});
const conflict=()=>fail('方案已被修改，请刷新方案库后重试。',409,'pattern_solution_conflict');
const isRevision=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
const digest=(record:Omit<Stored,'revision'>)=>hash(record.updated+'|'+record.archived+'|'+record.text);

// Keep the immutable JSON separate from archive state. Never reconstruct the CP on load.
async function decode(id:string,record:Stored):Promise<PatternSolutionRecord>{
  const invalid=()=>fail('方案记录损坏，无法读取。');
  if(!record||typeof record.text!=='string'||record.text.length>solutionLimit||
    typeof record.updated!=='string'||!Number.isFinite(Date.parse(record.updated))||
    typeof record.archived!=='boolean'||!isRevision(record.revision)||await digest(record)!==record.revision)throw invalid();
  let item:PatternSolutionInput;
  try{item=readSolution(JSON.parse(record.text));}catch{throw invalid();}
  if(item.id!==id)throw invalid();
  const {updated,archived,revision}=record;
  const meshKey=await hash(JSON.stringify([item.mesh.vertices,item.mesh.faces]));
  return {item,summary:{id,name:item.name,method:item.source.fold.method,updated,archived,revision,meshKey,
    faces:item.mesh.faces.length,segments:item.cp.segments.length}};
}

async function list(signal?:AbortSignal){
  // A single snapshot can approach 32 MiB. Enumerate keys, then validate one payload at a time.
  const db=await browserDatabase();
  const keys=await new Promise<IDBValidKey[]>((resolve,reject)=>{
    const request=db.transaction('records').objectStore('records').getAllKeys(IDBKeyRange.bound(prefix,prefix+'\uffff'));
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  const items:PatternSolutionSummary[]=[];
  let invalid=0;
  for(const key of keys){
    signal?.throwIfAborted();
    const record=await browserRead<Stored>(String(key));
    if(!record){invalid++;continue;}
    try{items.push((await decode(String(key).slice(prefix.length),record)).summary);}
    catch(error){
      if((error as {status?:number})?.status!==400)throw error;
      invalid++;
    }
  }
  signal?.throwIfAborted();
  return {items:items.sort((a,b)=>b.updated.localeCompare(a.updated)||a.id.localeCompare(b.id)),invalid};
}

// Objects with reordered keys describe the same JSON input. Arrays retain their original order.
function ordered(item:PatternSolutionInput){
  return JSON.stringify(item,(_,value)=>value&&typeof value==='object'&&!Array.isArray(value)
    ?Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
}

async function commit(id:string,text:string,archived:boolean,prior:Stored|undefined,signal?:AbortSignal){
  const updated=new Date(Math.max(Date.now(),prior?Date.parse(prior.updated)+1:0)).toISOString();
  const next={text,updated,archived,revision:await digest({text,updated,archived})};
  const key=prefix+id;
  await browserMutate<Stored,void>(key,current=>{
    signal?.throwIfAborted();
    // The validation and SHA-256 calculation above are asynchronous. Compare again inside
    // the write transaction, including absence on creation, so there is no lost update.
    if(!prior){
      if(current!==undefined)throw conflict();
    }else if(current?.revision!==prior.revision||current.text!==prior.text||
      current.updated!==prior.updated||current.archived!==prior.archived)throw conflict();
    return {value:next,result:undefined};
  });
  const stored=await browserRead<Stored>(key);
  if(!stored||stored.revision!==next.revision)throw fail('方案写入后无法确认，请刷新方案库核对。',503);
  return (await decode(id,stored)).summary;
}

export async function browserSolutionRequest(route:string,method:'GET'|'POST',input:unknown,signal?:AbortSignal):Promise<unknown>{
  signal?.throwIfAborted();
  await initializeBrowserStorage();
  signal?.throwIfAborted();
  const url=new URL(route,'https://browser.invalid/');
  if(url.pathname==='/pattern-solutions'){
    if(method==='GET')return list(signal);
    if(method!=='POST')throw fail('不支持此方案操作。',405);
    let item:PatternSolutionInput;
    try{item=readSolution(input);}
    catch(error){
      if((error as {status?:number})?.status===413)throw error;
      throw fail(error instanceof Error?error.message:'方案内容无效。');
    }
    const text=JSON.stringify(item);
    try{return await commit(item.id,text,false,undefined,signal);}
    catch(error){
      if((error as {code?:string})?.code!=='pattern_solution_conflict')throw error;
      const prior=await browserRead<Stored>(prefix+item.id);
      if(prior===undefined)throw error;
      const record=await decode(item.id,prior);
      if(prior.text!==text&&ordered(record.item)!==ordered(item))throw error;
      return record.summary;
    }
  }
  const match=/^\/pattern-solutions\/([^/]+)(\/archive)?$/.exec(url.pathname);
  if(!match||!isSolutionId(match[1]))throw fail('方案编号无效。');
  const id=match[1],archive=!!match[2];
  if(method!==(archive?'POST':'GET'))throw fail('不支持此方案操作。',405);
  let expected=url.searchParams.get('revision'),archived:boolean|undefined;
  if(archive){
    if(!input||typeof input!=='object'||Object.keys(input).length!==2||
      !('revision' in input)||!isRevision(input.revision)||!('archived' in input)||typeof input.archived!=='boolean')
      throw fail('方案版本或归档状态无效。');
    expected=input.revision;
    archived=input.archived;
  }
  const prior=await browserRead<Stored>(prefix+id);
  if(prior===undefined)throw fail('方案不存在。',404);
  const record=await decode(id,prior);
  signal?.throwIfAborted();
  if(expected!==null&&expected!==record.summary.revision)throw conflict();
  if(archived===undefined)return record;
  if(archived===prior.archived)return record.summary;
  return commit(id,prior.text,archived,prior,signal);
}
