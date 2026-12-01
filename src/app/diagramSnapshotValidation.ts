/** Runtime-only bindings to unchanged, previously validated file blocks.
 * They certify saved data consistency, never a physical solver result. */
export function createDiagramSnapshotValidation(){
  const documents=new WeakSet<object>(),poses=new WeakSet<object>();
  const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object';
  const pose=(value:unknown)=>{if(object(value)){poses.add(value);if(object(value.sourceDoc))documents.add(value.sourceDoc);}};
  const remember=(key:string,value:unknown)=>{
    if(key==='doc'&&object(value))documents.add(value);
    if(key==='pose')pose(value);
    if(key==='paperStates'&&object(value))for(const name of ['flat','spatial','pulled'])pose(value[name]);
    if(key==='processFigures'&&Array.isArray(value))for(const figure of value){
      for(const state of figure.states??[])remember('doc',state.doc);
      for(const step of figure.steps??[]){remember('pose',step.pose);remember('paperStates',step.paperStates);}
    }
  };
  return {documents,poses,remember};
}
export type DiagramSnapshotValidation=ReturnType<typeof createDiagramSnapshotValidation>;
