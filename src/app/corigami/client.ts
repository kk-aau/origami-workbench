import {readMesh} from './mesh';
import {currentSolution, edgeKey, operationKey, sourceKey, type CoDocument, type CoInput, type CoOperation, type CoRawResult, type CoReply, type CoRequest, type CoSolution} from './protocol';

const phases: Record<string,string> = {
  loading:'准备本地引擎',prepare:'检查骨架',pack:'搜索方格布局',stack:'构造堆叠布局',
  solve:'求解山谷与平折',mesh:'建立纸面对应',shape:'整形',
};
function readable(message:string){
  const lines=message.trim().split('\n').map(line=>line.trim()).filter(Boolean);
  const last=lines.at(-1)??'计算没有返回有效结果。';
  return last.replace(/^(?:ValueError|RuntimeError|TypeError|Error):\s*/,'');
}

export type Notify=(text:string)=>void;
const cancelled=()=>new DOMException('已停止计算。','AbortError');

/** One dedicated worker per open editor. A stopped WASM VM is discarded.
 * The next run is rebuilt from source, never from a mutable Python session. */
export class CoEngine {
  private sequence=0;
  private vm:Worker|null=null;
  private stopActive:(()=>void)|null=null;
  constructor(private readonly create=()=>new Worker(import.meta.env.BASE_URL+'corigami/worker.js',{name:'COrigami'})){}
  close(){
    this.stopActive?.();
    this.vm?.terminate();
    this.vm=null;
  }
  request(input:CoInput, signal:AbortSignal, notify:Notify):Promise<CoRawResult>{
    if(signal.aborted)return Promise.reject(cancelled());
    if(this.stopActive)return Promise.reject(Error('请先停止当前计算。'));
    return new Promise<CoRawResult>((resolve,reject)=>{
      const worker=this.vm??=this.create(),id=++this.sequence;
      let settled=false;
      const done=(discard=false)=>{
        settled=true;
        worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;
        signal.removeEventListener('abort',cancel);
        this.stopActive=null;
        if(discard){worker.terminate();this.vm=null;}
      };
      const fail=(error:unknown,discard=true)=>{
        if(settled)return;
        done(discard);reject(error);
      };
      const cancel=()=>fail(cancelled());
      this.stopActive=cancel;
      signal.addEventListener('abort',cancel,{once:true});
      worker.onerror=e=>fail(Error(e.message||'本地折纸引擎无法启动，请检查离线资源是否完整。'));
      worker.onmessageerror=()=>fail(Error('无法读取计算结果，原设计已保留。'));
      worker.onmessage=({data}:MessageEvent<CoReply>)=>{
        if(settled||worker!==this.vm||!data||data.id!==id)return;
        if(data.type==='progress'){
          notify(data.detail||phases[data.stage]||'正在计算');
        }else if(data.type==='error'){
          console.warn('[COrigami]',data.stage,data.message);
          fail(Error((phases[data.stage??'']||'本地计算')+'失败。'+readable(data.message)),data.stage==='loading');
        }else if(data.type==='result'){
          done();resolve(data.result);
        }else fail(Error('计算线程返回了无法识别的消息。'));
      };
      try{worker.postMessage({id,type:'run',input} satisfies CoRequest);}
      catch(error){fail(error);}
    });
  }
}

export function buildInput(doc:CoDocument,operations:CoOperation[],reuse:boolean):CoInput{
  if(!doc.tree.edges.length)throw Error('请先画出骨架。在画布上点一下建立根节点，再从根节点接出分支。');
  const valid=new Set(doc.tree.edges.map(edgeKey));
  const enabled=operations.filter(o=>o.enabled);
  for(const [i,op] of enabled.entries()){
    if(op.kind==='pose'){
      if(i!==0)throw Error('自动姿态必须放在整形操作的第一步。');
    }else if(!valid.has(op.target))throw Error('第 '+(operations.indexOf(op)+1)+' 项整形引用的分支已删除或分割，请更换目标或停用该项。');
  }
  const prior=reuse?currentSolution(doc):undefined;
  return {tree:doc.tree,strategy:doc.strategy,operations,...(doc.options&&{options:doc.options}),...(prior?.state&&{resume:prior.state}),
    ...(prior?.moves?.length&&{moves:prior.moves})};
}

/** Validate both frames before committing either to the author document. */
export function decodeSolution(input:CoInput,answer:CoRawResult):CoSolution{
  if(!answer||!['pack','stack'].includes(answer.strategy)||!Array.isArray(answer.warnings))throw Error('布局结果不完整。');
  const base=readMesh(answer.base),shaped=answer.shaped?readMesh(answer.shaped):undefined;
  if(!base.angles.some(a=>a!==0)||base.faces.length<2)throw Error('候选仅有纸边，未形成可以折叠的基形。');
  if(!base.faceRegions.some(r=>r!==null))throw Error('求解结果缺少纸面与骨架的对应关系。');
  if(input.operations.some(op=>op.enabled)&&!shaped)throw Error('整形没有返回新的纸面，已保留上一次结果。');
  const ids=new Set(input.tree.edges.map(edgeKey));
  for(const view of [base,shaped])if(view)for(const region of view.regions){
    if(region.sticks.some(key=>!ids.has(key)))throw Error('生成的纸瓣引用了未知分支，结果未写入工程。');
  }
  return {
    base,...(shaped&&{shaped}),strategy:answer.strategy,global:answer.global,
    ...(answer.contours&&{contours:answer.contours}),
    ...(answer.seams?.length&&{seams:answer.seams}),...(input.moves?.length&&{moves:input.moves}),
    warnings:answer.warnings,...(answer.state&&{state:answer.state}),
    sourceKey:sourceKey(input.tree,input.strategy,input.options),operationKey:operationKey(input.operations,input.options),
  };
}

