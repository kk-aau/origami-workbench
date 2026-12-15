import {gzipSync,Gunzip,strToU8,strFromU8} from 'fflate';
import type {DiagramProject} from './diagramProject';

/** Versioned, seekable container. Each large field is independently compressed;
 * small step identities stay in the directory. This is data, not a certificate. */
const magic=strToU8('ZHEZHI-ZDS2\n');
export const INDEXED_DIAGRAM_MIME='application/x-zhezhi-diagram';
const heavy=new Set(['pose','paperStates','processFigures','simulationSurface','images','annotations','doc']);
interface Slot {keys:string[];small:Record<string,unknown>;large:Record<string,number>}
interface Directory {format:'zhezhi-indexed-diagram';version:1;root:Record<string,unknown>;states:Slot[];steps:Slot[];branches?:{parentId:string;step:Slot;after:Slot}[];archive?:number;chunks:{offset:number;size:number;raw:number}[]}
interface Field {reader:Reader;index:number;get:()=>unknown}
interface ValidationRead {chunks:ReadonlySet<number>;remember:(key:string,value:unknown)=>void}
export interface IndexedWriteStats {encoded:number;reused:number;validatedChunks:number[]}
const fields=new WeakMap<object,Map<string,Field>>();
// Deeply immutable values retain their compressed origin even when an editor
// spreads the containing step into a new object to change its caption/view.
const valueFields=new WeakMap<object,Field>();
const records=new WeakMap<object,{reader:Reader;slot:Slot;baseline:string}>();
const derived=new WeakMap<object,object>();
const roots=new WeakMap<DiagramProject,{reader:Reader;baseline:string}>();
const top=(project:DiagramProject)=>Object.fromEntries(Object.entries(project).filter(([key])=>!['steps','states','branchSteps','spatialContactSolutions'].includes(key)));
const immutableTop=(project:DiagramProject)=>JSON.stringify(Object.fromEntries(Object.entries(top(project)).filter(([key])=>!['name','activeStepId','exportSettings'].includes(key))));
const own=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const natural=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0;
const set=(target:object,key:string,value:unknown)=>Object.defineProperty(target,key,{value,writable:true,enumerable:true,configurable:true});
const hash=async(bytes:Uint8Array<ArrayBuffer>)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let bit=0;bit<8;bit++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function immutable(value:unknown):void{
  if(!value||typeof value!=='object'||Object.isFrozen(value))return;
  Object.freeze(value);for(const child of Object.values(value))immutable(child);
}

export async function isIndexedDiagramFile(blob:Blob):Promise<boolean>{
  if(blob.size<magic.length+4)return false;
  const bytes=new Uint8Array(await blob.slice(0,magic.length).arrayBuffer());
  return magic.every((byte,i)=>bytes[i]===byte);
}

class Reader {
  private weak=new Map<number,WeakRef<object>>();
  private recent=new Map<number,object>();
  private bytes=0;
  decoded=0;
  readonly baseline:string;
  constructor(readonly directory:Directory,readonly data:Uint8Array<ArrayBuffer>,readonly portable=false,readonly weakCache=true,readonly restored=false,readonly validation?:ValidationRead){this.baseline=JSON.stringify(Object.fromEntries(Object.entries(directory.root).filter(([key])=>!['name','activeStepId','exportSettings'].includes(key))));}
  compressed(index:number){const c=this.directory.chunks[index];if(!c)throw Error('工程数据块编号无效。');return this.data.subarray(c.offset,c.offset+c.size);}
  text(index:number){
    const c=this.directory.chunks[index],bytes=this.compressed(index);
    if(bytes.length<18||new DataView(bytes.buffer,bytes.byteOffset+bytes.length-4,4).getUint32(0,true)!==c.raw)throw Error('工程数据块长度校验失败。');
    // Never allocate the declared output size from an untrusted directory.
    // Inflate bounded input portions and check both real length and gzip CRC.
    let length=0,crc=0xffffffff;const text:string[]=[],decoder=new TextDecoder('utf-8',{fatal:true});
    const inflate=new Gunzip((raw,final)=>{
      length+=raw.length;if(length>c.raw)throw Error('工程数据块长度不符。');
      for(const byte of raw)crc=crcTable[(crc^byte)&255]^(crc>>>8);
      text.push(decoder.decode(raw,{stream:!final}));
    });
    for(let offset=0;offset<bytes.length;offset+=65536)inflate.push(bytes.subarray(offset,offset+65536),offset+65536>=bytes.length);
    if(length!==c.raw||((crc^0xffffffff)>>>0)!==new DataView(bytes.buffer,bytes.byteOffset+bytes.length-8,4).getUint32(0,true))throw Error('工程数据块完整性校验失败。');
    return text.join('');
  }
  value(index:number,key?:string):unknown{
    let value=this.recent.get(index)??this.weak.get(index)?.deref();
    if(!value){value=JSON.parse(this.text(index));if(!this.validation)immutable(value);this.decoded++;if(this.weakCache&&value&&typeof value==='object')this.weak.set(index,new WeakRef(value));}
    if(value&&typeof value==='object'){
      if(!this.validation)valueFields.set(value,{reader:this,index,get:()=>this.value(index)});
      if(key&&this.validation?.chunks.has(index))this.validation.remember(key,value);
      if(this.recent.delete(index))this.bytes-=this.directory.chunks[index].raw;
      this.recent.set(index,value);this.bytes+=this.directory.chunks[index].raw;
      // A residency budget, never a limit on a document or a single drawing.
      while(this.recent.size>1&&this.bytes>16*1024*1024){const first=this.recent.keys().next().value!;this.bytes-=this.directory.chunks[first].raw;this.recent.delete(first);}
    }
    return value;
  }
  slot(slot:Slot){
    const result:Record<string,unknown>={},registered=new Map<string,Field>();
    for(const key of slot.keys){
      if(Object.hasOwn(slot.large,key)){
        const index=slot.large[key],get=()=>this.value(index,key);
        Object.defineProperty(result,key,{get,set(value){set(result,key,value);},enumerable:true,configurable:true});registered.set(key,{reader:this,index,get});
      }else set(result,key,slot.small[key]);
    }
    fields.set(result,registered);records.set(result,{reader:this,slot,baseline:JSON.stringify(slot.small)});return result;
  }
  stats(){return {decoded:this.decoded,residentBytes:this.bytes,residentChunks:this.recent.size};}
}

