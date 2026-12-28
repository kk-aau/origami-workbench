// Run this harness only in a fresh browser profile, then reopen with ?reopen.
import {browserRequest} from '../../src/app/browserApi';
import {browserSolutionRequest} from '../../src/app/browserPatternSolutions';
import {browserMutate} from '../../src/app/browserStorage';
import {blankPattern} from '../../src/app/pattern/model';
import type {PatternSolutionInput,PatternSolutionRecord,PatternSolutionSummary} from '../../src/app/pattern/solutionSchema';
import {blankDoc,line} from '../../src/app/state';

const path='pattern-solutions',checks:string[]=[];
function list(){
  return browserSolutionRequest(path,'GET',undefined) as Promise<{items:PatternSolutionSummary[];invalid:number}>;
}
function solutionRequest(route:string,method:'GET'):Promise<PatternSolutionRecord>;
function solutionRequest(route:string,method:'POST',input:unknown,signal?:AbortSignal):Promise<PatternSolutionSummary>;
function solutionRequest(route:string,method:'GET'|'POST',input?:unknown,signal?:AbortSignal){
  return browserSolutionRequest(route,method,input,signal);
}
function check(value:unknown,label:string){
  if(!value)throw Error(label);
  checks.push(label);
}
async function rejects(operation:Promise<unknown>,label:string,status?:number){
  try{await operation;}
  catch(error){
    check(!status||(error as {status?:number}).status===status,label);
    return;
  }
  throw Error('操作未被拦截 · '+label);
}
function fixture():PatternSolutionInput{
  const mesh:PatternSolutionInput['mesh']={vertices:[[0,0],[1,0],[1,1],[0,1]],faces:[[0,1,2,3]]};
  const source=blankPattern();
  source.points=mesh.vertices.map(([x,y],i)=>({id:'p'+i,x,y}));
  source.faces=[{id:'f0',points:source.points.map(p=>p.id)}];
  source.variables=[{name:'w',value:1}];
  source.layout={'v:w':[2,3]};
  const cp=blankDoc('对折',100,100);
  delete cp.objects;
  cp.segments.push(line([50,0],[50,100],'V'));
  return {format:'zhezhi-pattern-solution',version:1,id:crypto.randomUUID(),name:'同名副本',source,cp,mesh,
    front:[[[0,0],[50,0]],[[50,0],[50,100]],[[50,100],[0,100]],[[0,100],[0,0]]]};
}

