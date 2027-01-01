import {useEffect,useMemo,useRef,useState} from 'react';
import AppDialog from '../AppDialog';
import type {CoTree} from '../../app/corigami/protocol';
import {inspirationExamples,interpretIdea,type CoIdea} from '../../app/corigami/inspirationIdeas';
import {modelIdea} from '../../app/corigami/inspirationModel';
import './Inspiration.css';

interface Props {
  onClose:()=>void;
  onUse:(tree:CoTree,name:string)=>void;
}

export function Sketch({tree,small=false}:{tree:CoTree;small?:boolean}){
  const points=tree.nodes.map(({x,y,z})=>({x:x+.65*z,y:y+.36*z}));
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const left=Math.min(...xs),top=Math.min(...ys),w=Math.max(...xs)-left,h=Math.max(...ys)-top;
  const scale=Math.min(144/(w||1),102/(h||1));
  for(const p of points){p.x=80+(p.x-left-w/2)*scale;p.y=60+(p.y-top-h/2)*scale;}
  return <svg viewBox="0 0 160 120" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={small?4:1.6}>
    {tree.edges.map(({n1,n2})=><line key={n1+'-'+n2} x1={points[n1].x} y1={points[n1].y} x2={points[n2].x} y2={points[n2].y}/>)}
    {points.map(({x,y},i)=><circle key={i} cx={x} cy={y} r={small?6:3.4} fill={i===tree.root?'currentColor':'var(--ui-dialog-surface)'}/>)}
  </svg>;
}

export default function Inspiration({onClose,onUse}:Props){
  const examples=useMemo(inspirationExamples,[]);
  const [idea,setIdea]=useState<CoIdea|null>(examples[0]);
  const [description,setDescription]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const request=useRef<AbortController|null>(null);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  function stop(){
    request.current?.abort();
    request.current=null;
    setBusy(false);
  }
  function show(next:CoIdea|null){
    stop();
    setError('');
    setIdea(next);
  }
  async function generate(ai:boolean){
    const text=description.trim();
    show(null);
    if(!text){input.current?.focus();return;}
    const job=new AbortController();
    request.current=job;
    setBusy(ai);
    try{
      const result=ai?await modelIdea(text,job.signal):interpretIdea(text);
      if(!job.signal.aborted)setIdea(result);
    }catch(e){
      if(!job.signal.aborted)setError(e instanceof Error?e.message:'生成骨架失败。');
    }finally{
      if(request.current===job){request.current=null;setBusy(false);}
    }
  }
  return <AppDialog className="co-inspiration" title="创作起点" size="large" initialFocusRef={input}
    onClose={()=>{stop();onClose();}} busy={busy} footer={<>
      <span>仅创建可编辑的骨架副本。布局和折痕需另行生成。</span>
      <button type="button" onClick={()=>{stop();onClose();}}>取消</button>
      <button type="button" className="primary" disabled={!idea||busy}
        onClick={()=>{if(idea)onUse(idea.tree,idea.name);}}>新建骨架副本</button>
    </>}>
    <form className="co-inspiration-form" onSubmit={e=>{e.preventDefault();void generate(false);}}>
      <label>描述想法
        <input ref={input} type="text" value={description} onChange={e=>{setDescription(e.target.value);show(null);}}
          placeholder="六条分支，每枝长 3 格；或小猫，尾巴长 5 格"/>
      </label>
      <button type="submit" className="ui-button" disabled={!description.trim()||busy}>本机规则预览</button>
      <button type="button" className="ui-button" disabled={!busy&&!description.trim()}
        onClick={()=>busy?stop():void generate(true)}>{busy?'取消生成':'本机 AI 生成'}</button>
    </form>
    <p className="co-inspiration-note">本机规则按关键词匹配示例或分支数、调整格数。AI 仅在点击后使用已安装的浏览器模型，不下载模型或上传作品。</p>
    <div className="co-inspiration-layout">
      <div className="co-inspiration-examples" role="group" aria-label="可编辑骨架示例">
        {examples.map(example=><button key={example.name} type="button" aria-pressed={example===idea}
          onClick={()=>{setDescription('');show(example);}}>
          <Sketch tree={example.tree} small/>{example.name}
        </button>)}
      </div>
      <div className="co-inspiration-preview" aria-live="polite">
        {idea?<><Sketch tree={idea.tree}/>
          <strong>{idea.name}</strong>
          <span>{idea.source} · {idea.tree.nodes.length} 个节点 · {idea.tree.edges.length} 条骨枝</span>
          {idea.detail&&<span>{idea.detail}</span>}
          {idea.reference&&<small>Google DeepMind · COrigami<br/>{idea.reference} · 节点汉化{idea.detail?'、长度调整':''}<br/>Apache-2.0 · CC BY 4.0</small>}
        </>:error?<p role="alert">{error}</p>:<p>{busy?'本机 AI 正在生成骨架…':'选择一个示例，或输入描述后预览骨架。'}</p>}
      </div>
    </div>
  </AppDialog>;
}
