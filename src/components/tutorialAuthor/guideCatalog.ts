import type {DiagramGuideTarget,LearningLesson} from '../../app/diagramLearning';
import type {GuideAsset} from '../../tutorial/library/builtins';
import type {Entry,Release} from '../../tutorial/library/repository';
import type {TutorialDocument} from '../../tutorial/contracts';
import {areaNames} from './viewNames';

export type GuideFilter={area:string;topic:string;section:'all'|'started'|'done'|'local';query:string};
export type Reading={state:'started'|'done'|'updated'|'damaged';completed:number;resume:boolean;note?:string};
export type GuideRow={
  id:string;title:string;summary:string;areas:string[];topics:string[];count:number;
  words:string;reading?:Reading;
}&({kind:'classic';target:Exclude<DiagramGuideTarget,'catalog'>}|{kind:'builtin';guide:GuideAsset}|{kind:'local';entry:Entry;release:Release});
export const areaLabel=(id:string)=>Object.hasOwn(areaNames,id)?areaNames[id]:id==='precrease'?'自动预折':id;
export const topicTree:Record<string,readonly string[]>={
  diagram:['基础操作','折线绘制','选面与纸层','折图计算','视图与画布','步骤与符号','过程图编排'],
  edit:['基础操作','折线绘制','选择与编辑','网格与吸附','视图变换'],
};
export function topicOptions(areas:string[]){
  return [...new Set(areas.flatMap(a=>Object.hasOwn(topicTree,a)?topicTree[a]:[]))];
}
export function chosenTopics(areas:string[],value:unknown){
  return Array.isArray(value)?topicOptions(areas).filter(t=>value.includes(t)||t==='视图与画布'&&value.includes('视图与对照')):[];
}
// Topic membership is presentation metadata. Stable keys keep the signed
// definitions, project snapshots and learning checkpoints unchanged.
const assignments:Record<string,string[]>={
  'software.fold-effects':['基础操作','折线绘制','选面与纸层','折图计算'],
  'software.stacked-corner':['选面与纸层','折线绘制','折图计算'],
  'software.layer-order':['选面与纸层'],
  'software.multilayer-valley':['折线绘制','选面与纸层','折图计算'],
  fold:['基础操作','折线绘制','选面与纸层'],
  cp:['基础操作','视图与画布'],
  symbols:['步骤与符号'],
  'software.edit':['基础操作','折线绘制'],
  'software.diagram-line':['折线绘制'],
  'software.diagram':['折图计算','选面与纸层'],
  'software.practice.practice-types':['基础操作','折线绘制'],
  'software.practice.practice-valley':['折线绘制'],
  'software.practice.practice-mountain':['折线绘制'],
  'software.practice.practice-regions':['选面与纸层'],
  'software.practice.practice-material':['选面与纸层','折图计算'],
};
const synonyms:Record<string,string>={
  '基础操作':'基础 入门 新手 起步',
  '折线绘制':'画线 画折痕 绘制 画折线',
  '选面与纸层':'选择纸面 材料面 层序 区域',
  '折图计算':'计算折图 平折 求解',
  '视图与画布':'视图变换 视角 主图 操作前后 画布',
  '步骤与符号':'步骤说明 添加符号 标注',
  '过程图编排':'添加过程图 插入过程图',
};
export function inferTopics(areas:string[],text:string){
  const rules:[string,RegExp][]=[
    ['基础操作',/入门|基础操作|初识|认识界面/],
    ['过程图编排',/过程图/],['步骤与符号',/符号|箭头|步骤说明|步骤标题|标注/],
    ['折线绘制',/绘制|画线|画.*[折谷山]线|线段|折线|谷折|山折|预折/],
    ['选面与纸层',/固定面|选面|纸层|纸面|层序|区域/],
    ['折图计算',/计算折图|折图计算|求解|计算平折/],
    ['选择与编辑',/选择|平移复制|镜像|删除|编辑工具/],
    ['网格与吸附',/网格|吸附/],
    ['视图与画布',/视图|缩放|翻面|旋转|视角|主图|画布/],
    ['视图变换',/视图|缩放|视角|旋转画布/],
  ];
  const available=topicOptions(areas);
  const matched=rules.filter(([name,re])=>available.includes(name)&&re.test(text)).map(([name])=>name);
  return matched.length?matched:['其他操作'];
}
export function systemGuides(guides:readonly GuideAsset[],lessons:readonly LearningLesson[]):GuideRow[]{
  const classic=lessons.flatMap((l):GuideRow[]=>{
    const target=l.id;
    if(l.withdrawn||!(target==='fold'||target==='cp'||target==='symbols'))return [];
    return [{kind:'classic',target,id:target,title:l.title,summary:l.description,areas:['diagram'],topics:assignments[target],
      count:l.tasks.length,words:['旧版教程',...l.tasks.map(t=>t.title)].join(' ')}];
  });
  const current=guides.map((g):GuideRow=>({kind:'builtin',guide:g,id:g.id,title:g.title,summary:g.summary,
    areas:[g.workspace],topics:assignments[g.key]??inferTopics([g.workspace],g.title+' '+g.summary),count:g.steps,words:''}));
  return [...classic.filter(l=>l.id==='fold'),...current.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN',{numeric:true})),...classic.filter(l=>l.id!=='fold')];
}
export function localGuide(entry:Entry,release:Release,doc:TutorialDocument):GuideRow{
  const areas=[...new Set(doc.steps.map(s=>s.workspaceId))],words=doc.steps.map(s=>s.name).join(' ');
  const summary=doc.description?.trim()||doc.steps.slice(0,3).map(s=>s.name).join(' → ');
  const assigned=chosenTopics(areas,doc.metadata?.guideTopics);
  const topics=assigned.length?assigned:inferTopics(areas,doc.title+' '+summary+' '+words);
  return {kind:'local',id:entry.id,title:doc.title,summary,areas,topics,count:doc.steps.length,words,
    entry:{...entry,title:doc.title,workspaces:areas,steps:doc.steps.length},release};
}
const normalized=(s:string)=>s.normalize('NFKC').toLowerCase().trim();
export function filterGuides(rows:GuideRow[],filter:GuideFilter){
  const {area,topic,section}=filter,terms=normalized(filter.query).split(/\s+/).filter(Boolean);
  return rows.filter(row=>{
    if(area&&!row.areas.includes(area)||topic&&!row.topics.includes(topic))return false;
    if(section==='local'&&row.kind!=='local'||section!=='local'&&section!=='all'&&row.reading?.state!==section)return false;
    if(!terms.length)return true;
    const text=normalized([row.title,row.summary,row.words,row.kind==='local'?'本地教程':'内置教程',
      ...row.areas.map(areaLabel),...row.topics.flatMap(t=>[t,synonyms[t]??''])].join(' '));
    return terms.every(word=>text.includes(word));
  });
}
export function listTopics(area:string,rows:GuideRow[]){
  const available=rows.filter(r=>r.areas.includes(area)),presets=topicOptions([area]);
  return [...new Set([...presets,...available.flatMap(r=>r.topics)])]
    .map(name=>({name,count:available.filter(r=>r.topics.includes(name)).length}));
}
