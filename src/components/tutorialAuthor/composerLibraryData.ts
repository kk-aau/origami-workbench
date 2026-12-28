import type {Draft} from '../../tutorial/author/draft';
import type {Verified} from '../../tutorial/author/sources';
import {decodeDraft,fileLimit} from '../../tutorial/author/storage';
import type {GuideAsset} from '../../tutorial/library/builtins';
import {hashPattern} from '../../tutorial/library/identity';
import type {Entry,Repository} from '../../tutorial/library/repository';
import {areaNames} from './viewNames';

export const libraryArea=(workspace:string)=>Object.hasOwn(areaNames,workspace)?areaNames[workspace]:workspace;

export function libraryContents(entries:Entry[],guides:readonly GuideAsset[],query:string,area:string){
  const search=query.trim().toLocaleLowerCase();
  const active=entries.filter(e=>!e.archived);
  const areas=[...new Set([...guides.map(g=>g.workspace),...active.flatMap(e=>e.workspaces),area].filter(Boolean))];
  const matches=(workspaces:string[],...fields:string[])=>
    (!area||workspaces.includes(area))&&(!search||[...fields,...workspaces.map(libraryArea)].join(' ').toLocaleLowerCase().includes(search));
  return {
    areas,
    archived:entries.length-active.length,
    local:active.filter(e=>matches(e.workspaces,e.title,e.tags.join(' ')))
      .sort((a,b)=>b.updated.localeCompare(a.updated)),
    builtin:guides.filter(g=>matches([g.workspace],g.title,g.summary))
      .sort((a,b)=>a.title.localeCompare(b.title,'zh-CN',{numeric:true})),
  };
}

// Read the working draft and its saved verification data together. Opening a
// previous release here would silently hide edits made after publication.
export async function openLibraryDraft(repo:Pick<Repository,'draft'|'raw'>,entry:Entry){
  if(entry.compatibility||entry.archived)throw Error('请在本地教程管理中查看此记录。');
  const draft=await repo.draft(entry);
  const verified:Verified=entry.authorSources?JSON.parse(await repo.raw(entry.authorSources)):{};
  if(!verified||typeof verified!=='object'||Array.isArray(verified)||
    Object.values(verified).some(item=>!hashPattern.test(item?.signature)||!hashPattern.test(item?.source?.hash)||
      !Array.isArray(item.source.viewports)||!item.source.viewports.every(v=>typeof v==='string'))){
    throw Error('教程的验证记录损坏，请在本地教程管理中检查或恢复草稿。');
  }
  return {draft,verified};
}

export function builtinCopy(draft:Draft):Draft{
  return {...structuredClone(draft),id:crypto.randomUUID(),title:draft.title+' 副本'};
}

export async function importLibraryDraft(file:File){
  if(file.size>fileLimit)throw Error('教程文件不能超过 8 MiB。');
  const bytes=await file.arrayBuffer();
  let text:string;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
  catch{throw Error('请使用 UTF-8 编码的教程文件。');}
  try{return decodeDraft(text);}
  catch(reason){
    if(reason instanceof SyntaxError)throw Error('无法解析 JSON，请检查文件是否完整。');
    throw reason;
  }
}
