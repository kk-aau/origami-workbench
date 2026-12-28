import {validateDoc,type Doc} from '../../core/types';
import {readPattern} from './document';
import {methodLabels} from './methods';
import type {Method,PatternDocument,XY} from './model';

export type PatternSolutionInput={
  format:'zhezhi-pattern-solution';version:1;id:string;name:string;
  source:PatternDocument;
  cp:Doc;
  mesh:{vertices:XY[];faces:number[][]};
  /** Optional display-only front contours. Never a reusable layer certificate. */
  front:[XY,XY][];
};
export type PatternSolutionSummary={
  id:string;name:string;method:Method;updated:string;archived:boolean;
  revision:string;meshKey?:string;faces:number;segments:number;
};
export type PatternSolutionRecord={item:PatternSolutionInput;summary:PatternSolutionSummary};
export const solutionLimit=32*1024*1024;

export function isSolutionId(x:unknown):x is string{
  return typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
}

function validName(x:unknown):x is string{
  return typeof x==='string'&&!!x.trim()&&Array.from(x).length<=100&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(x);
}
function record(x:unknown):x is Record<string,unknown>{
  return typeof x==='object'&&x!==null&&!Array.isArray(x);
}
function exact(x:unknown,keys:string[]):x is Record<string,unknown>{
  return record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
}
function point(p:unknown):p is XY{
  return Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
}
function dense(value:unknown):value is unknown[]{
  return Array.isArray(value)&&Object.keys(value).length===value.length;
}
function count(n:unknown,limit:number):n is number{
  return typeof n==='number'&&Number.isSafeInteger(n)&&n>0&&n<=limit;
}
export function readSolutionSummary(x:unknown):PatternSolutionSummary{
  if(!record(x)||!isSolutionId(x.id)||!validName(x.name)||typeof x.method!=='string'||
    !Object.hasOwn(methodLabels,x.method)||typeof x.updated!=='string'||!Number.isFinite(Date.parse(x.updated))||
    typeof x.archived!=='boolean'||typeof x.revision!=='string'||!/^[0-9a-f]{64}$/.test(x.revision)||
    x.meshKey!==undefined&&(typeof x.meshKey!=='string'||!/^[0-9a-f]{64}$/.test(x.meshKey))||
    !count(x.faces,6000)||!count(x.segments,6000))throw Error('方案摘要无效，请刷新方案库。');
  return x as PatternSolutionSummary;
}
export function readSolution(value:unknown):PatternSolutionInput{
  if(!exact(value,['format','version','id','name','source','cp','mesh','front'])||
    value.format!=='zhezhi-pattern-solution'||value.version!==1||!isSolutionId(value.id)||!validName(value.name))
    throw Error('方案标识、名称或版本无效。');
  if(new TextEncoder().encode(JSON.stringify(value)).length>solutionLimit)
    throw Object.assign(Error('方案超过 32 MiB，请保留完整工程，减少数据后再试。'),{status:413});
  const source=readPattern(value.source);
  const {mesh,cp,front}=value;
  if(!exact(mesh,['vertices','faces'])||!dense(mesh.vertices)||!count(mesh.vertices.length,3000)||
     !mesh.vertices.every(point)||!dense(mesh.faces)||!count(mesh.faces.length,6000))
    throw Error('方案缺少有效的母结构。');
  const size=mesh.vertices.length;
  const faces=mesh.faces.map(f=>{
    if(!dense(f)||f.length<3||f.length>24||new Set(f).size!==f.length||
      f.some(v=>typeof v!=='number'||!Number.isInteger(v)||v<0||v>=size))throw Error('方案母面与母点不对应。');
    return [...f] as number[];
  });
  if(!exact(cp,['schemaVersion','name','paper','segments'])||cp.schemaVersion!==2||
    !exact(cp.paper,['width','height'])||!Array.isArray(cp.segments)||!dense(cp.segments)||!count(cp.segments.length,6000)||
    !cp.segments.every(s=>exact(s,['id','a','b','assignment','angle'])&&point(s.a)&&point(s.b)&&
      typeof s.assignment==='string'&&['M','V','F','B'].includes(s.assignment))||
    !cp.segments.some(s=>record(s)&&s.assignment==='B')||
    !cp.segments.some(s=>record(s)&&(s.assignment==='M'||s.assignment==='V')))
    throw Error('方案需要有纸边且已指定山谷的折痕图。');
  validateDoc(cp);
  if(!dense(front)||front.length>200000||!front.every(s=>Array.isArray(s)&&s.length===2&&point(s[0])&&point(s[1])))
    throw Error('存档折后轮廓无效。');
  return {format:'zhezhi-pattern-solution',version:1,id:value.id,name:value.name,source,
    cp:structuredClone(cp),mesh:{vertices:structuredClone(mesh.vertices),faces},
    front:structuredClone(front) as [XY,XY][]};
}

export function readSolutionRecord(value:unknown,id:string):PatternSolutionRecord{
  if(!record(value))throw Error('方案读取失败。');
  const item=readSolution(value.item),summary=readSolutionSummary(value.summary);
  if(item.id!==id||summary.id!==id||item.name!==summary.name||item.source.fold.method!==summary.method||
     summary.faces!==item.mesh.faces.length||summary.segments!==item.cp.segments.length)
    throw Error('方案摘要与记录不一致，请刷新。');
  return {item,summary};
}
