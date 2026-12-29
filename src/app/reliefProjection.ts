import { hasVoxel, type ReliefGrid } from './reliefGrid'

export interface ReliefView { yaw: number; pitch: number }

// Keep the four edges in voxelScene corner order (YZ, ZX or XY). A neighbour
// continues the plane only if its matching face is also exposed at this level.
export function blockEdges(grid: ReliefGrid, x: number, y: number, z: number,
  dx: number, dy: number, dz: number): boolean[] {
  const edge = (i: number, j: number, k: number) =>
    !hasVoxel(grid,i,j,k) || hasVoxel(grid,i+dx,j+dy,k+dz)
  if (dx) return [edge(x,y,z-1),edge(x,y+1,z),edge(x,y,z+1),edge(x,y-1,z)]
  if (dy) return [edge(x-1,y,z),edge(x,y,z+1),edge(x+1,y,z),edge(x,y,z-1)]
  return [edge(x,y-1,z),edge(x+1,y,z),edge(x,y+1,z),edge(x-1,y,z)]
}

export function reliefProjection(grid: ReliefGrid, view: ReliefView, grouped = false): string {
  const { width, height, cells } = grid
  const radians = Math.PI / 180
  const yaw = view.yaw * radians
  const pitch = Math.max(5, Math.min(90, view.pitch)) * radians
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const rise = Math.cos(pitch), depth = Math.sin(pitch)
  const dx = Math.sign(s), dy = Math.sign(c)
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  let peak = 0
  const parts: string[] = []
  function point(x: number, y: number, z: number) {
    const u = Math.round((x * c - y * s) * 1000) / 10
    const v = Math.round(((x * s + y * c) * depth - z * rise) * 1000) / 10
    left = Math.min(left, u)
    right = Math.max(right, u)
    top = Math.min(top, v)
    bottom = Math.max(bottom, v)
    return u + ',' + v
  }

  // A ray toward the camera moves monotonically along both signed grid axes.
  // Traversing rows and then columns from far to near also orders the hit targets.
  for (let j = 0; j < height; j++) {
    const y = dy < 0 ? height - j - 1 : j
    for (let i = 0; i < width; i++) {
      const x = dx < 0 ? width - i - 1 : i
      const h = cells[y][x]
      peak = Math.max(peak, h)
      const face = (kind: string, level: number, fill: string, points: string[]) => {
        const polygon = `<polygon data-x="${x}" data-y="${y}" data-height="${h}" data-level="${level}" data-face="${kind}" fill="${fill}"`
        if (!grouped || !h) {
          parts.push(`${polygon} stroke="${h ? '#286c63' : '#b1c3b9'}" points="${points.join(' ')}"/>`)
          return
        }
        const edges = blockEdges(grid,x,y,level-1,kind==='x'?dx:0,kind==='y'?dy:0,kind==='top'?1:0)
        if (kind==='y') edges.reverse() // SVG walls use XZ instead of ZX.
        // Keep the original hit polygon and painter order, including in front
        // of a partly hidden roof. A same-colour stroke seals antialiasing gaps.
        parts.push(`${polygon} stroke="${fill}" pointer-events="fill" points="${points.join(' ')}"><title>列高 ${h} 层</title></polygon>`)
        const path = edges.map((show,i) => show ? 'M'+points[i]+'L'+points[(i+1)%4] : '').join('')
        if (path) parts.push(`<path d="${path}" stroke="#286c63" stroke-linecap="round" fill="none" pointer-events="none"/>`)
      }
      const wall = (axis: 'x' | 'y', neighbor: number, a: number, b: number) => {
        const endX = axis === 'x' ? a : a + 1
        const endY = axis === 'y' ? b : b + 1
        for (let z = neighbor; z < h; z++) {
          const lightness = (axis === 'x' ? 37 : 52) + Math.min(14, z * 2)
          face(axis, z + 1, `hsl(169,38%,${lightness}%)`, [
            point(a,b,z), point(endX,endY,z), point(endX,endY,z+1), point(a,b,z+1),
          ])
        }
      }
      if (h && Math.abs(s * rise) > 1e-8) wall('x', cells[y][x+dx] ?? 0, dx > 0 ? x+1 : x, y)
      if (h && Math.abs(c * rise) > 1e-8) wall('y', cells[y+dy]?.[x] ?? 0, x, dy > 0 ? y+1 : y)
      face(h ? 'top' : 'ground', h, h ? `hsl(164,48%,${76 + Math.min(12,h*1.5)}%)` : '#faf8ef', [
        point(x,y,h), point(x+1,y,h), point(x+1,y+1,h), point(x,y+1,h),
      ])
      if (h && !grouped) {
        const [u,v] = point(x+.5,y+.5,h).split(',')
        parts.push(`<text x="${u}" y="${v}" dy=".34em" text-anchor="middle" font-size="${Math.min(31, depth*46)}" font-family="sans-serif" font-weight="600" fill="#21584e" stroke="none" pointer-events="none">${h}</text>`)
      }
    }
  }
  const margin = Math.max(25, Math.max(right-left,bottom-top)*.05)
  const box = [left-margin,top-margin,right-left+2*margin,bottom-top+2*margin].join(' ')
  return `<svg xmlns="http://www.w3.org/2000/svg" data-relief-projection="" data-max-height="${peak}" viewBox="${box}" stroke-width="1.6" stroke-linejoin="round">${parts.join('')}</svg>`
}
