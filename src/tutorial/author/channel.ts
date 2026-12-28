import {validateRunReply} from './runView';
import {checkRecordingReply} from './recording';
import {parseStepWork} from '../workFrames';
import {parsePickResult} from './pickResult';
import {sameView,type View} from './draft';

export interface Lease {session:string;owner:string;generation:number;seq:number;online:boolean;offer?:string}
export interface SurfaceInfo {key:string;view:View;revision:string;capabilities:string[]}
export type Operation='surfaces'|'pick'|'inspect'|'preview'|'debug'|'learn'|'runtime'|'stop'|'legacy'|'record';
export type Data=Record<string,unknown>;
export interface Packet extends Lease {version:1;kind:Operation;seq:number;requestId:string;draftId:string;revision:number;payload:Data}
export interface Reply extends Omit<Packet,'payload'> {result?:unknown;error?:string}
type Native=Window&{__origamiAuthorRole?:string;__TAURI_INTERNALS__?:{invoke:<T>(name:string,args:Data)=>Promise<T>}};
export const isAuthor=()=>(window as Native).__origamiAuthorRole==='author';
export function native<T>(action:string,input:Data={}):Promise<T>{
  const api=(window as Native).__TAURI_INTERNALS__;
  if(!api)return Promise.reject(Error('此视图没有桌面作者连接'));
  return api.invoke('desktop_author',{action,input});
}
export type Service=(kind:Operation,input:Data,signal:AbortSignal,scope:{draftId:string;revision:number;owner?:string;generation?:number;session?:string})=>Promise<unknown>;
export interface AuthorClient {
  status:()=>Promise<Lease>;
  request:(kind:Operation,input:Data,draftId:string,revision:number,signal:AbortSignal)=>Promise<unknown>;
  focus:()=>Promise<unknown>;
  disconnect:()=>Promise<unknown>;
  accept:(offer:string)=>Promise<unknown>;
  close:()=>Promise<unknown>;
}
export function validateResult(kind:Operation,value:unknown,input:Data){
  const fail=()=>{throw Error('工作台回执的数据格式不符');};
  if(kind==='surfaces'){
    if(!Array.isArray(value)||value.length>512||value.some(v=>!v||typeof v.key!=='string'||typeof v.revision!=='string'||!v.view||!['workspaceId','documentRef','viewportId'].every(k=>typeof v.view[k]==='string')||!Array.isArray(v.capabilities)||!v.capabilities.every((c:unknown)=>typeof c==='string')))fail();
  }else if(kind==='pick'){
    const row=parsePickResult(value);
    const stamp=value as {protocol?:string;scope?:View;sourceRevision?:string;routeKey?:string;pickedRevision?:string};const parts=JSON.parse(String(input.key));
    const destination:View={workspaceId:parts[0],documentRef:parts[1],viewportId:parts[2]};
    if(stamp.routeKey){
      const route=Array.isArray(input.routes)&&input.routes.find(r=>r.key===stamp.routeKey&&r.revision===stamp.pickedRevision);
      if(!route||input.targetId||input.intent!=='bind'||!destination.viewportId.endsWith('-window'))fail();
      const [area,doc,view]=JSON.parse(stamp.routeKey);if(area!==destination.workspaceId||doc!==destination.documentRef)fail();destination.viewportId=view;
    }
    if(input.protocol==='semantic-v2'&&(stamp.protocol!=='semantic-v2'||stamp.sourceRevision!==input.surfaceRevision||!stamp.scope||!sameView(stamp.scope,destination)))fail();
    if(row.rows.some(p=>!sameView(p.ref,destination)))fail();
    if(input.intent==='guide-point'){
      const ref=row.rows[0].ref,points=ref.locator.points;
      if(row.rows.length!==1||ref.kind!=='region'||ref.locator.shape!=='guide-point'||
        !Array.isArray(points)||points.length!==1||!Array.isArray(points[0])||points[0].length!==2||
        !points[0].every(n=>typeof n==='number'&&Number.isFinite(n)))fail();
    }
  }else if(kind==='record'){
    checkRecordingReply(value,input);
  }else if(kind==='inspect'){
    const v=value as {hash?:string;workspace?:string;document?:string;viewports?:string[]};if(!v||!(/^[0-9a-f]{64}$/).test(String(v.hash))||!['diagram','edit'].includes(String(v.workspace))||typeof v.document!=='string'||!Array.isArray(v.viewports))fail();
    if(input.captureWork===true){
      const [workspace,document,viewport]=JSON.parse(String(input.key));
      const frame=parseStepWork({before:(v as {frame?:unknown}).frame},workspace).before;
      if(v.workspace!==workspace||v.document!==document||v.viewports?.length!==1||v.viewports[0]!==viewport||v.hash!==frame.project)fail();
    }
  }else if(kind==='runtime'){validateRunReply(value,input);}
  else if(value!==true)fail();return value;
}
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
let latest:Promise<unknown>=Promise.resolve(),queued=0;
export const desktopClient:AuthorClient={
  status:()=>native('status'),focus:()=>native('focus-owner'),disconnect:()=>native('disconnect'),accept:offer=>native('accept',{offer}),close:()=>native('close'),
  request(kind,payload,draftId,revision,signal){
    if(queued>=4)return Promise.reject(Error('工作台正忙，请稍后再试'));queued++;const result=latest.then(async()=>{
    signal.throwIfAborted();
    const lease=await native<Lease>('status');
    if(!lease.online)throw Error('工作台已断开');
    const {session,owner,generation}=lease,requestId=crypto.randomUUID(),seq=lease.seq+1;
    const ticket={version:1,session,owner,generation,seq,requestId,draftId,revision,kind};
    signal.throwIfAborted();await native('request',{...ticket,payload});
    try{
      const end=Date.now()+(kind==='pick'?180000:45000);
      while(!signal.aborted&&Date.now()<end){
        const result=await native<{packets:Reply[];online:boolean}>('poll',ticket);
        if(!result.online)throw Error('工作台已断开');
        const ack=result.packets.find(p=>Object.entries(ticket).every(([k,v])=>p[k as keyof Reply]===v));
        if(ack){if(ack.error)throw Error(ack.error);return validateResult(kind,ack.result,payload);}
        await wait(80);
      }
      throw Error(signal.aborted?'已取消请求':'工作台响应超时');
    }finally{await native('cancel',ticket).catch(()=>{});}
    });latest=result.catch(()=>{});return result.finally(()=>{queued--;});
  }
};
export function serveNative(session:string,service:Service,lost:(closed:boolean)=>void){
  let connected=false,disposed=false,running=false,active:AbortController|undefined,id='',generation=0;
  const tick=async()=>{
    if(disposed||running)return;running=true;
    try{
      const lease=await native<Lease>('status');
      if(disposed)return;if(lease.session!==session){lost(true);return;}
      const mail=await native<{packets:Packet[];pending:string|null}>('poll',{...lease,version:1});
      if(disposed)return;
      if(connected&&generation!==lease.generation){active?.abort();lost(false);}connected=true;generation=lease.generation;
      if(active&&(id!==mail.pending||lease.generation!==generation))active.abort();
      for(const packet of mail.packets){
        const {payload,...ticket}=packet;const controller=new AbortController();active=controller;id=packet.requestId;generation=lease.generation;
        void service(packet.kind,payload,controller.signal,packet).then(result=>native('reply',{...ticket,result}),err=>native('reply',{...ticket,error:String(err)})).catch(()=>{}).finally(()=>{if(active===controller)active=undefined;});
      }
    }catch(e){if(disposed)return;active?.abort();const closed=String(e).includes('已离线');if(connected||closed){connected=false;lost(closed);}}finally{running=false;}
  };
  const timer=setInterval(()=>void tick(),130);void tick();
  return ()=>{disposed=true;clearInterval(timer);active?.abort();};
}