async function run(){
  if(location.search==='?reopen'){
    const {id,revision,item}=JSON.parse(localStorage.getItem('test-pattern-reopen')!);
    const record=await solutionRequest(path+'/'+id+'?revision='+revision,'GET');
    check(record.summary.archived&&record.summary.revision===revision,'关闭浏览器后归档状态与版本保留');
    check(JSON.stringify(record.item)===JSON.stringify(item),'重开后源稿、母网、CP、正面线段保持一致');
    const reopened=await solutionRequest(path+'/'+id+'/archive','POST',{revision,archived:false});
    check(!reopened.archived&&revision!==reopened.revision,'从归档恢复生成新版本');
    return;
  }
  const input=fixture(),id=input.id,entry=path+'/'+id;
  check((await list()).items.length===0,'空库无预置方案');
  const project=await browserRequest('projects','POST',{id,doc:input.cp});
  const [saved,repeat]=await Promise.all([solutionRequest(path,'POST',input),solutionRequest(path,'POST',input)]);
  check(saved.revision===repeat.revision,'并发提交同一方案只生成一个版本');
  check(saved.id===id&&saved.faces===1&&saved.segments===5&&!saved.archived,'保存后摘要与母网、CP 对应');
  const {item}=await solutionRequest(entry,'GET');
  check(item.cp.segments[4].assignment==='V'&&item.source.variables[0].value===1&&item.front.length===4,'有效载荷保留');
  item.cp.segments[4].assignment='M';
  check((await solutionRequest(entry,'GET')).item.cp.segments[4].assignment==='V','修改读回副本不会改写方案');
  await rejects(solutionRequest(path,'POST',{...input,name:'覆盖'}),'同编号异内容不能覆盖',409);
  const second=fixture();
  second.front=[];
  second.cp.segments[4]=line([50,0],[50,100],'M');
  const other=await solutionRequest(path,'POST',second);
  check(saved.id!==other.id&&saved.meshKey===other.meshKey&&/^[0-9a-f]{64}$/.test(saved.meshKey??''),'同名同母网、不同 CP 可并存');
  check((await solutionRequest(path+'/'+other.id,'GET')).item.front.length===0,'无折后线段的方案保留空预览');
  const archive=()=>solutionRequest(entry+'/archive','POST',{revision:saved.revision,archived:true});
  const concurrent=await Promise.allSettled([archive(),archive()]);
  check(concurrent.filter(r=>r.status==='fulfilled').length===1&&concurrent.some(r=>r.status==='rejected'&&r.reason.status===409),'并发归档仅一个版本提交成功');
  const archived=await solutionRequest(path,'POST',input);
  check(archived.archived&&saved.revision!==archived.revision,'重复提交不取消归档');
  const retry=await solutionRequest(entry+'/archive','POST',{revision:archived.revision,archived:true});
  check(retry.revision===archived.revision&&retry.updated===archived.updated,'重复归档不更新版本');
  await rejects(solutionRequest(entry+'?revision='+saved.revision,'GET'),'拒绝过期版本读取',409);
  await rejects(solutionRequest(entry+'/archive','POST',{revision:archived.revision,archived:false,name:'覆盖'}),'拒绝通过归档夹带修改内容',400);
  await rejects(archive(),'拒绝过期归档',409);
  await rejects(solutionRequest(entry,'POST',{delete:true}),'禁止永久删除',405);
  await rejects(solutionRequest(path+'/'+crypto.randomUUID(),'GET'),'未找到的方案',404);
  await rejects(solutionRequest(path,'POST',{...fixture(),cp:{...input.cp,segments:input.cp.segments.slice(0,4)}}),'拒绝没有山谷折线的 CP',400);
  await rejects(solutionRequest(path,'POST',{...fixture(),mesh:{...input.mesh,faces:[[0,1,10]]}}),'拒绝非法母网',400);
  await rejects(solutionRequest(path,'POST',{...fixture(),cp:{...input.cp,name:'纸'.repeat(11*1024*1024)}}),'按 UTF-8 字节拒绝超过 32 MiB 的方案',413);
  await rejects(solutionRequest(path,'POST',fixture(),AbortSignal.abort()),'取消时不写入');
  await rejects(browserRequest('tessellate','POST',{}),'没有模拟生成器',501);
  const original=IDBObjectStore.prototype.put;
  try{
    IDBObjectStore.prototype.put=function(){throw new DOMException('Quota exceeded','QuotaExceededError');};
    await rejects(solutionRequest(path,'POST',fixture()),'写入失败无成功回执');
  }finally{IDBObjectStore.prototype.put=original;}
  // A write acknowledged by IndexedDB is not sufficient if the stored bytes no longer match.
  try{
    IDBObjectStore.prototype.put=function(value,key){
      return original.call(this,{...value,archived:!value.archived},key!);
    };
    await rejects(solutionRequest(path,'POST',fixture()),'读回校验失败不能回报成功');
  }finally{IDBObjectStore.prototype.put=original;}
  const bad=crypto.randomUUID();
  await browserMutate('pattern-solution:'+bad,()=>({value:{text:'bad'},result:null}));
  const result=await list();
  check(result.invalid===2&&result.items.length===2&&result.items[0].id===id&&result.items[0].archived,'损坏条目隔离、列表按更新时间倒序且包含归档');
  await rejects(solutionRequest(path+'/'+bad,'GET'),'损坏条目不可读取',400);
  check((await browserRequest('projects/'+id,'GET')).revision===project.revision,'独立于同编号工程');
  const record=await solutionRequest(entry,'GET');
  localStorage.setItem('test-pattern-reopen',JSON.stringify({id,revision:archived.revision,item:record.item}));
}

try{
  await run();
  document.getElementById('result')!.textContent=JSON.stringify({passed:true,checks},null,2);
}catch(error){
  document.getElementById('result')!.textContent=JSON.stringify({passed:false,checks,error:error instanceof Error?error.stack:String(error)},null,2);
}
