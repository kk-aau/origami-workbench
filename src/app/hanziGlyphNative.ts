import {
  type GlyphLibrary,type LibraryChange,parseLibrary,serializeLibrary,
  prepareLibraryChanges,checkLibraryExpected,GlyphLibraryError,
  HANZI_LIBRARY_CONFLICT,HANZI_LIBRARY_STORAGE,
} from './hanziGlyphLibrary';

// The desktop HTTP port can change after a restart. Store the library in
// the configured native data directory, independently of the WebView origin.
const key='zhezhi.hanzi-grid-library.v1';

export function useNativeGlyphStorage():boolean{
  return typeof window!=='undefined'&&!!(window.desktop?.isDesktop||'__TAURI_INTERNALS__' in window||'__TAURI__' in window);
}

function storage(){
  const service=typeof window==='undefined'?undefined:window.desktop?.preferences;
  if(!service?.getItemAsync||!service.compareAndSetAsync)
    throw new GlyphLibraryError(HANZI_LIBRARY_STORAGE,'桌面字库存储接口尚未就绪，请重新打开应用。');
  return {read:service.getItemAsync,commit:service.compareAndSetAsync};
}

function failure(error:unknown):never{
  if(error instanceof GlyphLibraryError)throw error;
  throw new GlyphLibraryError(HANZI_LIBRARY_STORAGE,'桌面字库读写失败。'+(error instanceof Error?error.message:String(error)),error);
}

function decode(raw:string|null):GlyphLibrary{
  return raw===null?new Map():parseLibrary(raw);
}

export async function readNativeLibrary():Promise<GlyphLibrary>{
  try{return decode(await storage().read(key));}
  catch(error){return failure(error);}
}

export async function writeNativeLibrary(changes:readonly LibraryChange[]):Promise<void>{
  if(!changes.length)return;
  const batch=prepareLibraryChanges(changes);
  const service=storage();
  try{
    // A batch commits atomically. After a competing write, recheck every
    // expected glyph against the fresh record before merging unrelated edits.
    for(let attempt=0;attempt<4;attempt++){
      const raw=await service.read(key);
      const next=new Map(decode(raw));
      for(const change of batch){
        checkLibraryExpected(change,next.get(change.key));
        if(change.entry)next.set(change.key,change.entry);
        else next.delete(change.key);
      }
      const value=serializeLibrary(next);
      if(value===raw||await service.commit(key,raw,value))return;
    }
    throw new GlyphLibraryError(HANZI_LIBRARY_CONFLICT,'其他窗口正在修改字库，请刷新后重试。');
  }catch(error){failure(error);}
}
