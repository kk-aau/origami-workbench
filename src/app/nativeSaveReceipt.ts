import type {SaveContext} from './saveContext';

export interface NativeSaveReceipt {readonly path:string;readonly savedAt:number}
type Owner = string | undefined | null;
const files = new Set<string>(['crease-file','diagram-file','design-file','precrease-file','generate-file','artwork-file','artwork-json'] satisfies SaveContext[]);
const libraries = new Set<string>(['crease-library','diagram-library','design-library','artwork-library'] satisfies SaveContext[]);

// Each editor lives in its own WebView. Retain only its latest confirmed
// destination per route, with no storage, diagnostics or cross-view messages.
const receipts = new Map<string,{owner:string;receipt:NativeSaveReceipt}>();
if(typeof window!=='undefined')window.addEventListener('pagehide',()=>receipts.clear());

function remember(context:string,owner:string,path:string){
  receipts.set(context,{owner,receipt:Object.freeze({path,savedAt:Date.now()})});
}

export function rememberNativeSave(result:{status:string;path?:string;binding?:string|null},context:string|undefined,owner:Owner){
  if(!context||!files.has(context)||!owner||result.status!=='saved'||!result.path?.trim())return;
  // The generator always uses a native destination picker. Rust serializes
  // its unbound save as null while older bridges omit the field.
  if(result.binding!==undefined&&result.binding!==owner&&!(context==='generate-file'&&result.binding===null))return;
  remember(context,owner,result.path);
}

/** Invoke only once the library confirms a foreground save, never on draft or open. */
export function rememberLibrarySave(context:string|undefined,owner:Owner){
  if(context&&libraries.has(context)&&owner)remember(context,owner,'');
}

export function readNativeSave(context:string|undefined,owner:Owner):NativeSaveReceipt|undefined{
  if(!context||!owner)return;
  const current=receipts.get(context);
  return current?.owner===owner?current.receipt:undefined;
}