function validateDirectory(value:unknown,dataLength:number):asserts value is Directory{
  if(!own(value)||value.format!=='zhezhi-indexed-diagram'||value.version!==1||!own(value.root)||!Array.isArray(value.steps)||!value.steps.length||!Array.isArray(value.states)||value.states.length!==value.steps.length+1||!Array.isArray(value.chunks))throw Error('分块工程目录无效或版本不支持。');
  let end=0;
  for(const chunk of value.chunks){if(!own(chunk)||!natural(chunk.offset)||!natural(chunk.size)||!natural(chunk.raw)||chunk.raw>0xffffffff||chunk.size<18||chunk.offset!==end||chunk.offset+chunk.size>dataLength)throw Error('分块工程数据范围无效。');end=chunk.offset+chunk.size;}
  if(end!==dataLength)throw Error('分块工程长度不一致。');
  const count=value.chunks.length,root=value.root;
  const slot=(s:unknown)=>{
    if(!own(s)||!Array.isArray(s.keys)||!s.keys.every(k=>typeof k==='string')||new Set(s.keys).size!==s.keys.length||!own(s.small)||!own(s.large))throw Error('分块工程记录无效。');
    if(Object.keys(s.small).length+Object.keys(s.large).length!==s.keys.length)throw Error('分块工程字段数量无效。');
    for(const key of s.keys){if(Object.hasOwn(s.large,key)){const i=s.large[key];if(Object.hasOwn(s.small,key)||!natural(i)||i>=count)throw Error('分块工程引用无效。');}else if(!Object.hasOwn(s.small,key))throw Error('分块工程字段缺失。');}
  };
  value.steps.forEach(slot);value.states.forEach(slot);
  if(value.branches!==undefined){if(!Array.isArray(value.branches))throw Error('分块工程分支无效。');for(const b of value.branches){if(!own(b)||typeof b.parentId!=='string')throw Error('分块工程父步骤无效。');slot(b.step);slot(b.after);}}
  if(value.archive!==undefined&&(!natural(value.archive)||value.archive>=value.chunks.length))throw Error('分块工程接触记录无效。');
  if(root.format!=='zhezhi-diagram'||root.version!==1||typeof root.name!=='string'||typeof root.activeStepId!=='string'||['steps','states','branchSteps','spatialContactSolutions'].some(k=>Object.hasOwn(root,k)))throw Error('分块工程根目录无效。');
}

/** Only the import Worker decides whether solver results are trusted. Calling
 * this parser alone grants no native receipt and no geometry certification. */
