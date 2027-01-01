import earcut from 'earcut'
import type { ReliefView } from './reliefProjection'

type V = [number, number, number]
export interface ReliefPaperGeometry {
  vertices: V[]
  faces: number[][]
  unit: number
  graph: { vertices_coords: [number, number][] }
}

export function paperMesh({ vertices, faces, unit, graph }: ReliefPaperGeometry) {
  const triangles: number[] = [], edges: number[] = []
  const seen = new Set<number>()
  for (const face of faces) {
    // A rigid fold preserves the triangulation of each planar (possibly concave) CP face.
    const indices = earcut(face.flatMap(i => graph.vertices_coords[i]))
    if (!indices.length) throw new Error('纸面三角化失败')
    for (const i of indices) triangles.push(face[i])
    face.forEach((a,i) => {
      const b = face[(i+1)%face.length]
      const key = Math.min(a,b)*vertices.length + Math.max(a,b)
      if (!seen.has(key)) edges.push(a,b)
      seen.add(key)
    })
  }
  return { vertices, triangles, edges, unit }
}

export function paperSize(w: number, h: number, ratio: number) {
  const k = Math.min(ratio, 3072 / Math.max(w,h), Math.sqrt(1_500_000 / (w*h)))
  return [Math.max(1,Math.floor(w*k)),Math.max(1,Math.floor(h*k))] as const
}

export function renderPaper(mesh: ReturnType<typeof paperMesh>, view: ReliefView, image: ImageData, options?: {showEdges:boolean}) {
  const { width: w, height: h, data } = image
  const { vertices, triangles, edges, unit } = mesh
  const letter = options !== undefined
  const yaw = view.yaw*Math.PI/180, pitch = view.pitch*Math.PI/180
  const c = Math.cos(yaw), s = Math.sin(yaw), p = Math.sin(pitch), q = Math.cos(pitch)
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  const points = vertices.map(([x,y,z]): V => {
    const u = c*x-s*y, along = s*x+c*y, v = along*p-z*q
    left = Math.min(left,u)
    right = Math.max(right,u)
    top = Math.min(top,v)
    bottom = Math.max(bottom,v)
    return [u,v,along*q+z*p]
  })
  const scale = .9*Math.min(w/(right-left),h/(bottom-top))
  if (!Number.isFinite(scale)) return
  for (const v of points) {
    v[0] = (v[0]-(left+right)/2)*scale+(w-1)/2
    v[1] = (v[1]-(top+bottom)/2)*scale+(h-1)/2
    v[2] *= scale
  }
  data.fill(0)
  const depth = new Float64Array(w*h).fill(-Infinity)
  // Tie coplanar surfaces by CP order, independent of camera and reconstruction noise.
  const eps = unit*scale*1e-6
  for (let i=0; i<triangles.length; i+=3) {
    const a = points[triangles[i]], b = points[triangles[i+1]], d = points[triangles[i+2]]
    const ax = a[0], ay = a[1]
    const bx = b[0]-ax, by = b[1]-ay, bz = b[2]-a[2]
    const dx = d[0]-ax, dy = d[1]-ay, dz = d[2]-a[2]
    const nx = by*dz-bz*dy, ny = bz*dx-bx*dz, nz = bx*dy-by*dx
    if (Math.abs(nz)<1e-8) continue
    const normal = Math.hypot(nx,ny,nz)*Math.sign(nz)
    const light = Math.max(0, (.65*nz-.4*nx-.6*ny)/normal)
    const horizontal = (ny*(-q)+nz*p)/normal
    const level = vertices[triangles[i]][2]/unit
    const color = horizontal > .999 && Math.abs(level)<1e-6 ? (letter ? [243,238,218] : [246,241,223])
      : horizontal < -.999 ? [213,201,173]
      : horizontal > .999 ? (letter ? [96,192,163] : [148,215,197]) : [49,130,120]
    const shade = letter && Math.abs(horizontal)>.999 ? (light-.65)*14
      : (light-.5)*85 + (horizontal > .999 ? Math.min(15,level*2) : 0)
    const x0 = Math.max(0,Math.ceil(Math.min(ax,b[0],d[0])))
    const x1 = Math.min(w-1,Math.floor(Math.max(ax,b[0],d[0])))
    const y0 = Math.max(0,Math.ceil(Math.min(ay,b[1],d[1])))
    const y1 = Math.min(h-1,Math.floor(Math.max(ay,b[1],d[1])))
    for (let y=y0; y<=y1; y++) for (let x=x0; x<=x1; x++) {
      const u = ((x-ax)*dy-(y-ay)*dx)/nz
      const v = ((y-ay)*bx-(x-ax)*by)/nz
      if (u < -1e-8 || v < -1e-8 || u+v > 1+1e-8) continue
      const z = a[2]+bz*u+dz*v, k = y*w+x
      if (z<=depth[k]+eps) continue
      depth[k] = z
      data[4*k] = color[0]+shade
      data[4*k+1] = color[1]+shade
      data[4*k+2] = color[2]+shade
      data[4*k+3] = 255
    }
  }
  if (options?.showEdges === false) {
    // Outline the silhouette even when the folds on the skirt are hidden.
    for(let k=w+1;k<w*h-w-1;k++){
      if(data[4*k+3]&&(!data[4*(k-1)+3]||!data[4*(k+1)+3]||!data[4*(k-w)+3]||!data[4*(k+w)+3])){
        data.set([119,148,135,255],4*k)
      }
    }
    return
  }
  // Stroke only real paper boundaries and folds, never triangulation diagonals.
  for (let i=0; i<edges.length; i+=2) {
    const a = points[edges[i]], b = points[edges[i+1]]
    const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2]
    const steps = Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)))
    for (let j=0; j<=steps && steps; j++) {
      const t = j/steps, x = Math.round(a[0]+dx*t), y = Math.round(a[1]+dy*t)
      const k = y*w+x
      if (a[2]+dz*t+Math.min(.75,unit*scale*.02)+eps<depth[k]) continue
      data.set([36,82,78,255],4*k)
    }
  }
}
