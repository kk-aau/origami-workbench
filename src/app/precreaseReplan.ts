import {
 precreaseInputKey,precreaseStepKey,validatePrecreaseProject,validatePrecreaseResult,
 type PrecreaseProject,type PrecreaseResult,type PrecreaseOptions,type PrecreaseEdit,
} from './precrease';

export interface PrecreaseConflict {key:string;edit:PrecreaseEdit;reason:string}
export interface PrecreaseReview {
 source:PrecreaseProject;
 next:PrecreaseProject & {result:NonNullable<PrecreaseProject['result']>};
 conflicts:PrecreaseConflict[];
 originalOptions?:PrecreaseOptions;
}

// A stale result can still identify the options that produced it. Never restore
// options from an untrusted file unless they reproduce the entire stored request.
function originalOptions(source:PrecreaseProject):PrecreaseOptions|undefined{
 if(!source.result)return;
 try{
  const {segments,colors,paper,...options}=JSON.parse(source.result.inputKey);
  if(precreaseInputKey(source.source,options)!==source.result.inputKey)return;
  return validatePrecreaseProject({...source,options}).options;
 }catch{return;}
}

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function reviewPrecreaseResult(source:PrecreaseProject,raw:unknown):PrecreaseReview {
 const data=validatePrecreaseResult(raw);
 const edits:PrecreaseProject['edits']={};
 const next={...source,result:{inputKey:precreaseInputKey(source.source,source.options),data},edits};
 const conflicts:PrecreaseConflict[]=[];
 if(!Object.keys(source.edits).length)return {source,next,conflicts};
 const options=originalOptions(source),previous=source.result?.data;
 const unmatched=new Set(Object.keys(source.edits));
 const targets=new Map(data.sheets.map(sheet=>[sheet.id,sheet]));

 // IDs are local to one run. A shared prefix is safe only on the same paper
 // with the same point/line tables and complete construction certificates.
 if(options&&previous&&previous.engine.name===data.engine.name&&previous.engine.commit===data.engine.commit){
  for(const old of previous.sheets){
   const sheet=targets.get(old.id),a=old.sequence,b=sheet?.sequence;
   if(!sheet||!a||!b||!same(old.frame,sheet.frame)||!same(old.outline,sheet.outline)||
    !same(a.sheet,b.sheet)||!same(a.points,b.points)||!same(a.lines,b.lines))continue;
   const matched=new Map<number,PrecreaseEdit>();
   for(const [i,step] of a.steps.entries()){
    const candidate=b.steps[i];
    if(!candidate)break;
    const {ways,...action}=step,{ways:choices,...other}=candidate;
    if(!same(action,other))break;
    const key=precreaseStepKey(old.id,step.id),edit=source.edits[key];
    if(!edit)continue;
    if(edit.way===undefined){matched.set(step.id,edit);continue;}
    const chosen=ways?.[edit.way];
    const indices=choices?.flatMap((way,index)=>same(way,chosen)?[index]:[])??[];
    if(chosen&&indices.length===1)matched.set(step.id,{...edit,way:indices[0]});
   }
   for(const step of a.steps){
    const key=precreaseStepKey(old.id,step.id),edit=matched.get(step.id);
    if(!edit)continue;
    // The UI changes a symmetric pair together. Never carry just one choice.
    if(step.twin&&edit.way!==undefined&&matched.get(step.twin)?.way!==edit.way)continue;
    edits[key]=edit;
    unmatched.delete(key);
   }
  }
 }
 for(const key of unmatched)conflicts.push({key,edit:source.edits[key],reason:options?'纸张、操作顺序、定位参考或构造方法无法逐一对应':'无法核对原方案的来源或设置'});
 return {source,next,conflicts,originalOptions:options};
}

export function countPrecreaseSteps(data?:PrecreaseResult){
 return data?.sheets.reduce((sum,sheet)=>sum+(sheet.sequence?.steps.length??0),0)??0;
}

export async function preservePrecreaseOriginal(review:PrecreaseReview,library:{write:(plan:PrecreaseProject)=>Promise<void>}){
 const {source,originalOptions}=review;
 const backup={...source,options:originalOptions??source.options,id:crypto.randomUUID(),name:source.name+' · 重算前'};
 await library.write(backup);
 return backup;
}
