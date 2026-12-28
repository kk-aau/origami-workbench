import type {GridSize} from './hanziGrid';
import {
  glyphKey,readLibrary,writeLibrary,mergeLibrary,GlyphLibraryError,HANZI_LIBRARY_CONFLICT,
  type GlyphLibrary,type LibraryChange,type LibraryEntry,
} from './hanziGlyphLibrary';

export interface LibraryStorage {
  read:()=>Promise<GlyphLibrary>;
  write:(changes:readonly LibraryChange[])=>Promise<void>;
}
const browserStorage:LibraryStorage={read:readLibrary,write:writeLibrary};
export interface LibrarySnapshot {
  entries:GlyphLibrary;
  loading:boolean;
  pending:number;
  error:string;
  conflict:boolean;
}
const message=(error:unknown)=>error instanceof Error?error.message:String(error);
const same=(a:LibraryEntry|undefined,b:LibraryEntry|undefined)=>a===b||!!a&&!!b&&a.rows.join('')===b.rows.join('');

/** The current drawing is visible immediately. Only a successful transaction
 * advances the saved baseline. A second stroke may arrive while the first is
 * still being committed, including an undo or an edit to another character. */
export class HanziLibrarySession {
  private baseline:GlyphLibrary=new Map();
  private snapshot:LibrarySnapshot={entries:this.baseline,loading:true,pending:0,error:'',conflict:false};
  private changed=new Map<string,{char:string;size:GridSize}>();
  private listeners=new Set<()=>void>();
  private writing=false;
  private generation=0;
  private initialized=false;

  constructor(private store:LibraryStorage=browserStorage){}
  get=()=>this.snapshot;
  subscribe=(listener:()=>void)=>{
    this.listeners.add(listener);
    return ()=>{this.listeners.delete(listener);};
  };
  private publish(changes:Partial<LibrarySnapshot>){
    this.snapshot={...this.snapshot,...changes,pending:this.changed.size};
    for(const listener of this.listeners)listener();
  }
  private fail(error:unknown){
    this.publish({loading:false,error:message(error)||'无法保存字库。',conflict:error instanceof GlyphLibraryError&&error.code===HANZI_LIBRARY_CONFLICT});
  }

  async refresh(){
    if(this.changed.size||this.writing)return;
    const ticket=++this.generation;
    try{
      const entries=await this.store.read();
      if(ticket!==this.generation)return;
      this.initialized=true;
      this.baseline=entries;
      this.publish({entries,loading:false,error:'',conflict:false});
    }catch(e){if(ticket===this.generation)this.fail(e);}
  }

  private stage(entries:GlyphLibrary,edits:Iterable<{char:string;size:GridSize}>){
    if(this.snapshot.loading)throw Error('正在读取字库，请稍候。');
    this.generation++;
    for(const {char,size} of edits){
      const key=glyphKey(char,size);
      if(!this.writing&&same(entries.get(key),this.baseline.get(key)))this.changed.delete(key);
      else this.changed.set(key,{char,size});
    }
    this.publish({entries});
    if(!this.changed.size&&this.snapshot.error){void this.refresh();return;}
    void this.flush();
  }
  put(char:string,size:GridSize,rows:string[]|null){
    const key=glyphKey(char,size),entries=new Map(this.snapshot.entries),old=entries.get(key);
    if(!rows&&!old||rows&&old?.rows.join('')===rows.join(''))return;
    if(rows)entries.set(key,{char,size,rows:rows.slice(),updated:Date.now()});
    else entries.delete(key);
    this.stage(entries,[{char,size}]);
  }
  merge(incoming:GlyphLibrary,overwrite:boolean){
    const current=this.snapshot.entries;
    const result=mergeLibrary(current,incoming,overwrite);
    if(result.added+result.replaced){
      this.stage(result.library,Array.from(result.library).filter(([key,v])=>current.get(key)!==v).map(([,v])=>v));
    }
    return result;
  }

  private async flush(){
    if(this.writing||this.snapshot.error||!this.initialized)return;
    this.writing=true;
    try{
      while(this.changed.size){
        const batch:LibraryChange[]=[];
        for(const [key,id] of this.changed){
          const entry=this.snapshot.entries.get(key),old=this.baseline.get(key);
          if(same(entry,old))this.changed.delete(key);
          else batch.push({...id,entry:entry??null,expected:old??null});
        }
        if(!batch.length){this.publish({});break;}
        await this.store.write(batch);
        const saved=new Map(this.baseline);
        for(const {char,size,entry} of batch){
          const key=glyphKey(char,size);
          if(entry)saved.set(key,entry);else saved.delete(key);
          if(same(this.snapshot.entries.get(key),entry??undefined))this.changed.delete(key);
        }
        this.baseline=saved;
        this.publish({});
      }
    }catch(error){
      // Undo while a write is in flight can return to the old baseline. A
      // failed transaction never made that write visible to other windows.
      for(const key of this.changed.keys()){
        if(same(this.snapshot.entries.get(key),this.baseline.get(key)))this.changed.delete(key);
      }
      this.fail(error);
    }
    finally{this.writing=false;}
  }

  /** Conflicting keys require an explicit choice. Keep independent local edits
   * and unrelated external changes whichever version of a conflict is chosen. */
  async retry(choice:'check'|'local'|'remote'='check'){
    if(this.writing||this.snapshot.loading)return;
    const ticket=++this.generation;
    this.publish({loading:true});
    try{
      const remote=await this.store.read(),entries=new Map(remote);
      if(ticket!==this.generation)return;
      for(const [key,{char}] of this.changed){
        const local=this.snapshot.entries.get(key),other=remote.get(key);
        if(same(local,other))continue;
        if(!same(this.baseline.get(key),other)){
          if(choice==='check')throw new GlyphLibraryError(HANZI_LIBRARY_CONFLICT,'「'+char+'」已有其他版本，请选择保留哪个版本。');
          if(choice==='remote')continue;
        }
        if(local)entries.set(key,local);else entries.delete(key);
      }
      this.baseline=remote;
      this.initialized=true;
      this.publish({entries,loading:false,error:'',conflict:false});
      await this.flush();
    }catch(e){if(ticket===this.generation)this.fail(e);}
  }
}
