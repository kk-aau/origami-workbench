import {preferenceStorage} from './preferenceStorage';
import type {HydrangeaJoin} from './hydrangeaJoinTypes';

export type JoinReturn=Pick<HydrangeaJoin,'id'|'revision'|'updated'>;
type Port=Pick<typeof preferenceStorage,'getItemAsync'|'compareAndSetAsync'>;
const joinKey='zhezhi.hydrangea-join-return.v1';
const gardenKey='zhezhi.hydrangea-garden-return.v1';

// Opening a crease copy may replace the entire workspace WebView. Leave a
// one-use bookmark only, never the source CP, a mutable draft or a file path.
async function openCopy(key:string,record:JoinReturn,open:()=>Promise<void>,port:Port){
  const {id,revision,updated}=record;
  const mark=JSON.stringify({id,revision,updated,ticket:crypto.randomUUID()});
  const previous=await port.getItemAsync(key);
  if(!await port.compareAndSetAsync(key,previous,mark))throw Error('其他窗口已切换'+(key===gardenKey?'花阵':'连接')+'，请重试。');
  try{await open();}
  catch(e){
    await port.compareAndSetAsync(key,mark,previous??'').catch(()=>false);
    throw e;
  }
}

async function takeReturn(key:string,port:Port):Promise<JoinReturn|undefined>{
  const mark=await port.getItemAsync(key);
  if(!mark)return;
  if(!await port.compareAndSetAsync(key,mark,''))return;
  let entry:Partial<JoinReturn>|null;
  try{entry=JSON.parse(mark);}catch{return;}
  if(!entry||typeof entry.id!=='string'||typeof entry.updated!=='string'||typeof entry.revision!=='number'||!Number.isSafeInteger(entry.revision))return;
  return {id:entry.id,updated:entry.updated,revision:entry.revision};
}

export const openJoinCopy=(record:JoinReturn,open:()=>Promise<void>,port:Port=preferenceStorage)=>openCopy(joinKey,record,open,port);
export const takeJoinReturn=(port:Port=preferenceStorage)=>takeReturn(joinKey,port);
export const openGardenCopy=(record:JoinReturn,open:()=>Promise<void>,port:Port=preferenceStorage)=>openCopy(gardenKey,record,open,port);
export const takeGardenReturn=(port:Port=preferenceStorage)=>takeReturn(gardenKey,port);
