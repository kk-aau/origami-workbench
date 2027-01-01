import type {CPModelItem,CPModelSource,CPModelVariant} from './cpModelCatalog';
import type {DiagramProject} from './diagramProject';
import {parseBaseDesign,validateBaseDesign,designBuildFeedback,type BaseDesignProject,type DesignResult} from './baseDesign';
import type {ProjectImportResult} from './projectImportTask';
import {diagramBranchNumbering,diagramBranchTree} from './diagramBranchTree';
import {api,apiText} from './api';
import {fromDesign} from './corigami/document';
import {meshDoc} from './corigami/mesh';
import {currentShape,currentSolution,stageLabel,type CoMesh,type CoStage} from './corigami/protocol';

// Each list is an independent read. Older preference stores cannot abort a
// read, so discard its result before returning it or launching another job.
function source(id:string,label:string,read:CPModelSource['list']):CPModelSource{
  return {id,label,async list(signal){
    signal.throwIfAborted();
    const result=await read(signal);
    signal.throwIfAborted();
    return {...result,items:result.items.map(item=>({...item,async load(selection:AbortSignal){
      selection.throwIfAborted();
      const variants=await item.load(selection);
      selection.throwIfAborted();
      if(!variants.length)throw Error('未找到可用的折痕图。');
      return variants;
    }}))};
  }};
}

export async function runImport<T>(signal:AbortSignal,start:()=>{promise:Promise<T>;cancel():void}){
  signal.throwIfAborted();
  const task=start(),cancel=()=>task.cancel();
  signal.addEventListener('abort',cancel,{once:true});
  try{return await task.promise;}finally{signal.removeEventListener('abort',cancel);}
}

export function projectVariants(result:ProjectImportResult):CPModelVariant[]{
  if(result.kind==='crease')return [{id:'editor',name:result.doc.name,doc:result.doc,note:result.warnings.join(' ')}];
  if(result.kind!=='artwork')throw Error('工程没有可读取的折痕图。');
  const {editor,models,diagram,design}=result.project;
  return [{id:'editor',name:'工程折痕图',doc:editor},
    ...models.entries.map(model=>({id:'model-'+model.id,name:'折叠模型 · '+model.name,doc:model.source.doc})),
    ...(design&&'corigami' in design?corigamiVariants(design):[]),
    ...(diagram?stepVariants(diagram):[])];
}

interface Summary {id:string;name:string;workspaceMode?:'sim'|'tess';segments:number}
const projects=source('projects','折痕工程',async signal=>{
  // The library=1 view overlays newer drafts, including private workspace drafts.
  const {projects}=await api<{projects:Summary[]}>('projects',undefined,signal);
  return {notice:'读取已保存的折痕图。完整作品还可选择折叠模型、立体骨架与折序步骤的折痕图。',items:projects.map(({id,name,workspaceMode,segments}):CPModelItem=>({
    id,name,detail:(workspaceMode==='sim'?'模拟作品':workspaceMode==='tess'?'镶嵌工程':'折痕文档')+' · '+segments+' 条线',
    async load(signal){
      const {startSavedProjectImport}=await import('./projectImportTask');
      const text=await apiText('projects/'+encodeURIComponent(id)+'?draft=0',signal);
      const result=await runImport(signal,()=>startSavedProjectImport(text));
      return projectVariants(result);
    }
  }))};
});

function flowers(kind:'unit'|'work'){
  return source('hydrangea-'+kind,kind==='unit'?'紫阳花单元':'紫阳花作品',async signal=>{
    const [{HydrangeaLibrary},{unitRows,relationNames},{publicReference,referenceKeywords}]=await Promise.all([
      import('./hydrangeaLibrary'),import('./hydrangeaTree'),import('./hydrangeaReferences')
    ]);
    signal.throwIfAborted();
    const entries=await new HydrangeaLibrary(undefined,kind).list();
    return {items:unitRows(entries).map(({unit,category,parentName})=>{
      const {work,depth,family,relation,name,cp,id}=unit;
      const detail=[category,family!==category&&family,depth===null?'':depth+' 层',parentName&&'上级 '+parentName,
        relation&&relationNames[relation],work?.author,work&&work.units.length+' 个单元'].filter(Boolean).join(' · ');
      return {id,name,category,detail,thumbnail:cp,keywords:[unit.notes,...referenceKeywords(publicReference(unit.referenceId)),
        ...(work?.units.flatMap(u=>[u.name,...referenceKeywords(publicReference(u.referenceId))])??[])],
        async load(){
          return [{id:'cp',name:work?'整张作品':name,doc:cp},
            ...(work?.units.map((u,i)=>({id:'unit-'+i,name:'单元 '+(i+1)+' · '+u.name,doc:u.cp,note:'作品保存时的单元快照'}))??[])];
        }};
    })};
  });
}

const solutions=source('solutions','镶嵌方案',async signal=>{
  const [{listSolutions,getSolution},{methodLabels}]=await Promise.all([import('./pattern/solutions'),import('./pattern/methods')]);
  const {items,invalid}=await listSolutions(signal);
  return {notice:invalid?'有 '+invalid+' 条方案记录无法读取。':undefined,
    items:items.map(({id,name,method,archived,segments,revision}):CPModelItem=>({
      id,name,detail:(archived?'已归档 · ':'')+methodLabels[method]+' · '+segments+' 条线',
      async load(signal){
        const saved=await getSolution(id,signal);
        if(saved.summary.revision!==revision)throw Error('方案已更新，请刷新后重选。');
        return [{id:'cp',name,doc:saved.item.cp}];
      }
    }))};
});

