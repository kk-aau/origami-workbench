import {prepareParsedDiagramProject,prepareParsedDiagramProjectProgressively,prepareRestoredFlatSnapshots,validateDiagramProject,type DiagramProject} from '../app/diagramProject';
import {openDiagramContactCache} from '../app/diagramOpenContacts';
import {normalizeImportedDiagramCP} from '../app/diagramCP';
import {withDiagramOpenMemo,withDiagramOpenMemoAsync} from '../core/diagramOpenMemo';
import {openDiagramPoseRestoreCache} from '../app/diagramPoseRestoreCache';
import {drawingSVG} from '../app/diagramDrawing';
import {defaultDiagramLineDefaults} from '../app/diagramLineStyles';
import {encodePreparedCaptionEdits,encodePreparedDiagramFile,inspectPreparedDiagram,prepareDiagramFileContent} from '../app/diagramPreparedFile';
import {prepareExistingCreases} from '../app/diagramProjectPreparation';
import type {DiagramProjectImportReply,DiagramProjectImportRequest,DiagramOpenTiming} from '../app/diagramProjectImportTask';
import {artworkTransferChunks} from '../app/artworkImportTransfer';
import {createDiagramProjectSaveBlob} from '../app/diagramProjectTransport';
import {diagramFileName} from '../app/diagramFileName';
import {isIndexedDiagramFile,readIndexedDiagram,writeIndexedDiagram,sameIndexedDiagramContent} from '../app/diagramIndexedFile';
import {restoreSavedDiagramSnapshot} from '../app/diagramSavedSnapshot';
import {createDiagramSnapshotValidation} from '../app/diagramSnapshotValidation';

