import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BlockGroup,ReliefInput } from '../app/reliefFold'
import type { ReliefPaperGeometry } from '../app/reliefPaper'
import type { ReliefView } from '../app/reliefProjection'
import ReliefPaper from './ReliefPaper'
import './VoxelSequence.css'

interface Props {
  result: ReliefPaperGeometry
  input: ReliefInput
  batches: number[]
  blocks: BlockGroup[][]
  active: boolean
  view: ReliefView
  onView: (view:ReliefView)=>void
}
type Reply = {paper:ReliefPaperGeometry} | {error:string}
type Selection = {result:ReliefPaperGeometry; completed:number}

export default function VoxelSequence({result,input,batches,blocks,active,view,onView}:Props) {
  const total=batches.length
  const host=useRef<HTMLDivElement>(null)
  const [pane,setPane]=useState<Element|null>(null)
  // Keep controls out of the Stage transform, so panning never moves the timeline.
  useLayoutEffect(()=>setPane(host.current?.closest('.maze-pane')??null),[])
  const [step,select]=useState<Selection>({result,completed:total})
  const [answer,setAnswer]=useState<{step:Selection;reply:Reply}>()
  if(step.result!==result) {
    select({result,completed:total})
    setAnswer(undefined)
  }
  const completed=step.completed
  const groups=blocks[total-completed]??[]
  const sizes=groups.map(({width,depth,height,count})=>
    width+'×'+depth+'×'+height+(count>1?'（'+count+' 个）':''))
  const description=!completed?'展开纸张 · 按凸出的反序逐批查看':
    !groups.length?'本批折起双层支撑纸墙':'本批 '+sizes.join(' ＋ ')
  const choose=(n:number)=>select({result,completed:n})
  const expanded=useMemo<ReliefPaperGeometry|undefined>(()=>completed===0?{
    ...result,vertices:result.graph.vertices_coords.map(([x,y])=>[x,y,0]),
  }:undefined,[result,completed])
  const getInput=useEffectEvent(()=>input)
  useEffect(()=>{
    if(!active || !completed || completed===total || answer?.step===step) return
    let worker:Worker|undefined,closed=false
    function finish(reply:Reply) {
      if(closed) return
      closed=true
      worker?.terminate()
      setAnswer({step,reply})
    }
    const timer=window.setTimeout(()=>{
      try {
        worker=new Worker(new URL('../workers/voxelSequence.worker.ts',import.meta.url),{type:'module'})
        worker.onmessage=(event:MessageEvent<Reply>)=>finish(event.data)
        worker.onerror=e=>finish({error:e.message||'无法启动分批折叠计算。'})
        worker.onmessageerror=()=>finish({error:'无法读取本批折叠结果。'})
        worker.postMessage({input:getInput(),completed})
      } catch(e) {
        finish({error:e instanceof Error?e.message:'无法计算本批纸面。'})
      }
    },150)
    return ()=>{
      closed=true
      window.clearTimeout(timer)
      worker?.terminate()
    }
  },[active,step,total,answer])
  const reply=answer?.step===step?answer.reply:undefined
  const paper=completed===total?result:expanded??(reply && 'paper' in reply?reply.paper:undefined)
  const error=reply && 'error' in reply?reply.error:undefined
  const controls=<div className="voxel-sequence-controls" data-voxel-sequence="" data-batch={completed}
    data-state={paper?'ready':error?'error':'loading'} role="group" aria-label="分批折叠">
    <div className="voxel-sequence-steps">
      <button type="button" data-step="start" disabled={!completed} onClick={()=>choose(0)}>展开</button>
      <button type="button" data-step="prev" disabled={!completed} onClick={()=>choose(completed-1)}>上批</button>
      <output aria-label="已折批数">{completed} / {total}</output>
      <button type="button" data-step="next" disabled={completed===total} onClick={()=>choose(completed+1)}>下批</button>
      <button type="button" data-step="end" disabled={completed===total} onClick={()=>choose(total)}>最终</button>
    </div>
    <input type="range" min="0" max={total} step="1" value={completed} aria-label="已完成批数"
      onChange={e=>{const n=e.currentTarget.valueAsNumber;if(n!==completed)choose(n)}}/>
    <div className="voxel-sequence-caption" data-block-count={groups.reduce((n,r)=>n+r.count,0)} title={description}>
      {description}
    </div>
  </div>
  return <div className="voxel-sequence" ref={host}>
    <div className="voxel-sequence-paper">
      {paper?<ReliefPaper result={paper} view={view} onView={onView}/>:
        error?<div className="relief-process" role="alert">
          第 {completed} 批计算失败 · {error}
          <button type="button" onClick={()=>choose(completed)}>重试</button>
        </div>:<div className="relief-process" role="status">正在计算第 {completed} 批纸面…</div>}
    </div>
    {pane?createPortal(controls,pane):controls}
  </div>
}
