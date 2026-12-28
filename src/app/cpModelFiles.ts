import type {CPModelVariant} from './cpModelCatalog';
import type {DesignResult} from './baseDesign';
import {api} from './api';
import {decodeCPComponents} from './cpComponentLibrary';
import {identifyProjectFile} from './projectFileRoutingTask';
import {designVariants,projectVariants,runImport,stepVariants} from './cpModelSources';

function record(value:unknown):value is Record<string,unknown>{
  return !!value&&typeof value==='object'&&!Array.isArray(value);
}
function timestamp(value:unknown):value is string{
  return typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)&&Number.isFinite(Date.parse(value));
}

async function diskProject(raw:Record<string,unknown>,text:string,signal:AbortSignal){
  const {version,doc,id,updated,workspaceMode,artwork}=raw;
  const {startSavedProjectImport,startArtworkImport,startProjectImport}=await import('./projectImportTask');
  if(typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)||!timestamp(updated)||
    !record(doc)||('draft' in raw&&typeof raw.draft!=='boolean')||
    (version===1?('artwork' in raw||'workspaceMode' in raw):
      version!==2||!record(artwork)||'editor' in artwork||(workspaceMode!=='sim'&&workspaceMode!=='tess')))
    throw Error('工程记录的版本、编号、保存时间或作品信息无效。');
  // Only API responses carry a revision. On disk the editor is stored
  // separately from the artwork, and the record has no editing baseline.
  if('revision' in raw)return projectVariants(await runImport(signal,()=>startSavedProjectImport(text)));
  if(version===2&&record(artwork))return projectVariants(await runImport(signal,()=>startArtworkImport(JSON.stringify({...artwork,editor:doc}))));
  const file=new File([JSON.stringify(doc)],'editor.zcp',{type:'application/json'});
  return projectVariants(await runImport(signal,()=>startProjectImport(file,true)));
}

async function solutionContainer(raw:Record<string,unknown>,text:string){
  const {readSolution,readSolutionRecord,solutionLimit,isSolutionId}=await import('./pattern/solutionSchema');
  const {item,updated,archived,generation,revision}=raw;
  if(!record(item)||!isSolutionId(item.id))throw Error('方案编号无效。');
  if('summary' in raw&&Object.keys(raw).length===2)return readSolutionRecord(raw,item.id).item;
  if(Object.keys(raw).length!==5||!timestamp(updated)||typeof archived!=='boolean'||
    typeof generation!=='number'||!Number.isSafeInteger(generation)||generation<0||
    typeof revision!=='string'||!/^[0-9a-f]{64}$/.test(revision))throw Error('镶嵌方案记录无效。');
  // Match Rust Record::checksum. Preserve serde_json's number spelling
  // (e.g. 100.0) by taking item directly from the compact on-disk envelope.
  const prefix='{"item":',suffix=',"updated":"'+updated+'","archived":'+archived+',"generation":'+generation+',"revision":"'+revision+'"}';
  const body=text.trim();
  if(!body.startsWith(prefix)||!body.endsWith(suffix))throw Error('镶嵌方案记录格式不匹配，无法校验。');
  const bytes=new TextEncoder().encode('['+body.slice(prefix.length,-suffix.length)+',"'+updated+'",'+archived+','+generation+']');
  if(bytes.length>solutionLimit+512)throw Error('镶嵌方案超过 32 MiB。');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==revision)
    throw Error('镶嵌方案记录校验失败，请检查原文件。');
  return readSolution(item);
}

async function readText(file:File,signal:AbortSignal){
  const text=await file.text();
  signal.throwIfAborted();
  return text.replace(/^\uFEFF/,'');
}