const reply=(value:DiagramProjectImportReply)=>self.postMessage(value);
let resumeTransfer:(()=>void)|undefined,started=false;
const isAcknowledgement=(value:DiagramProjectImportRequest):value is {type:'continue-diagram'}=>'type' in value&&value.type==='continue-diagram';
async function publish(project:DiagramProject,mark:(stage:string)=>void,timings:DiagramOpenTiming[],fileName?:string,archive?:unknown,restored=false,largeInput=false):Promise<void>{
  const storedName=project.name,name=fileName&&diagramFileName(fileName);
  if(name&&storedName!==name)project={...project,name};
  const send=async(value:DiagramProjectImportReply)=>{const acknowledged=new Promise<void>(resolve=>{resumeTransfer=resolve;});reply(value);await acknowledged;};
  // Blob cloning shares immutable bytes. The UI forwards them to its save
  // Worker without another large geometry walk or a main-thread stringify.
  // Large input already selects the indexed transport. Do not allocate an
  // entire JSON copy merely to discover that it exceeds this threshold.
  const saveBlob=largeInput?undefined:createDiagramProjectSaveBlob(project);mark('准备入库数据');
  if(!saveBlob||saveBlob.size>4*1024*1024){
    const file=await writeIndexedDiagram(project,archive);mark('建立分块目录');
    reply({type:'diagram-indexed',file,portable:!restored&&archive!==undefined,restored,timings,...(project.name!==storedName?{storedName}:{})});return;
  }
  await send({type:'diagram-begin',saveBlob});
  let chunks=0;
  for(const operations of artworkTransferChunks(project))await send({type:'diagram-chunk',index:chunks++,operations});
  mark('分批传输到画布');reply({type:'diagram-complete',chunks,timings,...(project.name!==storedName?{storedName}:{})});
}
self.onmessage=async(event:MessageEvent<DiagramProjectImportRequest>)=>{
  if(isAcknowledgement(event.data)){const resume=resumeTransfer;resumeTransfer=undefined;resume?.();return;}
  try{
    if(started)throw Error('当前折序工程尚未接收完成。');started=true;
    if('edits' in event.data){
      reply({type:'progress',message:'正在校验可复用的工程数据…'});
      const raw=await event.data.source.text(),receipt=await openDiagramContactCache(raw,false);
      const text=receipt?.prepared?await encodePreparedCaptionEdits(raw,event.data.edits):undefined;
      if(!text){self.postMessage({type:'needs-full-export'});return;}
      const cache=await openDiagramContactCache(text,false);
      await cache?.markPrepared();
      self.postMessage({type:'diagram-file',blob:new Blob([text],{type:'application/json'}),reused:true});return;
    }
    if('project' in event.data||'source' in event.data){
      reply({type:'progress',message:'正在准备工程数据…'});
      // WeakRef targets live until the end of a JS job. A synchronous bulk
      // validator must use only the bounded strong LRU, otherwise touching all
      // fields would pin the entire old geometry bank until preparation ends.
      const known=event.data.snapshot?createDiagramSnapshotValidation():undefined;
      const source='project' in event.data?undefined:await readIndexedDiagram(event.data.source,false,false,false,known?{chunks:new Set(event.data.validatedChunks??[]),remember:known.remember}:undefined);
      const project='project' in event.data?event.data.project:source!.project;
      if(event.data.indexed){
        if(event.data.snapshot){
          reply({type:'progress',message:'正在校验已更新的步骤数据…'});
          // Save the current authored result. Do not reconstruct the entire
          // chronological fold chain merely because a caption/block changed.
          const snapshot=withDiagramOpenMemo(()=>restoreSavedDiagramSnapshot(project,known));
          // An unfinished but structurally valid drawing can still be saved.
          // Do not label missing spatial/depth results as ready; its next open
          // retains the existing recovery path, rather than solving at save.
          const blob='source' in event.data&&!snapshot?.repairedPaperStates
            ?event.data.source
            :await writeIndexedDiagram(snapshot?.repairedPaperStates?snapshot.project:project,source?.archive());
          const restored=!!snapshot&&!snapshot.pendingSpatialLayers;
          if(restored)await (await openDiagramContactCache(blob,false))?.markRestored();
          self.postMessage({type:'diagram-file',blob,restored});return;
        }
        if('restored' in event.data&&event.data.restored){
          // This is an unchanged authored snapshot, not a new solver result.
          // Do not mint a prepared/native computation receipt for a copy.
          validateDiagramProject(project);
          const blob=await writeIndexedDiagram(project,source!.archive());
          await (await openDiagramContactCache(blob,false))?.markRestored();
          self.postMessage({type:'diagram-file',blob,restored:true});return;
        }
        if('prepared' in event.data&&event.data.prepared){
          validateDiagramProject(project);
          const blob=await writeIndexedDiagram(project,source!.archive());
          await (await openDiagramContactCache(blob,false))?.markPrepared();
          self.postMessage({type:'diagram-file',blob,reused:true});return;
        }
        const {ready,archive,failed}=prepareDiagramFileContent(project,message=>reply({type:'progress',message}),true);
        reply({type:'progress',message:'正在压缩步骤并建立文件索引…'});
        const blob=await writeIndexedDiagram(ready,archive??{version:1,groups:[]});
        if(!failed.size)await (await openDiagramContactCache(blob,false))?.markPrepared();
        self.postMessage({type:'diagram-file',blob});return;
      }
      const {text,complete}=await encodePreparedDiagramFile(project,message=>reply({type:'progress',message}),true);
      if(complete){
        const cache=await openDiagramContactCache(text,false);
        await cache?.markPrepared();
      }
      self.postMessage({type:'diagram-file',blob:new Blob([text],{type:'application/json'})});
      return;
    }
    const timings:DiagramOpenTiming[]=[];let last=performance.now();
    const mark=(stage:string,count?:number)=>{const now=performance.now();timings.push({stage,durationMs:Math.round(now-last),...(count===undefined?{}:{count})});last=now;};
    reply({type:'progress',message:'正在读取工程…'});
    const stored='storedText' in event.data;
    const largeInput=(stored?event.data.storedText.length:event.data.size)>4*1024*1024;
    const indexed=!stored&&await isIndexedDiagramFile(event.data);
    const indexedFile=indexed?await readIndexedDiagram(event.data as File,false,false):undefined;
    let indexedReceipt:Awaited<ReturnType<typeof openDiagramContactCache>>;
    if(indexedFile){
      mark('读取分块目录');
      indexedReceipt=await openDiagramContactCache(event.data as File,false);
      mark('验证分块文件收据');
      if(indexedReceipt?.prepared||indexedReceipt?.restored){
        const project=indexedFile.project,storedName=project.name,name=diagramFileName((event.data as File).name);
        if(name)project.name=name;
        // Naming a file does not change its geometry. Repack only the small
        // directory; unchanged compressed fields are forwarded byte-for-byte.
        const file=await writeIndexedDiagram(project,indexedFile.archive());mark('恢复分块工程目录');
        reply({type:'diagram-indexed',file,portable:indexedReceipt.prepared,restored:!indexedReceipt.prepared&&indexedReceipt.restored,timings,...(project.name!==storedName?{storedName}:{})});return;
      }
      // A foreign indexed file still passes the complete snapshot validator.
      // Traverse its bounded lazy fields directly instead of expanding all
      // fields into one JSON string and parsing a second geometry bank.
      const snapshot=withDiagramOpenMemo(()=>restoreSavedDiagramSnapshot(indexedFile.project));
      if(snapshot){
        mark('校验并恢复分块图示');
        // A receipt skips restoration on the next open. Only issue it for
        // bytes whose saved paper states already match the restored project.
        if(!snapshot.pendingSpatialLayers&&!snapshot.repairedPaperStates)await indexedReceipt?.markRestored();
        await publish(snapshot.project,mark,timings,(event.data as File).name,snapshot.pendingSpatialLayers?undefined:indexedFile.archive(),!snapshot.pendingSpatialLayers,true);return;
      }
    }
    // A foreign file or changed computation build must pass the same complete
    // validator. Container metadata is never itself evidence of valid layers.
    let raw=indexedFile?JSON.stringify({...indexedFile.project,spatialContactSolutions:indexedFile.archive()}):stored?event.data.storedText:await event.data.text();
    mark('读取工程文本');
    reply({type:'progress',message:'正在解析和校验工程…'});
    const fileName=stored?undefined:event.data.name;
    const decode=():unknown=>{
      let record;
      try{record=JSON.parse(raw);}catch{throw Error('折序工程不是有效 JSON。');}
      mark('解析 JSON');
      if(!stored)return record;
      if(!record||record.format!=='zhezhi-diagram-library-document'||record.version!==1||!record.project||record.thumbnail!==null&&(typeof record.thumbnail!=='string'||record.thumbnail.length>120_000))throw Error('绘图内容格式损坏。');
      return record.project;
    };
    const cache=await openDiagramContactCache(raw,stored);
    mark('查找本机缓存');
    const stage=(name:string,count?:number)=>mark(name==='validate'?'校验工程及几何':'恢复姿态和纸层',count);
    let decoded=decode();
    const file=inspectPreparedDiagram(decoded);
    if(cache?.restored){
      const {spatialContactSolutions:archive,...body}=decoded as DiagramProject&{spatialContactSolutions?:unknown};
      mark('恢复已校验的保存图示');raw='';
      await publish(body,mark,timings,fileName,archive,true,largeInput);return;
    }
    if(file?.complete&&cache?.prepared){
      mark('直接恢复已保存的步骤、纸层和折痕');
      await publish(file.project,mark,timings,fileName,undefined,false,largeInput);
      return;
    }
    reply({type:'progress',message:'正在恢复已保存的图示…'});
    const snapshot=withDiagramOpenMemo(()=>restoreSavedDiagramSnapshot(decoded));
    if(snapshot){
      mark('校验并恢复已保存图示');raw='';
      if(!snapshot.pendingSpatialLayers&&!snapshot.repairedPaperStates)await cache?.markRestored();
      await publish(snapshot.project,mark,timings,fileName,snapshot.pendingSpatialLayers?undefined:snapshot.archive,!snapshot.pendingSpatialLayers,largeInput);return;
    }
    const originalMatches=file?.complete&&cache&&await file.matches(file.project);
    let project:DiagramProject|undefined;
    if(cache?.saved){
      let index=0;
      const saved=cache.saved;
      try{
        const restored=withDiagramOpenMemo(()=>prepareParsedDiagramProject(decoded,()=>{
          if(index>=saved.length)throw Error('缓存记录不完整。');
          return saved[index++];
        },stage));
        if(index===saved.length)project=restored;
      }catch{/* Retry from freshly decoded, unmodified source data. */}
    }
    const reused=!!project;
    if(cache?.saved&&!project)decoded=decode();
    const poseCache=!project?await openDiagramPoseRestoreCache():undefined;
    if(!project)project=await withDiagramOpenMemoAsync(()=>prepareParsedDiagramProjectProgressively(decoded,{
      contacts:cache?compute=>{const contacts=compute();cache.collect(contacts);return contacts;}:undefined,
      restore:poseCache?.restore,onStage:stage,
      onProgress:(completed,total)=>{if(completed===1||completed===total||completed%5===0)reply({type:'progress',message:`正在恢复步骤（${completed} / ${total}）…`});},
      onCurrentStep:(project,step)=>{
        try{
          // Show only the verified paper model. Authored folding overlays and
          // editing remain behind the complete CP/drawing preparation barrier.
          const svg=drawingSVG(step.pose,[],step.title,'',undefined,step.images??[],step.paperVisible!==false,project.basicSettings?.lineDefaults??defaultDiagramLineDefaults(),[],undefined,undefined,undefined,step.canvas?.drawingRotation??0,step.simulationSurface,project.basicSettings?.paperPatterns);
          if(svg.length<=2*1024*1024)reply({type:'preview',stepId:step.id,svg});
        }catch{/* Optional early view must not abort complete import. */}
        mark('优先恢复当前步骤');
      },
    }));
    await poseCache?.flush();
    mark('完成姿态缓存写入');
    if(poseCache){const s=poseCache.stats;timings.push({stage:'姿态缓存命中',durationMs:Math.round(s.readMs),count:s.hits,detail:true},{stage:'姿态实际计算',durationMs:Math.round(s.computeMs),count:s.misses,detail:true},{stage:'并行写入姿态缓存（任务累计）',durationMs:Math.round(s.writeMs),detail:true});}
    reply({type:'progress',message:'正在整理折痕和步骤…'});
    const normalized=normalizeImportedDiagramCP(project).project;mark('整理 CP');
    // A changed CP, a repaired snapshot or different geometry invalidates an
    // authored canvas. Otherwise only unresolved legacy overlays need rebuilding.
    const saved=await file?.matchingDrawings(normalized),failed=new Set<string>();
    const next=withDiagramOpenMemo(()=>prepareExistingCreases(normalized,{saved,failed}));
    mark('恢复画布折痕',saved?.size);
    raw='';
    // Compare the verified output to the actual file body as well. A forged
    // digest alone must never promote edited geometry to a verified receipt.
    if(originalMatches&&file&&cache&&!failed.size&&await file.matches(next))await cache.markPrepared();
    else if(!reused&&!poseCache?.stats.hits)await cache?.write();
    mark('更新本机缓存');
    reply({type:'progress',message:'正在准备工程显示数据…'});
    if(!failed.size){withDiagramOpenMemo(()=>prepareRestoredFlatSnapshots(next));mark('整理平面显示快照');}
    // Reuse only the fully restored in-memory result, after every pose, CP
    // and authored drawing has passed preparation. This evidence comes from
    // the completed import, never a flag in the external file. An empty group
    // archive is valid: it grants no portable solver shortcuts on another PC.
    let verifiedArchive:unknown=!failed.size?{version:1,groups:[]}:undefined;
    if(indexedFile&&!failed.size&&sameIndexedDiagramContent(indexedFile.project,next)){
      await indexedReceipt?.markPrepared();verifiedArchive=indexedFile.archive();mark('认证分块工程');
    }
    await publish(next,mark,timings,fileName,verifiedArchive,false,largeInput);
  }catch(error){reply({type:'error',message:error instanceof Error?error.message:String(error)});}
  finally{started=false;}
};

