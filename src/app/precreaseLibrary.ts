import {preferenceStorage,type Preferences} from './preferenceStorage';
import {validatePrecreaseProject,type PrecreaseProject} from './precrease';
export interface PrecreaseRecord {project:PrecreaseProject;revision:number;updated:string}
export const PRECREASE_LIBRARY_KEY='zhezhi.precrease-library.v1';
function bank(text:string|null):PrecreaseRecord[]{
 if(text===null)return [];
 const value=JSON.parse(text),ids=new Set<string>();
 if(value?.version!==1||!Array.isArray(value.entries))throw Error('预折方案库格式无效，原数据已保留。');
 for(const entry of value.entries){
  const p=validatePrecreaseProject(entry.project);
  if(ids.has(p.id)||!Number.isSafeInteger(entry.revision)||entry.revision<1||typeof entry.updated!=='string')throw Error('预折方案库记录无效，原数据已保留。');
  ids.add(p.id);
 }
 return value.entries;
}
/** Use the host's managed disk records, independent of localhost ports. CAS
 * merges unrelated plans and refuses stale writes to the same plan. */
export class PrecreaseLibrary {
 private revisions=new Map<string,number>();private queue:Promise<void>=Promise.resolve();
 constructor(private storage:Preferences=preferenceStorage){}
 private async text(){return this.storage.getItemAsync?this.storage.getItemAsync(PRECREASE_LIBRARY_KEY):this.storage.getItem(PRECREASE_LIBRARY_KEY);}
 async list(){return bank(await this.text()).map(v=>({id:v.project.id,name:v.project.name,updated:v.updated})).sort((a,b)=>b.updated.localeCompare(a.updated));}
 async read(id:string){await this.queue;const v=bank(await this.text()).find(v=>v.project.id===id);if(!v)throw Error('预折方案已不存在。');this.revisions.set(id,v.revision);return v.project;}
 async write(project:PrecreaseProject):Promise<void>{
  const snapshot=structuredClone(validatePrecreaseProject(project));
  const next=this.queue.then(async()=>{
   for(let attempt=0;attempt<4;attempt++){
    const text=await this.text(),entries=bank(text),current=entries.find(v=>v.project.id===snapshot.id);
    if((current?.revision??0)!==(this.revisions.get(snapshot.id)??0))throw Error('预折方案已被其他窗口更新。请另存工程文件，避免覆盖其他修改。');
    if(current&&JSON.stringify(current.project)===JSON.stringify(snapshot))return;
    const revision=(current?.revision??0)+1,value=JSON.stringify({version:1,entries:[...entries.filter(v=>v.project.id!==snapshot.id),{project:snapshot,revision,updated:new Date().toISOString()}]});
    const committed=this.storage.compareAndSetAsync?await this.storage.compareAndSetAsync(PRECREASE_LIBRARY_KEY,text,value):this.storage.compareAndSet?.(PRECREASE_LIBRARY_KEY,text,value);
    if(committed){this.revisions.set(snapshot.id,revision);return;}
   }
   throw Error('预折方案库正在被其他窗口更新，请重试；当前内容仍保留。');
  });
  this.queue=next.catch(()=>{});return next;
 }
 async settle(){await this.queue;}
}
