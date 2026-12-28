import {DIAGRAM_LESSONS,loadLearningProgress} from '../../app/diagramLearning';
import {practiceId,progressKey,parseProgress} from '../../tutorial/library/learning';
import type {Entry,Release,Repository} from '../../tutorial/library/repository';
import type {TutorialDocument} from '../../tutorial/contracts';
import {localGuide,type GuideRow,type Reading} from './guideCatalog';

type Reader=Pick<Repository,'definition'|'head'|'index'>;
export async function readDirectory(repo:Reader,system:GuideRow[],signal:AbortSignal){
  const rows:GuideRow[]=[],warnings:string[]=[];
  let legacy:ReturnType<typeof loadLearningProgress>={};
  if(system.some(row=>row.kind==='classic'))try{legacy=loadLearningProgress(DIAGRAM_LESSONS.filter(l=>!l.withdrawn));}
  catch{warnings.push('未能读取折序引导进度，原记录已保留。');}
  let index:Awaited<ReturnType<Reader['index']>>|undefined;
  try{index=await repo.index();}catch{warnings.push('本地教程目录暂时无法读取，请重试。');}
  const updated:Reading={state:'updated',completed:0,resume:false,note:'内容已更新'};
  async function reading(entry:Entry,r:Release,doc?:TutorialDocument):Promise<Reading|undefined>{
    try{
      signal.throwIfAborted();
      const practice=practiceId(entry,r),raw=await repo.head(await progressKey(entry,r,practice));
      if(raw){
        const p=parseProgress(raw,entry,r,practice,doc??await repo.definition(r));
        const results=Object.values(p.results),completed=results.filter(v=>v.status==='completed').length;
        const end=p.graph?.moves.at(-1)?.to;
        const exited=end&&'end' in end&&end.end==='exited';
        if(p.step||exited)return {state:'started',completed,resume:!!p.step&&!r.restartOnly,note:exited?'已退出练习':r.restartOnly?'从头重练':undefined};
        return {state:'done',completed,resume:false,note:results.some(v=>v.status==='skipped')?'含跳过步骤':undefined};
      }
      const first=index?.builtinStarts?.[entry.id];
      if(first&&await repo.head(first)!==null)return updated;
      for(const old of entry.releases.slice(0,-1).reverse()){
        signal.throwIfAborted();
        if(await repo.head(await progressKey(entry,old,practiceId(entry,old))))return updated;
      }
    }catch{signal.throwIfAborted();return {state:'damaged',completed:0,resume:false,note:'进度读取失败'};}
  }
  for(const row of system){
    signal.throwIfAborted();
    if(row.kind==='classic'){
      const p=legacy[row.id],l=DIAGRAM_LESSONS.find(l=>l.id===row.id);
      const result:Reading|undefined=!p?undefined:(l?.revision??1)!==(p.revision??1)?updated:
        {state:p.task<row.count?'started':'done',completed:p.completed.length,resume:p.task<row.count,
          note:p.skipped.length?'含跳过步骤':undefined};
      rows.push({...row,reading:result});
    }else if(row.kind==='builtin'){
      const g=row.guide;
      const r:Release={id:g.releaseId,number:1,steps:g.steps,digest:g.digest,draft:g.draftHash,created:g.revision,snapshot:g.projectHash,contentRevision:g.revision,restartOnly:true};
      const entry:Entry={id:g.id,title:g.title,workspaces:[g.workspace],draft:g.draftHash,steps:g.steps,updated:g.revision,archived:false,rev:1,tags:[],releases:[r]};
      rows.push({...row,reading:await reading(entry,r)});
    }
  }
  let unavailable=0;
  for(const entry of index?.entries??[]){
    signal.throwIfAborted();
    const r=entry.releases.at(-1);
    if(!r||entry.archived||entry.compatibility)continue;
    try{
      // Entry.title and workspaces can already describe a newer draft.
      const doc=await repo.definition(r);
      const row=localGuide(entry,r,doc);
      rows.push({...row,reading:await reading(entry,r,doc)});
    }catch{signal.throwIfAborted();unavailable++;}
  }
  if(unavailable)warnings.push(unavailable+' 份已启用教程无法读取，请在本地教程管理中检查。');
  return {rows,warnings};
}
