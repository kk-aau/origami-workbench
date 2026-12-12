import {useCallback,useState,type RefObject} from 'react';
import type {SimulationImageCapture,SimulatorBridge} from '../engine/simulator';

type SaveImage=(capture:SimulationImageCapture,name:string,signal?:AbortSignal)=>Promise<void>;
type Figure={capture:SimulationImageCapture;name:string};
export type SaveAnimationFigures=(figures:Figure[],signal?:AbortSignal)=>Promise<void>;
type Source='before'|'after';
type Point=Figure&{tick:number;source?:Source};
const pointKey=(p:Pick<Point,'tick'|'source'>)=>(p.source??'')+':'+p.tick;
const pointLabel=(p:Pick<Point,'tick'|'source'>)=>(p.source==='before'?'操作前 ':p.source==='after'?'操作后 ':'')+p.tick/100+'%';
export function replaceSimulationFigurePoint(points:Point[],point:Point):Point[]{
  return [...points.filter(p=>pointKey(p)!==pointKey(point)),point]
    .sort((a,b)=>Number(a.source==='after')-Number(b.source==='after')||a.tick-b.tick);
}

/** Freeze the view when marking a point. Later seeks and camera edits only
 * affect the next capture. Batch insertion receives the same vector artwork
 * as the single-image action. */
export function useDiagramAnimationCaptures({
  bridge,task,progress,title,source,ready,pauseAtFrame,close,saveFigures,
}:{
  bridge:RefObject<SimulatorBridge|null>;task:RefObject<AbortController|null>;
  progress:number;title:string;source?:Source;ready:boolean;pauseAtFrame:()=>void;close:()=>void;
  saveFigures?:SaveAnimationFigures;
}){
  const [points,setPoints]=useState<Point[]>([]),[activity,setActivity]=useState<'capture'|'insert'|null>(null);
  const [error,setError]=useState(''),[saved,setSaved]=useState(0);
  const busy=activity!==null,tick=Math.round(progress*10000),name=`${title} · ${pointLabel({tick,source})}`;
  const reset=useCallback(()=>{
    task.current?.abort();task.current=null;
    setPoints([]);setSaved(0);setActivity(null);setError('');
  },[task]);

  async function run(kind:'capture'|'insert',action:(signal:AbortSignal,connection:SimulatorBridge)=>Promise<void>){
    const connection=bridge.current;
    if(!ready||!connection||task.current)return;
    const controller=new AbortController();
    task.current=controller;setActivity(kind);setError('');setSaved(0);
    try{await action(controller.signal,connection);}
    catch(reason){
      if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'无法生成图片，请重试。');
    }finally{
      if(task.current===controller){task.current=null;setActivity(null);}
    }
  }
  function capture(save?:SaveImage,closeAfter=true){
    if(!save)return;
    return run('capture',async(signal,connection)=>{
      pauseAtFrame();
      const image=await connection.captureImage({signal,trimTransparent:true,vectorFrame:true});
      if(signal.aborted)return;
      await save(image,name,signal);
      if(closeAfter&&!signal.aborted)close();
    });
  }
  function add(){
    void capture(async(image,caption)=>{
      const point={tick,source,capture:image,name:caption};
      setPoints(previous=>replaceSimulationFigurePoint(previous,point));
    },false);
  }
  function generate(){
    if(!saveFigures||!points.length)return;
    void run('insert',async(signal)=>{
      pauseAtFrame();
      await saveFigures(points,signal);
      if(!signal.aborted){setPoints([]);setSaved(points.length);}
    });
  }
  const alreadyMarked=points.some(p=>p.tick===tick&&p.source===source);
  const controls=saveFigures&&<div className="diagram-animation-points" role="group" aria-label="过程图点位">
    <strong>过程图点位</strong>
    <button type="button" disabled={!ready||busy} onClick={add} title="记录当前折叠进度和视角">{alreadyMarked?'更新当前点位':'添加当前点位'}</button>
    {points.length>0&&<>
      <div className="diagram-animation-markers">{points.map(p=><button type="button" key={pointKey(p)} disabled={busy}
        aria-label={`移除 ${pointLabel(p)} 点位`} title={`移除 ${pointLabel(p)} 点位`}
        onClick={()=>setPoints(previous=>previous.filter(item=>pointKey(item)!==pointKey(p)))}>{pointLabel(p)} <span aria-hidden="true">×</span></button>)}</div>
      <button type="button" className="diagram-animation-generate" disabled={!ready||busy} onClick={generate}>生成 {points.length} 张过程图</button>
    </>}
    {saved>0&&<span role="status">已生成 {saved} 张过程图</span>}
  </div>;
  return {busy,inserting:activity==='insert',error,capture,controls,reset};
}
