import {storageSessionToken} from './api';
import {DiagramLibraryConflictError,DIAGRAM_LIBRARY_KEY,type DiagramLibraryIndex,type DiagramLibraryBackgroundRequest,type DiagramLibraryBackgroundResult} from './diagramLibrary';
import {WEB_APP} from './webRuntime';
import {getDiagramProjectSaveBlob,getDiagramIndexedSaveBlob} from './diagramProjectTransport';
import {currentDocumentOwner} from './documentRequestScope';
import {hasIndexedDiagramData,writeIndexedDiagram} from './diagramIndexedFile';

export type DiagramLibrarySaveTransport=DiagramLibraryBackgroundRequest|(
  Omit<Extract<DiagramLibraryBackgroundRequest,{project:unknown}>,'project'>&({projectBlob:Blob;indexedBlob?:Blob}|{indexedBlob:Blob;projectBlob?:Blob}));
export interface DiagramLibrarySaveRequest {id:number;request:DiagramLibrarySaveTransport;url:string;token:string;documentId?:string;webPreferences?:[string,string][]}
export type DiagramLibrarySaveReply={id:number;type:'result';result:DiagramLibraryBackgroundResult;webUpdates?:[string,string][]}|{id:number;type:'error';message:string;conflict?:boolean};

/** The worker owns the expensive validator and synchronous disk bridge. The
 * main thread receives only a small receipt, never a second parsed project. */
export function createDiagramLibrarySaveClient(factory:()=>Worker=()=>new Worker(new URL('../workers/diagramLibrarySave.worker.ts',import.meta.url),{type:'module'})){
  let worker:Worker|undefined,serial=0,closing=false,generation=0;
  const webBaselines=new Map<number,[string,string][]>();
  const pending=new Map<number,{resolve:(result:DiagramLibraryBackgroundResult)=>void;reject:(error:Error)=>void}>(),idle:(()=>void)[]=[];
  const finish=()=>{if(!pending.size){
    // A completed full save can leave a large validator/cache heap behind.
    // The committed receipt is all we need; start a fresh worker for the next
    // batch, but never terminate one while another queued save still owns it.
    worker?.terminate();worker=undefined;
    for(const resolve of idle.splice(0))resolve();
  }};
  const fail=(error:Error)=>{worker?.terminate();worker=undefined;for(const request of pending.values())request.reject(error);pending.clear();webBaselines.clear();finish();};
  const save=async(request:DiagramLibraryBackgroundRequest):Promise<DiagramLibraryBackgroundResult>=>{
    if(closing)return Promise.reject(new Error('绘图保存服务正在关闭，当前内容尚未提交。'));
    const startedGeneration=generation;
    const browser=WEB_APP?await import('./browserStorage'):undefined;
    if(browser)await browser.flushBrowserPreferences();
    if(closing||generation!==startedGeneration)throw new Error('绘图保存服务已关闭，当前内容尚未提交。');
    let keys:string[]|undefined;
    if(browser&&'patch' in request){
      const raw=browser.browserPreferences.getItem(DIAGRAM_LIBRARY_KEY);
      const entry=raw?(JSON.parse(raw) as DiagramLibraryIndex).documents.find(doc=>doc.id===request.settings.id):undefined;
      keys=[DIAGRAM_LIBRARY_KEY,...(entry?.recoveryKey?[entry.recoveryKey]:[]),...(entry?.spareKeys??[])];
    }
    const webPreferences=browser?.browserPreferenceSnapshot(keys);
    const projectBlob='project' in request?getDiagramProjectSaveBlob(request.project):undefined;
    let indexedBlob='project' in request?getDiagramIndexedSaveBlob(request.project):undefined;
    if(!indexedBlob&&!projectBlob&&'project' in request&&hasIndexedDiagramData(request.project)){
      indexedBlob=await writeIndexedDiagram(request.project);
      if(closing||generation!==startedGeneration)throw new Error('绘图保存服务已关闭，当前内容尚未提交。');
    }
    const id=++serial;
    return new Promise((resolve,reject)=>{
      pending.set(id,{resolve,reject});
      try{
        if(!worker){
          const created=factory();worker=created;
          created.onmessage=async(event:MessageEvent<DiagramLibrarySaveReply>)=>{
            if(worker!==created)return;
            const reply=event.data,job=pending.get(reply?.id);if(!job)return;
            if(reply.type==='result'&&reply.result){
              try{if(WEB_APP){const storage=await import('./browserStorage');const baseline=webBaselines.get(reply.id);if(!baseline||!reply.webUpdates)throw Error('浏览器绘图保存缺少提交记录。');await storage.commitBrowserPreferences(baseline,reply.webUpdates);}pending.delete(reply.id);webBaselines.delete(reply.id);job.resolve(reply.result);finish();}
              catch(error){pending.delete(reply.id);webBaselines.delete(reply.id);job.reject(error instanceof Error?error:new Error(String(error)));finish();}
            }
            else if(reply.type==='error'&&typeof reply.message==='string'){pending.delete(reply.id);webBaselines.delete(reply.id);job.reject(reply.conflict?new DiagramLibraryConflictError():new Error(reply.message));finish();}
            else fail(new Error('后台绘图保存返回了无效消息。'));
          };
          created.onerror=event=>{if(worker===created)fail(new Error('后台绘图保存线程异常：'+event.message));};
          created.onmessageerror=()=>{if(worker===created)fail(new Error('后台绘图保存消息传输失败。'));};
        }
        const token=storageSessionToken();if(!token)throw new Error('本地存储尚未连接，未提交绘图。');
        if(webPreferences)webBaselines.set(id,webPreferences);
        // Exact imported blobs or newly packed edited blocks avoid cloning a
        // whole geometry bank. The worker validates either transport equally.
        let transport:DiagramLibrarySaveTransport=request;
        if('project' in request){const {project:_,...rest}=request;if(indexedBlob)transport={...rest,indexedBlob};else if(projectBlob)transport={...rest,projectBlob};}
        const documentId=currentDocumentOwner();
        worker.postMessage({id,request:transport,url:new URL('/api/storage/preferences',location.href).href,token,webPreferences,...(documentId?{documentId}:{})} satisfies DiagramLibrarySaveRequest);
      }catch(error){pending.delete(id);webBaselines.delete(id);reject(error instanceof Error?error:new Error(String(error)));finish();}
    });
  };
  return {save,async dispose(){generation++;closing=true;if(pending.size)await new Promise<void>(resolve=>idle.push(resolve));worker?.terminate();worker=undefined;closing=false;}};
}
