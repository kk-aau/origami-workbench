import {hanziGridSizes,isGridChar,readHanziGrid,type GridSize} from './hanziGrid';
import {copyShape,readRegions,sameShape,type GridShape} from './hanziGridShape';

export interface LibraryEntry extends GridShape {char:string;size:GridSize;updated:number}
export type GlyphLibrary=ReadonlyMap<string,LibraryEntry>;
export interface LibraryChange {
  char:string;
  size:GridSize;
  entry:LibraryEntry|null;
  /** Omit for an unconditional write. Null requires the key to be absent. */
  expected?:LibraryEntry|null;
}

export const HANZI_LIBRARY_STORAGE='HANZI_LIBRARY_STORAGE';
export const HANZI_LIBRARY_CONFLICT='HANZI_LIBRARY_CONFLICT';
export class GlyphLibraryError extends Error {
  constructor(readonly code:typeof HANZI_LIBRARY_STORAGE|typeof HANZI_LIBRARY_CONFLICT,message:string,cause?:unknown){
    super(message,{cause});
    this.name='GlyphLibraryError';
  }
}

const format='hanzi-glyph-library',database='origami-hanzi-glyph-library-v1',storeName='glyphs';
export function glyphKey(char:string,size:GridSize):string{
  if(!isGridChar(char)||!hanziGridSizes.includes(size))throw Error('字库字符或网格尺寸无效。');
  return size+':'+char;
}

function fields(value:unknown,keys:string[]):value is Record<string,unknown>{
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
}

function checkedEntry(value:unknown,key?:string):LibraryEntry{
  const required=['char','size','rows','updated'];
  if(!fields(value,required)&&!fields(value,[...required,'regions']))throw Error('字库条目的字段不完整或包含未知字段。');
  const {char,size,rows,updated}=value;
  if(!isGridChar(char)||!hanziGridSizes.some(n=>n===size)||typeof size!=='number'||
    typeof updated!=='number'||!Number.isSafeInteger(updated)||updated<0||updated>8.64e15||
    !Array.isArray(rows)||rows.length!==2*size||
    !Array.from(rows).every(r=>typeof r==='string'&&r.length===2*size&&/^[0-9a-f]+$/.test(r)))
    throw Error('字库字符、格数、时间或半格数据无效。');
  const entry:LibraryEntry={char,size:size as GridSize,rows:rows.slice(),updated};
  if(Object.hasOwn(value,'regions'))entry.regions=readRegions(value.regions,size);
  if(key!==undefined&&key!==glyphKey(entry.char,entry.size))throw Error('字库记录与字符或格数不一致。');
  return entry;
}

function libraryVersion(entries:LibraryEntry[]){
  return entries.some(e=>e.regions)?2:1;
}

export function serializeLibrary(library:GlyphLibrary):string{
  const entries=Array.from(library,([key,entry])=>checkedEntry(entry,key));
  entries.sort((a,b)=>a.size-b.size||a.char.codePointAt(0)!-b.char.codePointAt(0)!);
  return JSON.stringify({format,version:libraryVersion(entries),entries});
}

export function parseLibrary(text:string):GlyphLibrary{
  let data;
  try{data=JSON.parse(text);}catch{throw Error('无法解析文件，请选择字库或汉字网格 JSON。');}
  let entries:LibraryEntry[];
  if(data?.format==='hanzi-grid'){
    const {glyphs,size}=readHanziGrid(text);
    const updated=Date.now();
    entries=glyphs.map(g=>({char:g.char,size,...copyShape(g),updated}));
  }else if(fields(data,['format','version','entries'])&&data.format===format&&Array.isArray(data.entries)){
    entries=data.entries.map((v:unknown)=>checkedEntry(v));
    if(data.version!==libraryVersion(entries))throw Error('字库版本与字形数据不匹配。');
  }else throw Error('请选择有效的汉字字库或汉字网格设计文件。');
  const result=new Map<string,LibraryEntry>();
  for(const entry of entries){
    const key=glyphKey(entry.char,entry.size),old=result.get(key);
    if(old&&!sameShape(old,entry))throw Error('文件中「'+entry.char+'」在 '+entry.size+' 格下有多个不同字形，请先保留其中一个。');
    if(!old||entry.updated>old.updated)result.set(key,entry);
  }
  return result;
}

