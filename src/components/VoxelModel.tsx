import { useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ReliefGrid } from '../app/reliefGrid'
import type { ReliefView } from '../app/reliefProjection'
import { corners, voxelClick, voxelCover, voxelFrame, voxelHit, voxelPointer, voxelScene, voxelTarget, type VoxelPress } from '../app/voxelProjection'
import './VoxelModel.css'

interface Props {
  grid: ReliefGrid
  view: ReliefView
  onView: (view:ReliefView)=>void
  onVoxel: (x:number,y:number,z:number,remove:boolean)=>void
  disabled?: boolean
  grouped?: boolean
  layer?: number
  resetKey?: number
}

export default function VoxelModel({ grid, view, onView, onVoxel, disabled, grouped=false, layer, resetKey }: Props) {
  const scene=useMemo(()=>voxelScene(grid,view,grouped),[grid,view.pitch,view.yaw,grouped])
  const key=grid.width+'x'+grid.height+'/'+resetKey
  const [reserve,lock]=useState({key,fit:0})
  const frame=voxelFrame(scene,reserve.key===key?reserve.fit:0,layer)
  const {left,top,width,height,fit}=frame
  const box=[left,top,width,height].join(' ')
  useLayoutEffect(()=>{lock({key,fit})},[key,fit])
  const ref=useRef<HTMLCanvasElement>(null)
  const drag=useRef<VoxelPress|null>(null)
  const cursor=useRef<{x:number;y:number;remove:boolean}|null>(null)
  const [hover,setHover]=useState<{hit:typeof scene.faces[number];remove:boolean}>()
  const hit=hover?.hit
  const target=useMemo(()=>hover && voxelTarget(grid,hover.hit,hover.remove,layer),[grid,hover,layer])
  const add=target && !target.error && !hover?.remove
  const raised=add && hit?.face==='ground' && target.z>0
  const maskId=useId()
  const cover=useMemo(()=>{
    if(!hover || !target) return ''
    if(add) return voxelCover(scene,target)
    return hover.hit.z>=0 ? voxelCover(scene,hover.hit) : ''
  },[scene,hover,target,add])
  function highlight(x:number,y:number,remove:boolean) {
    cursor.current={x,y,remove}
    const canvas=ref.current!
    const clip=canvas.closest('.maze-viewport')?.getBoundingClientRect()
    const outside=clip && (x<clip.left || y<clip.top || x>=clip.right || y>=clip.bottom)
    const point=!outside && voxelPointer(frame,canvas.getBoundingClientRect(),x,y)
    const face=!disabled && point ? voxelHit(scene,...point) : undefined
    setHover(old=>old?.hit===face && old?.remove===remove?old:face?{hit:face,remove}:undefined)
    return face
  }
  function clear() {
    cursor.current=null
    setHover(undefined)
  }
  function cancel() {
    drag.current=null
    clear()
  }
  useLayoutEffect(()=>{
    function escape(e:KeyboardEvent) {
      if(e.key==='Escape' && drag.current) cancel()
    }
    window.addEventListener('blur',cancel)
    window.addEventListener('keydown',escape)
    return ()=>{
      window.removeEventListener('blur',cancel)
      window.removeEventListener('keydown',escape)
    }
  },[])
  useLayoutEffect(()=>{
    const canvas=ref.current!
    function draw() {
      const style=getComputedStyle(canvas)
      const w=parseFloat(style.width),h=parseFloat(style.height)
      if(!w||!h) return
      const ratio=Math.min(Math.max(2,window.devicePixelRatio),4096/Math.max(w,h),Math.sqrt(4000000/(w*h)))
      canvas.width=Math.max(1,Math.round(w*ratio))
      canvas.height=Math.max(1,Math.round(h*ratio))
      const ctx=canvas.getContext('2d')!
      const scale=Math.min(w/width,h/height)
      const sx=scale*canvas.width/w,sy=scale*canvas.height/h
      ctx.setTransform(sx,0,0,sy,canvas.width/2-(left+width/2)*sx,canvas.height/2-(top+height/2)*sy)
      ctx.lineWidth=Math.max(.016,.85/(scale*ratio))
      ctx.lineJoin='round'
      if(grouped) ctx.lineCap='round'
      for(const face of scene.faces) {
        const points=corners(face)
        const [a,b,c,d]=points
        ctx.beginPath()
        ctx.moveTo(...a)
        ctx.lineTo(...b)
        ctx.lineTo(...c)
        ctx.lineTo(...d)
        ctx.closePath()
        ctx.fillStyle=face.fill
        ctx.fill()
        if(face.edges) {
          ctx.strokeStyle=face.fill
          ctx.stroke()
          ctx.beginPath()
          for(let i=0;i<4;i++) if(face.edges[i]) {
            ctx.moveTo(...points[i])
            ctx.lineTo(...points[(i+1)%4])
          }
        }
        ctx.strokeStyle=face.z<0?'#b1c3b9':'#286c63'
        ctx.stroke()
      }
      const last=cursor.current
      if(last && !drag.current) highlight(last.x,last.y,last.remove)
    }
    draw()
    let lastWidth=canvas.clientWidth,lastHeight=canvas.clientHeight
    const observer=new ResizeObserver(()=>{
      if(canvas.clientWidth!==lastWidth || canvas.clientHeight!==lastHeight) {
        lastWidth=canvas.clientWidth
        lastHeight=canvas.clientHeight
        draw()
      }
    })
    observer.observe(canvas)
    return ()=>observer.disconnect()
  },[scene,disabled,grouped,box])
  function abort(e:PointerEvent<HTMLCanvasElement>) {
    if(drag.current?.id===e.pointerId) cancel()
  }
  return <div className="voxel-model">
    <canvas data-voxel-model="" ref={ref} aria-label="方块搭建，点击外露面添加方块，右键删除，拖动旋转"
      data-box={box} data-fit={fit} data-target-error={target?.error||undefined}
      data-x={hit?.x} data-y={hit?.y} data-z={hit?.z} data-face={hit?.face}
      data-target-x={target?.x} data-target-y={target?.y} data-target-z={target?.z}
      onContextMenu={e=>{e.preventDefault();e.stopPropagation()}}
      onPointerDown={e=>{
        if(e.defaultPrevented || !e.isPrimary || (e.button!==0 && e.button!==2) || drag.current) return
        e.preventDefault()
        const remove=e.button===2||e.shiftKey
        const hit=highlight(e.clientX,e.clientY,remove)
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,button:e.button,view,moved:false,remove,layer,hit}
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e=>{
        const start=drag.current
        if(!start) {
          if(!disabled && !e.buttons && e.isPrimary) highlight(e.clientX,e.clientY,e.shiftKey)
          return
        }
        if(start.id!==e.pointerId) return
        const dx=e.clientX-start.x, dy=e.clientY-start.y
        if(!start.moved && Math.hypot(dx,dy)<4) return
        if(!start.moved) clear()
        start.moved=true
        onView({yaw:(start.view.yaw-dx*.45)%360,pitch:Math.min(90,Math.max(-90,start.view.pitch+dy*.35))})
      }}
      onPointerUp={e=>{
        const start=drag.current
        if(!start || start.id!==e.pointerId) return
        drag.current=null
        const face=highlight(e.clientX,e.clientY,e.shiftKey)
        if(e.pointerType==='touch') clear()
        if(disabled || !face || !voxelClick(start,e,face,layer)) return
        const t=voxelTarget(grid,face,start.remove,layer)
        if(!t.error) onVoxel(t.x,t.y,t.z,start.remove)
      }}
      onLostPointerCapture={abort}
      onPointerCancel={abort}
      onPointerLeave={clear}
      onWheel={cancel}
    />
    {hover && target && <>
      <svg viewBox={box} aria-hidden="true"
        stroke={target.error || hover.remove?'#b44936':'#b67b35'}
        fill={target.error || hover.remove?'#f57557':'#ffcc63'} strokeWidth=".036">
        {cover && <defs><mask id={maskId} maskUnits="userSpaceOnUse" x={left} y={top} width={width} height={height} stroke="none">
          <rect x={left} y={top} width={width} height={height} fill="white"/>
          <path d={cover} fill="black"/>
        </mask></defs>}
        {raised && <>
          <polygon points={corners(hover.hit).join(' ')} fillOpacity=".38"/>
          <polyline points={[0,target.z].map(z=>scene.point(target.x+.5,target.y+.5,z)).join(' ')}
            fill="none" strokeDasharray=".1 .07" data-voxel-guide=""/>
        </>}
        <g mask={cover?'url(#'+maskId+')':undefined}>
        {!add && <polygon points={corners(hover.hit).join(' ')} fillOpacity=".65"/>}
        {add && scene.visible.map(({normal:[dx,dy,dz],a,b,face})=>{
          const origin=scene.point(target.x+Math.max(dx,0),target.y+Math.max(dy,0),target.z+Math.max(dz,0))
          return <polygon key={face} data-preview-face={face} points={corners({origin,a,b}).join(' ')} fillOpacity=".36"/>
        })}
        </g>
      </svg>
      {target.error ? <span role="status">{target.error}</span> :
        (raised || grouped && hover.hit.z>=0) && <span className="voxel-height">
          {raised?'放至第 '+(target.z+1)+' 层':'第 '+(hover.hit.z+1)+' 层'}
        </span>}
    </>}
  </div>
}