// A complete artwork can still supply its editor CP when the embedded design
// is a draft. Never ask the legacy Box Pleating engine to rebuild this tree.
function corigamiVariants(project:BaseDesignProject):CPModelVariant[]{
  const doc=fromDesign(validateBaseDesign(project));
  if(!doc)throw Error('无法读取 COrigami 设计。');
  const solution=currentSolution(doc);
  if(!solution)return [];
  const {paperWidth,manual}=doc;
  const imported=solution.strategy==='import';
  const variants:CPModelVariant[]=[];
  function add(stage:CoStage,mesh:CoMesh){
    const name=project.name+' · '+stageLabel(stage,imported);
    variants.push({id:'corigami-'+stage,name,doc:meshDoc(mesh,paperWidth,name)});
  }
  add('base',solution.base);
  const shaped=currentShape(doc);
  if(shaped)add('shaped',shaped);
  if(manual?.mesh&&!manual.issue&&(manual.source==='base'||manual.source==='shaped'&&shaped)){
    add('manual',manual.mesh);
  }
  return variants;
}

export async function designVariants(project:BaseDesignProject,signal:AbortSignal):Promise<CPModelVariant[]>{
  signal.throwIfAborted();
  if('corigami' in project){
    const variants=corigamiVariants(project);
    if(!variants.length)throw Error('当前骨架没有可用的基形，请在基础形设计中重新生成并保存。');
    return variants;
  }
  const result=await api<DesignResult>('design/compute',{kind:project.kind,action:'build',project:project.model},signal);
  signal.throwIfAborted();
  if(result.kind!==project.kind)throw Error('基础形计算返回的设计类型不一致。');
  const stable=validateBaseDesign({...project,model:result.project});
  const {doc,message}=designBuildFeedback(stable,result);
  if(!doc)throw Error(message);
  return [{id:'cp',name:project.name,doc}];
}

const design=source('design','基础形设计',async signal=>{
  const {BaseDesignLibrary}=await import('./baseDesignLibrary');
  const library=new BaseDesignLibrary();
  signal.throwIfAborted();
  await library.ready();
  signal.throwIfAborted();
  let invalid=0;
  const items=library.list().flatMap(({id,saved}):CPModelItem[]=>{
    if(!saved)return [];
    let project:BaseDesignProject;
    try{project=parseBaseDesign(saved);}catch{invalid++;return [];}
    const detail='corigami' in project?'立体骨架 · COrigami':project.kind==='tree'?'树形基础形':'方格 / Box Pleating';
    return [{id,name:project.name,detail,async load(signal){
      // A newer draft can coexist with the selected saved version. A different
      // saved version (or deletion) invalidates the original selection.
      await library.ready(true);
      signal.throwIfAborted();
      if(library.get(id)?.saved!==saved)throw Error('设计保存稿已更新或删除，请刷新后重选。');
      return designVariants(project,signal);
    }}];
  });
  return {items,notice:'立体骨架仅提供与保存稿匹配的折痕图。树形和方格设计按保存的参数生成。'+(invalid?'有 '+invalid+' 条保存记录无法读取。':'')};
});

const precrease=source('precrease','自动预折',async signal=>{
  const {PrecreaseLibrary}=await import('./precreaseLibrary');
  const library=new PrecreaseLibrary();
  signal.throwIfAborted();
  const plans=await library.list();
  return {notice:'使用方案的输入折痕图，不包含预折步骤。',items:plans.map(({id,name})=>({
    id,name,async load(){return [{id:'source',name,doc:(await library.read(id)).source}];}
  }))};
});

export function stepVariants(project:DiagramProject):CPModelVariant[]{
  const variants:CPModelVariant[]=[];
  function visit(drawing:DiagramProject,prefix:string){
    const root=diagramBranchTree(drawing),{stepLabels}=diagramBranchNumbering(drawing);
    variants.push({id:'step-'+variants.length,name:prefix+'第 1 步前 · 初始折痕图',doc:root.before.doc});
    const pending=[root];
    while(pending.length){
      const {step,after,children}=pending.pop()!;
      const label=prefix+'第 '+stepLabels.get(step.id)+' 步';
      variants.push({id:'step-'+variants.length,name:label+'后'+(step.title?' · '+step.title:''),doc:after.doc});
      step.processFigures?.forEach((figure,i)=>visit(figure,label+'附图 '+(i+1)+' · '));
      for(let i=children.length-1;i>=0;i--)pending.push(children[i]);
    }
  }
  visit(project,'');
  return variants;
}

const diagram=source('diagram','折序绘图',async signal=>{
  const {createDiagramLibrary}=await import('./diagramLibrary');
  signal.throwIfAborted();
  const {documents,folders}=await createDiagramLibrary().readAsync();
  const names=new Map(folders.map(folder=>[folder.id,folder.name]));
  return {notice:'仅列出手动保存过的绘图，可按步骤选择折痕图。',items:documents.filter(d=>d.savedKey).map(({id,name,folderId}):CPModelItem=>({
    id,name,category:folderId?names.get(folderId):'',detail:folderId?names.get(folderId):undefined,
    async load(signal){
      const {startDiagramProjectImport}=await import('./diagramProjectImportTask');
      signal.throwIfAborted();
      const project=await createDiagramLibrary().loadAsync(id,text=>runImport(signal,()=>startDiagramProjectImport({storedText:text})),'saved');
      return stepVariants(project);
    }
  }))};
});

export function savedCPModelSources():CPModelSource[]{
  return [projects,flowers('unit'),flowers('work'),solutions,design,precrease,diagram];
}