// Backups are intentionally absent from the ordinary Open command. Decode
// their own envelopes here without restoring them to a library.
async function backupVariants(file:File,signal:AbortSignal,original:unknown):Promise<CPModelVariant[]>{
  const text=await readText(file,signal);
  let raw:unknown;
  try{raw=JSON.parse(text);}catch{throw original;}
  if(!record(raw))throw original;
  if(!('format' in raw)&&record(raw.item)&&raw.item.format==='zhezhi-pattern-solution'){
    const {name,cp}=await solutionContainer(raw,text);
    return [{id:'cp',name,doc:cp}];
  }
  switch(raw.format){
    case 'zhezhi.cp-components':{
      return decodeCPComponents(text).map(({id,name,category,doc})=>({id,name:category?category+' · '+name:name,doc}));
    }
    case 'zhezhi.hydrangea-library':
    case 'zhezhi.hydrangea-works':{
      const {decodeCatalog}=await import('./hydrangeaLibrary');
      const {entries}=decodeCatalog(text,raw.format==='zhezhi.hydrangea-works'?'work':'unit');
      return entries.flatMap(({name,cp,work},i)=>[
        {id:'cp-'+i,name,doc:cp},
        ...(work?.units.map((unit,j)=>({id:'cp-'+i+'-unit-'+j,name:name+' · 单元 '+(j+1)+' · '+unit.name,doc:unit.cp}))??[])
      ]);
    }
    case 'zhezhi-pattern-solution':{
      const {readSolution}=await import('./pattern/solutionSchema');
      const {name,cp}=readSolution(raw);
      return [{id:'cp',name,doc:cp}];
    }
    case 'zhezhi-project':return diskProject(raw,text,signal);
    default:throw original;
  }
}

async function designFile(file:File,signal:AbortSignal){
  const text=await readText(file,signal);
  const tree=/\.tmd[45]?$/i.test(file.name)||/^\s*tree\s/i.test(text);
  if(!tree){
    const {prepareBaseDesignFile}=await import('./baseDesignFile');
    const parsed=await prepareBaseDesignFile(text,signal);
    if(parsed.type==='design')return designVariants(parsed.project,signal);
  }
  const {validateBaseDesign}=await import('./baseDesign');
  signal.throwIfAborted();
  const kind=tree?'tree':'box';
  const result=await api<DesignResult>('design/compute',{kind,action:'import',text},signal);
  if(result.kind!==kind)throw Error('设计文件与计算结果的类型不一致。');
  const name=file.name.replace(/\.[^.]*$/,'')||file.name;
  return designVariants(validateBaseDesign({format:'zhezhi-base-design',version:1,name,kind,model:result.project}),signal);
}

async function readVariants(file:File,signal:AbortSignal):Promise<CPModelVariant[]>{
  let kind;
  try{kind=await identifyProjectFile(file,signal);}
  catch(error){
    signal.throwIfAborted();
    if(!/\.json$/i.test(file.name))throw error;
    return backupVariants(file,signal,error);
  }
  switch(kind){
    case 'diagram':{
      const {startDiagramProjectImport}=await import('./diagramProjectImportTask');
      return stepVariants(await runImport(signal,()=>startDiagramProjectImport(file)));
    }
    case 'model':{
      const {prepareModelSnapshot}=await import('./modelSnapshot');
      const {doc}=prepareModelSnapshot(await readText(file,signal));
      return [{id:'model',name:doc.name,doc}];
    }
    case 'models':{
      const {prepareModelCollection}=await import('./modelCollectionFile');
      const {doc,collection}=prepareModelCollection(await readText(file,signal));
      return [{id:'editor',name:'工程折痕图',doc},
        ...collection.entries.map(model=>({id:'model-'+model.id,name:'折叠模型 · '+model.name,doc:model.source.doc}))];
    }
    case 'precrease':{
      const {validatePrecreaseProject}=await import('./precrease');
      const {name,source}=validatePrecreaseProject(JSON.parse(await readText(file,signal)));
      return [{id:'source',name,doc:source,note:'预折方案的输入折痕图'}];
    }
    case 'design':return designFile(file,signal);
    case 'pattern':throw Error('镶嵌设计文件只有参数。请先在镶嵌设计中生成折痕并存入方案库，再从“镶嵌方案”选择。');
    case 'artwork':
    case 'curve':
    case 'crease':{
      const {startProjectImport}=await import('./projectImportTask');
      return projectVariants(await runImport(signal,()=>startProjectImport(file,true)));
    }
  }
}

export async function cpModelFile(file:File,signal:AbortSignal):Promise<CPModelVariant[]>{
  signal.throwIfAborted();
  const variants=await readVariants(file,signal);
  signal.throwIfAborted();
  if(!variants.length)throw Error('这个文件没有可用的折痕图。');
  return variants;
}
