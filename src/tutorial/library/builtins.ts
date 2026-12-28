import {initialStep} from '../routePolicy';
import {Repository,sha,type Entry,type Release} from './repository';
import {decodeDraft} from '../author/storage';
import {compile} from '../author/draft';
import {validateSnapshot,limitedJSON,snapshotLimit} from './portable';
import {importParsedDocument} from '../../core/formats';
export interface GuideAsset{key:string;id:string;revision:string;mode:'isolated';schema:2;capabilities:string[];title:string;summary:string;workspace:string;steps:number;draft:string;project:string;digest:string;draftHash:string;projectHash:string;releaseId:string;baked?:string;bakedHash?:string}
const manifests=import.meta.glob<GuideAsset>('./guides/*.manifest.json',{eager:true,import:'default'});
const content=import.meta.glob<string>('./guides/*.json',{query:'?raw',import:'default'});
export const builtins=Object.freeze(Object.values(manifests));
const read=async(name:string,hash:string)=>{const get=content['./guides/'+name];if(!get)throw Error('随应用提供的案例文件缺失');let text:string;try{text=await get();}catch{throw Error('无法读取内置案例资源 '+name+'，请检查应用文件');}if(await sha(text)!==hash)throw Error('案例资源摘要不匹配，请修复应用资源');return text;};
export async function builtinResults(hash:string){
  const asset=builtins.find(g=>g.projectHash===hash);
  if(!asset?.baked&&!asset?.bakedHash)return;
  if(!asset.baked||!asset.bakedHash)throw Error('课程缺少随课计算资源。');
  return read(asset.baked,asset.bakedHash);
}
export async function builtinEntry(repo:Repository,g:GuideAsset):Promise<{e:Entry;r:Release}>{
 const [raw,project]=await Promise.all([read(g.draft,g.draftHash),read(g.project,g.projectHash)]),d=decodeDraft(raw),doc=compile(d);
 if(g.schema!==doc.schemaVersion||g.mode!=='isolated'||!Array.isArray(g.capabilities))throw Error('本应用无法加载此版本的软件教程');
 if(doc.steps.length!==g.steps||doc.steps.some(s=>s.workspaceId!==g.workspace))throw Error('清单与教程不一致');
 if(g.workspace!=='diagram'&&g.workspace!=='edit')throw Error('没有对应的内置练习工作区');
 if(g.workspace==='diagram')validateSnapshot(project);else importParsedDocument(limitedJSON(project,snapshotLimit,'edit'),'json');
 const draft=await repo.put(raw),digest=await repo.put(JSON.stringify(doc)),snapshot=await repo.put(project);
 if(digest!==g.digest)throw Error('教程内容修订不一致');
 const first=initialStep(doc),viewports=[...new Set(doc.steps.map(step=>step.viewportId))];
 if(doc.steps.some(step=>step.documentRef!==first.documentRef))throw Error('内置练习的步骤必须属于随附的工程');
 const r:Release={...(viewports.length>1?{sources:[{workspace:g.workspace,document:first.documentRef,hash:snapshot,viewports}]}:{}),capabilities:g.capabilities,contentRevision:g.revision,restartOnly:true,id:g.releaseId,draft,digest,snapshot,steps:g.steps,created:g.revision,number:1};
 return {e:{id:g.id,title:g.title,rev:1,draft,steps:g.steps,updated:g.revision,archived:false,tags:[],workspaces:[g.workspace],releases:[r]},r};
}
