import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReliefView } from '../app/reliefProjection'
import { paperMesh, paperSize, renderPaper, type ReliefPaperGeometry } from '../app/reliefPaper'

interface Props {
  showEdges?: boolean
  result: ReliefPaperGeometry
  view: ReliefView
  onView: (view: ReliefView) => void
}

export default function ReliefPaper({ result, view, onView, showEdges }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; view: ReliefView } | null>(null)
  const [error, setError] = useState('')
  const mesh = useMemo(() => {
    try { return paperMesh(result) }
    catch { return null }
  }, [result])
  useLayoutEffect(() => {
    const el = canvas.current!
    let frame = 0
    const draw = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!mesh || !el.clientWidth || !el.clientHeight) return
        try {
          const [w,h] = paperSize(el.clientWidth,el.clientHeight,Math.max(1.5,window.devicePixelRatio))
          if (el.width !== w || el.height !== h) {
            el.width = w
            el.height = h
          }
          const ctx = el.getContext('2d')
          if (!ctx) throw new Error()
          const image = ctx.createImageData(w,h)
          renderPaper(mesh,view,image,showEdges===undefined?undefined:{showEdges})
          ctx.putImageData(image,0,0)
          setError('')
        } catch {
          setError('无法绘制折后纸面，请切换至目标视图。')
        }
      })
    }
    const observer = new ResizeObserver(draw)
    observer.observe(el)
    draw()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [mesh,view.yaw,view.pitch,showEdges])
  return <div style={{ width:'100%', height:'100%', position:'relative' }}>
    <canvas data-relief-paper="" aria-label="实际折后纸面，左键拖动旋转查看正反面" ref={canvas}
      style={{ display:'block', width:'100%', height:'100%', cursor:'grab', touchAction:'none',
        visibility: mesh && !error ? 'visible' : 'hidden' }}
      onPointerDown={event => {
        if (event.button !== 0 || event.defaultPrevented || drag.current) return
        drag.current = { id:event.pointerId, x:event.clientX, y:event.clientY, view }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={event => {
        const start = drag.current
        if (!start || start.id !== event.pointerId) return
        onView({
          yaw:(start.view.yaw-(event.clientX-start.x)*.45)%360,
          pitch:Math.max(-90,Math.min(90,start.view.pitch+(event.clientY-start.y)*.35)),
        })
      }}
      onLostPointerCapture={event => {
        if (drag.current?.id === event.pointerId) drag.current = null
      }}
    />
    {(!mesh || error) && <div role="alert" style={{ position:'absolute', inset:0, display:'grid', placeItems:'center' }}>
      {mesh ? error : '折后纸面三角化失败，请检查折痕。'}
    </div>}
  </div>
}
