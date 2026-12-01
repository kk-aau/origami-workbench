import type {DiagramProject} from './diagramProject';
import {exportDesktopDiagramFile} from './diagramProjectImportTask';

type Prepare=(project:DiagramProject,signal:AbortSignal,progress:(message:string)=>void)=>Promise<Blob>;

/** One current immutable editor snapshot, never a queue of whole projects.
 * Preparing is not a file save: the existing atomic writer still owns commit,
 * file-conflict detection, cancellation and the visible saved indicator. */
export function createDiagramFilePreparation(prepare:Prepare=(project,signal,progress)=>
  exportDesktopDiagramFile(project,undefined,progress,true,{snapshot:true,signal})){
  let job:{project:DiagramProject;controller:AbortController;promise:Promise<Blob>;listeners:Set<(message:string)=>void>}|undefined;
  const invalidate=(project?:DiagramProject)=>{
    if(job&&job.project!==project){job.controller.abort();job=undefined;}
  };
  return {
    invalidate,
    prepare(project:DiagramProject,onProgress?:(message:string)=>void):Promise<Blob>{
      invalidate(project);
      if(!job){
        const controller=new AbortController(),listeners=new Set<(message:string)=>void>();
        const current={project,controller,listeners,promise:undefined as unknown as Promise<Blob>};
        job=current;
        // Defer invocation so synchronous failures follow the same cleanup path.
        current.promise=Promise.resolve().then(()=>prepare(project,controller.signal,message=>{
          if(job===current)for(const listener of listeners)listener(message);
        })).then(blob=>{
          if(controller.signal.aborted)throw new DOMException('保存准备已过期。','AbortError');
          return blob;
        }).catch(error=>{if(job===current)job=undefined;throw error;});
        // Background cancellation/failure must not become an unhandled promise.
        void current.promise.catch(()=>{});
      }
      const current=job;
      if(onProgress)current.listeners.add(onProgress);
      return current.promise.finally(()=>{if(onProgress)current.listeners.delete(onProgress);});
    },
    dispose(){invalidate();},
  };
}
