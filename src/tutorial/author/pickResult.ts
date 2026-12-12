import type {Json,TargetRef} from '../contracts';
import {checkWireJson,parseTarget} from '../schema';

export function parsePickResult(value:unknown){
  checkWireJson(value);
  const result=value as {rows?:{ref:Json;name:string}[];id?:string};
  if(!result||!Array.isArray(result.rows)||!result.rows.length||result.rows.length>1200||typeof result.id!=='string')throw Error('缺少真实目标选取结果');
  const byId=new Map<string,TargetRef>();
  const rows=result.rows.map((row,i)=>{
    if(!row||typeof row.name!=='string'||row.name.length>1024)throw Error('目标名称无效');
    const ref=parseTarget(row.ref,i);if(byId.has(ref.id))throw Error('目标 ID 重复');byId.set(ref.id,ref);return {ref,name:row.name};
  });
  const seen=new Set<string>(),path=new Set<string>();
  function visit(key:string){
    if(path.has(key)||path.size>=96)throw Error('目标集合成环或过深');
    if(seen.has(key))return;
    const ref=byId.get(key);if(!ref)throw Error('目标成员缺失');
    path.add(key);for(const id of ref.members??[])visit(id);path.delete(key);seen.add(key);
  }
  visit(result.id);if(seen.size!==rows.length)throw Error('回执含未选取的目标');
  return {rows,id:result.id};
}
