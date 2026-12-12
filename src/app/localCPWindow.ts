import {useCallback,useEffect,useRef} from 'react';
import type {Doc} from '../core/types';
import {launchWorkspaceFile,type LocalCPReturnTarget} from './workspaceFileWindow';
import type {DesktopDocumentSnapshot} from '../desktop';

const channelName=(target:LocalCPReturnTarget)=>`local-cp:${target.origin}:${target.session}`;

/** The parent keeps the crop and source revision in the apply closure. The
 * child's immutable document identity is also its retry key (e.g. lost ACK). */
export function listenLocalCP(target:LocalCPReturnTarget,apply:(doc:Doc)=>void){
  const channel=new BroadcastChannel(channelName(target));
  let committed:string|undefined;
  channel.onmessage=({data})=>{
    if(data?.type!=='apply'||typeof data.request!=='string'||!data.request)return;
    const response={type:'result',request:data.request};
    try{
      if(committed!==data.request){
        if(committed)throw Error('这次局部修改已经应用，请从原工程重新框选。');
        apply(data.doc);
        committed=data.request;
      }
      channel.postMessage(response);
    }catch(error){
      channel.postMessage({...response,error:error instanceof Error?error.message:String(error)});
    }
  };
  return ()=>channel.close();
}

export function useOpenLocalCPWindow(){
  const sessions=useRef(new Set<()=>void>());
  useEffect(()=>()=>{for(const end of sessions.current)end();},[]);
  return useCallback(async(doc:Doc,apply:(edited:Doc)=>void)=>{
    const service=window.desktop?.documents,origin=window.desktop?.documentId;
    if(!origin||!service)throw Error('请在桌面折痕编辑器中打开局部 CP。');
    const returnTarget={origin,session:crypto.randomUUID()};
    const stop=listenLocalCP(returnTarget,apply);
    let unsubscribe:(()=>void)|undefined;
    const end=()=>{stop();unsubscribe?.();sessions.current.delete(end);};
    sessions.current.add(end);
    try{
      const {id}=await launchWorkspaceFile('edit',{kind:'local-cp',doc,returnTarget});
      if(!sessions.current.has(end))return;
      let revision=-1,seen=false;
      const observe=(snapshot:DesktopDocumentSnapshot,initial=false)=>{
        if(snapshot.revision<revision)return;
        revision=snapshot.revision;
        if(snapshot.documents.some(item=>item.id===id))seen=true;
        else if(initial||seen)end();
      };
      unsubscribe=service.subscribe(observe);
      // Catch a close before subscription. An unavailable cleanup snapshot
      // must not break the return channel of an already opened child.
      void service.list().then(latest=>observe(latest,true)).catch(()=>{});
    }catch(error){end();throw error;}
  },[]);
}

const requests=new WeakMap<Doc,string>();
export async function applyLocalCPWindow(target:LocalCPReturnTarget,doc:Doc){
  const service=window.desktop?.documents;
  if(!service||(await service.list()).documents.every(item=>item.id!==target.origin)){
    throw Error('来源折痕窗口已关闭，局部修改仍在此窗口。');
  }
  let request=requests.get(doc);
  if(!request){request=crypto.randomUUID();requests.set(doc,request);}
  const channel=new BroadcastChannel(channelName(target));
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    await new Promise<void>((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('尚未收到来源窗口的应用确认，请重试。')),15000);
      channel.onmessage=({data})=>{
        if(data?.type!=='result'||data.request!==request)return;
        if('error' in data)reject(Error(data.error||'局部修改未能应用。'));else resolve();
      };
      channel.postMessage({type:'apply',request,doc});
    });
  }finally{clearTimeout(timer);channel.close();}
}

export async function closeLocalCPWindow(documentId:string,target:LocalCPReturnTarget){
  const service=window.desktop?.documents;
  if(!service||window.desktop?.documentId!==documentId)throw Error('当前局部编辑窗口无效。');
  await service.returnLocalCP(target.origin);
}
