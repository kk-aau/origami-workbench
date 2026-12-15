import type {Preferences as StorageAccess} from './preferenceStorage';
import {isDiagramPreference} from './diagramLibraryKeys';

export interface BrowserPreferenceMigrationResult {importedDocuments:number;importedFolders:number;copiedValues:number;indexChanged:boolean}
export interface BrowserPreferenceMigrationOptions {keys?:readonly string[]}

export async function migrateBrowserPreferenceStorage(source:StorageAccess,target:StorageAccess,options:BrowserPreferenceMigrationOptions={}):Promise<BrowserPreferenceMigrationResult> {
  const compare=async(key:string,expected:string|null,value:string)=>{
    if(target.compareAndSetAsync)return target.compareAndSetAsync(key,expected,value);
    if(target.compareAndSet)return target.compareAndSet(key,expected,value);
    // Read-only validation/embedded synchronous stores have no inter-process
    // writers. Official service/desktop targets always supply atomic CAS.
    if(target.getItem(key)!==expected)return false;target.setItem(key,value);return target.getItem(key)===value;
  };
  // Ordinary settings do not need the service's entire drawing library. This
  // is the common startup path after installing the disk-backed cache.
  if(options.keys&&!options.keys.some(key=>isDiagramPreference(key)&&source.getItem(key)!==null)){
    let copiedValues=0;
    for(const key of options.keys){const value=source.getItem(key);if(value!==null&&await compare(key,null,value))copiedValues++;}
    return {importedDocuments:0,importedFolders:0,copiedValues,indexChanged:false};
  }
  // Keep the drawing reader, thumbnails and geometry off the shell's startup
  // path. With no list of keys the full validation path remains mandatory.
  const {migrateBrowserDrawings}=await import('./browserDrawingMigration');
  return migrateBrowserDrawings(source,target,options,compare);
}