export async function readIndexedDiagram(blob:Blob,portable=false,weakCache=true,restored=false,validation?:ValidationRead){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if(bytes.length<magic.length+4||!magic.every((v,i)=>bytes[i]===v))throw Error('不是分块折序工程。');
  const size=new DataView(bytes.buffer).getUint32(magic.length,true),start=magic.length+4;
  if(size>bytes.length-start)throw Error('分块工程目录被截断。');
  const directory:unknown=JSON.parse(strFromU8(bytes.subarray(start,start+size)));
  validateDirectory(directory,bytes.length-start-size);
  const reader=new Reader(directory,bytes.subarray(start+size),portable,weakCache,restored,validation);
  const project={...directory.root,states:directory.states.map(s=>reader.slot(s)),steps:directory.steps.map(s=>reader.slot(s)),...(directory.branches?{branchSteps:directory.branches.map(b=>({parentId:b.parentId,step:reader.slot(b.step),after:reader.slot(b.after)}))}:{})} as unknown as DiagramProject;
  roots.set(project,{reader,baseline:immutableTop(project)});
  // Traverse the directory rather than invoking every lazy value getter.
  // Serializing those getters would rebuild the entire geometry bank solely
  // to turn it back into text, even though the exact JSON is already stored.
  const jsonParts=()=>{
      const slot=(s:Slot)=>'{'+s.keys.map(key=>JSON.stringify(key)+':'+(Object.hasOwn(s.large,key)?reader.text(s.large[key]):JSON.stringify(s.small[key]))).join(',')+'}';
      const parts:BlobPart[]=['{',Object.entries(directory.root).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(','),',"states":['];
      directory.states.forEach((s,i)=>parts.push(i?',':'',slot(s)));parts.push('],"steps":[');
      directory.steps.forEach((s,i)=>parts.push(i?',':'',slot(s)));parts.push(']');
      if(directory.branches){parts.push(',"branchSteps":[');directory.branches.forEach((b,i)=>parts.push(i?',':'','{"parentId":'+JSON.stringify(b.parentId)+',"step":'+slot(b.step)+',"after":'+slot(b.after)+'}'));parts.push(']');}
      parts.push('}');return parts as string[];
  };
  return {project,archive:()=>directory.archive===undefined?undefined:reader.value(directory.archive),stats:()=>reader.stats(),
    jsonText:()=>jsonParts().join(''),
    /** Build library JSON from compressed text one field at a time. No second
     * parsed geometry bank and no giant joined JavaScript string on the UI. */
    jsonBlob:()=>new Blob(jsonParts(),{type:'application/json'})};
}

/** Encodes only changed fields. Unchanged field accessors forward their exact
 * compressed bytes without expanding them. Deduplication is by SHA-256 bytes. */
export async function writeIndexedDiagram(project:DiagramProject,archive?:unknown,onStats?:(stats:IndexedWriteStats)=>void,signal?:AbortSignal):Promise<Blob>{
  const chunks:Uint8Array<ArrayBuffer>[]=[];const entries:Directory['chunks']=[],seen=new Map<string,number>();let offset=0;
  const forwarded=new Map<Reader,Map<number,number>>(),validated=new Set<number>(),stats={encoded:0,reused:0};
  const add=async(raw:string|Field)=>{
    if(signal?.aborted)throw new DOMException('分块保存准备已过期。','AbortError');
    if(typeof raw!=='string'){
      stats.reused++;
      const old=forwarded.get(raw.reader)?.get(raw.index);if(old!==undefined)return old;
    }else stats.encoded++;
    const bytes=typeof raw==='string'?gzipSync(strToU8(raw),{level:6,mtime:0}):raw.reader.compressed(raw.index);
    const size=typeof raw==='string'?strToU8(raw).byteLength:raw.reader.directory.chunks[raw.index].raw;
    const key=await hash(bytes),old=seen.get(key);
    const index=old??chunks.length;
    if(old===undefined){seen.set(key,index);chunks.push(bytes);entries.push({offset,size:bytes.length,raw:size});offset+=bytes.length;}
    if(typeof raw!=='string'){let byIndex=forwarded.get(raw.reader);if(!byIndex){byIndex=new Map();forwarded.set(raw.reader,byIndex);}byIndex.set(raw.index,index);}
    if(typeof raw!=='string'&&(raw.reader.portable||raw.reader.restored))validated.add(index);
    return index;
  };
  const slot=async(record:object)=>{
    const result:Slot={keys:[],small:{},large:{}};
    for(const key of Object.keys(record)){
      const descriptor=Object.getOwnPropertyDescriptor(record,key)!,existing=fields.get(record)?.get(key);
      if(existing&&descriptor.get===existing.get){result.keys.push(key);set(result.large,key,await add(existing));continue;}
      const value=(record as Record<string,unknown>)[key];if(value===undefined)continue;
      result.keys.push(key);
      if(heavy.has(key)&&value!==null&&typeof value==='object')set(result.large,key,await add(valueFields.get(value)??JSON.stringify(value)));else set(result.small,key,value);
    }
    return result;
  };
  const directory:Directory={format:'zhezhi-indexed-diagram',version:1,root:top(project),states:[],steps:[],chunks:entries};
  for(const state of project.states)directory.states.push(await slot(state));
  for(const step of project.steps)directory.steps.push(await slot(step));
  if(project.branchSteps){directory.branches=[];for(const b of project.branchSteps)directory.branches.push({parentId:b.parentId,step:await slot(b.step),after:await slot(b.after)});}
  if(archive!==undefined)directory.archive=await add(JSON.stringify(archive));
  const index=strToU8(JSON.stringify(directory)),header=new Uint8Array(magic.length+4);header.set(magic);new DataView(header.buffer).setUint32(magic.length,index.length,true);
  onStats?.({...stats,validatedChunks:[...validated]});
  return new Blob([header,index,...chunks],{type:INDEXED_DIAGRAM_MIME});
}