export function mergeLibrary(current:GlyphLibrary,incoming:GlyphLibrary,overwrite:boolean){
  const library=new Map(current);
  let added=0,replaced=0,conflicts=0;
  for(const [key,value] of incoming){
    const entry=checkedEntry(value,key),old=current.get(key);
    if(old){
      if(sameShape(old,entry))continue;
      conflicts++;
      if(!overwrite)continue;
      replaced++;
    }else added++;
    library.set(key,entry);
  }
  return {library,added,replaced,conflicts};
}

function openLibrary():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=globalThis.indexedDB.open(database,1);
    let blocked=false;
    request.onblocked=()=>{
      blocked=true;
      reject(new GlyphLibraryError(HANZI_LIBRARY_STORAGE,'字库升级受阻，请关闭其他使用字库的窗口后重试。'));
    };
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      if(blocked)request.result.close();
      else resolve(request.result);
    };
  });
}

// Watch the transaction, not the last request. Quota failures can surface at commit.
async function transact(mode:IDBTransactionMode,run:(store:IDBObjectStore,abort:(cause:unknown)=>void)=>void){
  let db:IDBDatabase|undefined;
  try{
    db=await openLibrary();
    const tx=db.transaction(storeName,mode);
    await new Promise<void>((resolve,reject)=>{
      let reason:unknown;
      const abort=(error:unknown)=>{
        if(reason!==undefined)return;
        reason=error;
        tx.abort();
      };
      tx.onabort=()=>reject(reason??tx.error);
      tx.oncomplete=()=>resolve();
      try{run(tx.objectStore(storeName),abort);}catch(error){abort(error);}
    });
  }catch(error){
    if(error instanceof GlyphLibraryError)throw error;
    throw new GlyphLibraryError(HANZI_LIBRARY_STORAGE,'本机字库读写失败，请检查浏览器存储权限和剩余空间。',error);
  }finally{db?.close();}
}

export async function readLibrary():Promise<GlyphLibrary>{
  const result=new Map<string,LibraryEntry>();
  await transact('readonly',(store,abort)=>{
    const request=store.openCursor();
    request.onsuccess=()=>{
      try{
        const cursor=request.result;
        if(!cursor)return;
        if(typeof cursor.key!=='string')throw Error('字库记录的键无效。');
        result.set(cursor.key,checkedEntry(cursor.value,cursor.key));
        cursor.continue();
      }catch(error){abort(error);}
    };
  });
  return result;
}

/** Validate and snapshot before the first await, including any expected old shape. */
export function prepareLibraryChanges(changes:readonly LibraryChange[]):(LibraryChange & {key:string})[]{
  const keys=new Set<string>();
  return changes.map(({char,size,entry,expected})=>{
    const key=glyphKey(char,size);
    if(keys.has(key))throw Error('同一次字库更新包含重复的字符和格数。');
    keys.add(key);
    return {key,char,size,entry:entry===null?null:checkedEntry(entry,key),
      expected:expected==null?expected:checkedEntry(expected,key)};
  });
}

/** Only call inside the transaction or critical section that will apply the change. */
export function checkLibraryExpected(change:LibraryChange,old:LibraryEntry|null|undefined):void{
  const {char,expected}=change;
  if(expected===undefined)return;
  if(expected===null?!old:old&&old.updated===expected.updated&&sameShape(old,expected))return;
  throw new GlyphLibraryError(HANZI_LIBRARY_CONFLICT,'其他窗口已修改「'+char+'」，请刷新字库后重试。');
}

export async function writeLibrary(changes:readonly LibraryChange[]):Promise<void>{
  if(!changes.length)return;
  const batch=prepareLibraryChanges(changes);
  await transact('readwrite',(store,abort)=>{
    for(const change of batch){
      const {key,entry,expected}=change;
      const apply=()=>entry?store.put(entry,key):store.delete(key);
      if(expected===undefined){apply();continue;}
      const request=store.get(key);
      request.onsuccess=()=>{
        try{
          const old=request.result===undefined?null:checkedEntry(request.result,key);
          checkLibraryExpected(change,old);
          apply();
        }catch(error){abort(error);}
      };
    }
  });
}
