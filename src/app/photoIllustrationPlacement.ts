import type {RefObject} from 'react';
import type {DiagramWorkspaceHandle} from '../components/DiagramWorkspace';
import type {PreparedDiagramImage} from './diagramImageImport';

export type PhotoStepList={projectKey:string;activeId:string;steps:{id:string;label:string}[]};
export type PhotoDestination={id:string;title:string};
type DiagramRef=RefObject<DiagramWorkspaceHandle|null>;
type Selection={projectKey:string;stepId:string;image:PreparedDiagramImage};
type Message={type:'read';id:string}|{type:'insert';id:string;selection:Selection};
type Reply={type:'reply';id:string;steps?:PhotoStepList;error?:string};
const channelName=(id:string)=>'zhezhi-photo-steps:'+id;

export function servePhotoIllustrationSteps(id:string,diagram:DiagramRef){
  const channel=new BroadcastChannel(channelName(id));
  channel.onmessage=async({data}:{data:Message})=>{
    if(!data||typeof data.id!=='string'||(data.type!=='read'&&data.type!=='insert'))return;
    const reply:Reply={type:'reply',id:data.id};
    try{
      const handle=diagram.current, steps=handle?.photoIllustrationSteps();
      if(!handle||!steps)throw Error('所选折序工程当前不可编辑。');
      if(data.type==='read')reply.steps=steps;
      else {
        const {projectKey,stepId,image}=data.selection;
        await handle.insertPhotoIllustration(image,projectKey,stepId);
      }
    }catch(error){reply.error=error instanceof Error?error.message:String(error);}
    channel.postMessage(reply);
  };
  return ()=>channel.close();
}

async function request(id:string,message:Message):Promise<Reply>{
  const channel=new BroadcastChannel(channelName(id));
  let timer:ReturnType<typeof setTimeout>|undefined;
  let unsubscribe:(()=>void)|undefined;
  try{
    return await new Promise<Reply>((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error(message.type==='read'?'折序窗口未响应，请重新选择工程。':'未收到插入确认，请先查看目标步骤。')),15000);
      unsubscribe=window.desktop?.documents?.subscribe(snapshot=>{
        if(!snapshot.documents.some(d=>d.id===id))reject(Error('目标折序窗口已关闭。'));
      });
      channel.onmessage=({data}:{data:Reply})=>{
        if(data?.type!=='reply'||data.id!==message.id)return;
        if(data.error)reject(Error(data.error));else resolve(data);
      };
      channel.postMessage(message);
    });
  }finally{clearTimeout(timer);unsubscribe?.();channel.close();}
}

export async function photoDestinations(diagram:DiagramRef):Promise<PhotoDestination[]>{
  const desktop=window.desktop,steps=diagram.current?.photoIllustrationSteps();
  if(!desktop?.documentId||!desktop.documents)return steps?[{id:'local',title:steps.name}]:[];
  const snapshot=await desktop.documents.list();
  return snapshot.documents.filter(d=>d.workspace==='diagram'&&d.ready&&!d.home&&(d.id!==desktop.documentId||steps))
    .map(d=>({id:d.id,title:d.title})).sort((a,b)=>Number(b.id===desktop.documentId)-Number(a.id===desktop.documentId));
}

export async function photoSteps(id:string,diagram:DiagramRef):Promise<PhotoStepList>{
  const steps=id==='local'||id===window.desktop?.documentId?diagram.current?.photoIllustrationSteps()
    :(await request(id,{type:'read',id:crypto.randomUUID()})).steps;
  if(!steps)throw Error('请先打开要插入的折序工程。');
  return steps;
}

export async function placePhoto(id:string,diagram:DiagramRef,selection:Selection){
  if(id==='local'||id===window.desktop?.documentId){
    if(!diagram.current)throw Error('目标折序工程已关闭。');
    await diagram.current.insertPhotoIllustration(selection.image,selection.projectKey,selection.stepId);
  }else await request(id,{type:'insert',id:crypto.randomUUID(),selection});
}