export function indexedDiagramStats(project:DiagramProject){return roots.get(project)?.reader.stats();}
/** Only the original immutable block accessor qualifies. Assigning a new
 * document replaces the getter, even when the state object stays the same. */
export function hasDeferredDiagramDoc(state:DiagramProject['states'][number]){
  const field=fields.get(state)?.get('doc');
  return !!field&&Object.getOwnPropertyDescriptor(state,'doc')?.get===field.get;
}
export function hasIndexedDiagramData(project:DiagramProject){return project.steps.some(s=>fields.has(s))||project.states.some(s=>fields.has(s))||!!project.branchSteps?.some(b=>fields.has(b.step)||fields.has(b.after));}

/** Compare independently restored content in bounded records, rather than
 * retaining two whole-document JSON strings to create a same-build receipt. */
export function sameIndexedDiagramContent(left:DiagramProject,right:DiagramProject):boolean{
  const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  if(!equal(top(left),top(right))||left.steps.length!==right.steps.length||left.states.length!==right.states.length||(left.branchSteps?.length??0)!==(right.branchSteps?.length??0))return false;
  return left.steps.every((s,i)=>equal(s,right.steps[i]))&&left.states.every((s,i)=>equal(s,right.states[i]))&&(left.branchSteps??[]).every((b,i)=>equal(b,right.branchSteps![i]));
}

/** Called only after the ordinary exact-source layer merge has certified a
 * new display answer. No file field can create this runtime provenance. */
export function registerIndexedLayerRefresh(previous:object,next:object):void{
  const original=derived.get(previous)??previous;
  const reader=records.get(original)?.reader;if(!reader?.portable&&!reader?.restored)return;
  immutable(next);derived.set(next,original);
}

/** Bulk geometry loops run substantially slower on deeply frozen numeric
 * arrays. Decode just the selected records into an owned ordinary snapshot;
 * the editor retains compressed source blocks, not another eager whole bank. */
export function retainIndexedRecord<T extends object>(record:T):T{return fields.has(record)||derived.has(record)?structuredClone(record):record;}

/** Runtime provenance is never read from a file. A prepared result and an
 * authored snapshot both support unchanged copying, but only the former can
 * earn a native computation receipt. Edits invalidate the immutable binding. */
export function reusableIndexedArchive(project:DiagramProject):{archive:unknown;prepared:boolean}|undefined{
  const reader=records.get(derived.get(project.steps[0])??project.steps[0])?.reader;
  if(!reader||!reader.portable&&!reader.restored||reader.portable&&reader.directory.archive===undefined||immutableTop(project)!==reader.baseline)return;
  const matches=(record:object,slot:Slot):boolean=>{
    const original=derived.get(record);if(original)return matches(original,slot);
    const registered=records.get(record);if(registered?.reader!==reader||registered.slot!==slot||Object.keys(record).join('\0')!==slot.keys.join('\0'))return false;
    const small:Record<string,unknown>={};
    for(const key of slot.keys){if(Object.hasOwn(slot.large,key)){if(Object.getOwnPropertyDescriptor(record,key)?.get!==fields.get(record)?.get(key)?.get)return false;}else set(small,key,(record as Record<string,unknown>)[key]);}
    return JSON.stringify(small)===registered.baseline;
  };
  const d=reader.directory;
  if(project.steps.length!==d.steps.length||project.states.length!==d.states.length||(project.branchSteps?.length??0)!==(d.branches?.length??0))return;
  if(!project.steps.every((s,i)=>matches(s,d.steps[i]))||!project.states.every((s,i)=>matches(s,d.states[i]))||!project.branchSteps?.every((b,i)=>b.parentId===d.branches![i].parentId&&matches(b.step,d.branches![i].step)&&matches(b.after,d.branches![i].after))&&!!project.branchSteps?.length)return;
  return {archive:d.archive===undefined?undefined:reader.value(d.archive),prepared:reader.portable};
}
