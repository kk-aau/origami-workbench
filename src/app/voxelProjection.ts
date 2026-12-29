import { hasVoxel, RELIEF_HEIGHT, type ReliefGrid } from './reliefGrid'
import { blockEdges, type ReliefView } from './reliefProjection'

type Point = [number,number]
type XYZ = [number,number,number]
type Side = 'x+'|'x-'|'y+'|'y-'|'top'|'bottom'|'ground'
interface Face {
  x:number; y:number; z:number; face:Side; normal:XYZ
  origin:Point; a:Point; b:Point; fill:string
  edges?:boolean[]
}
const sides: Side[][] = [['x-','x+'],['y-','y+'],['bottom','top']]

export function corners({origin:[x,y],a,b}:Pick<Face,'origin'|'a'|'b'>):Point[] {
  return [[x,y],[x+a[0],y+a[1]],[x+a[0]+b[0],y+a[1]+b[1]],[x+b[0],y+b[1]]]
}

export function voxelScene(grid:ReliefGrid, view:ReliefView, grouped=false) {
  const yaw=view.yaw*Math.PI/180, pitch=view.pitch*Math.PI/180
  const s=Math.sin(yaw), c=Math.cos(yaw), p=Math.sin(pitch), q=Math.cos(pitch)
  const axes:Point[]=[[c,s*p],[-s,c*p],[0,-q]]
  const toward=[s*q,c*q,p]
  const point=(x:number,y:number,z:number):Point=>[c*x-s*y,(s*x+c*y)*p-z*q]
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  function bounds([u,v]:Point) {
    left=Math.min(left,u)
    right=Math.max(right,u)
    top=Math.min(top,v)
    bottom=Math.max(bottom,v)
  }
  const faces:Face[]=[]
  const {width,height,cells}=grid
  let peak=0
  // The construction grid is a backdrop, including from below: it must not hide undersides.
  const up:XYZ=[0,0,1]
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    peak=Math.max(peak,cells[y][x])
    if(Math.abs(p)>1e-8 && !hasVoxel(grid,x,y,0))
      faces.push({x,y,z:-1,face:'ground',normal:up,origin:point(x,y,0),a:axes[0],b:axes[1],fill:'#faf8ef'})
  }
  for(const x of [0,width]) for(const y of [0,height]) bounds(point(x,y,0))
  const visible=toward.flatMap((component,i)=>{
    if(Math.abs(component)<1e-8) return []
    const normal:XYZ=[0,0,0]
    normal[i]=Math.sign(component)
    const face=sides[i][component>0?1:0]
    return [{normal,face,a:axes[(i+1)%3],b:axes[(i+2)%3]}]
  })
  const palette=Array.from({length:peak},(_,z)=>[
    'hsl(169,38%,'+(37+Math.min(14,z*2))+'%)',
    'hsl(169,38%,'+(52+Math.min(14,z*2))+'%)',
    'hsl(164,48%,'+(76+Math.min(12,z*1.5))+'%)',
  ])
  // On any shared projection ray, each signed index increases towards the eye.
  // Thus lexicographic traversal orders overlapping unit cubes even in deep tunnels.
  for(let k=0;k<peak;k++) {
    const z=p<0?peak-1-k:k
    for(let j=0;j<height;j++) for(let i=0;i<width;i++) {
      const y=toward[1]<0?height-1-j:j, x=toward[0]<0?width-1-i:i
      if(z>=cells[y][x] || !hasVoxel(grid,x,y,z)) continue
      for(const side of visible) {
        const {normal:[dx,dy,dz],a,b}=side
        if(hasVoxel(grid,x+dx,y+dy,z+dz)) continue
        const origin=point(x+Math.max(dx,0),y+Math.max(dy,0),z+Math.max(dz,0))
        const fill=dz<0?'#d4bd93':palette[z][dx?0:dy?1:2]
        const entry:Face={x,y,z,...side,origin,fill}
        if(grouped) entry.edges=blockEdges(grid,x,y,z,dx,dy,dz)
        faces.push(entry)
        bounds(origin)
        bounds([origin[0]+a[0],origin[1]+a[1]])
        bounds([origin[0]+b[0],origin[1]+b[1]])
        bounds([origin[0]+a[0]+b[0],origin[1]+a[1]+b[1]])
      }
    }
  }
  const margin=Math.max(.35,.05*Math.max(right-left,bottom-top))
  return {faces,point,visible,toward,peak,columns:width,rows:height,
    left:left-margin,top:top-margin,width:right-left+2*margin,height:bottom-top+2*margin}
}

export type VoxelScene = ReturnType<typeof voxelScene>

// The editor revolves around a reserved box. Changing a single occupied cell
// must not re-fit the camera to the new silhouette. Exports keep tight bounds.
export function voxelFrame(scene:VoxelScene, previous=0, layer=1) {
  const {columns,rows,peak,point,toward}=scene
  const radius=Math.hypot(columns,rows)/2
  // Start existing models closer to the viewer. A blank board keeps space
  // for the first stack, without rescaling each time the user clicks.
  let fit=Math.min(RELIEF_HEIGHT,previous || (peak?Math.max(3,peak+1):Math.min(5,Math.max(4,Math.ceil(radius)))))
  const needed=Math.min(RELIEF_HEIGHT,Math.max(peak,layer)+1)
  while(fit<needed) fit=Math.min(RELIEF_HEIGHT,Math.ceil(fit*1.5))
  const [x,y]=point(columns/2,rows/2,fit/2)
  const margin=Math.max(.3,radius*.08)
  const width=2*(radius+margin)
  const height=2*(radius*Math.abs(toward[2])+margin)+fit*Math.hypot(toward[0],toward[1])
  return {left:x-width/2,top:y-height/2,width,height,fit}
}

export function voxelPointer(frame:ReturnType<typeof voxelFrame>,box:Pick<DOMRect,'left'|'top'|'width'|'height'>,
  x:number,y:number):Point|undefined {
  const scale=Math.min(box.width/frame.width,box.height/frame.height)
  if(!scale || x<box.left || y<box.top || x>=box.left+box.width || y>=box.top+box.height) return
  return [frame.left+frame.width/2+(x-box.left-box.width/2)/scale,
    frame.top+frame.height/2+(y-box.top-box.height/2)/scale]
}

// Lazy, per-view bins keep pointer motion local on densely perforated boards.
// Each projected face is at most sqrt(2) units from its origin.
const spatial=new WeakMap<VoxelScene,Map<string,number[]>>()
function nearby(scene:VoxelScene,u:number,v:number,radius:number) {
  let bins=spatial.get(scene)
  if(!bins) {
    bins=new Map()
    scene.faces.forEach(({origin:[x,y]},i)=>{
      const key=Math.floor(x/4)+','+Math.floor(y/4)
      const list=bins!.get(key)
      if(list) list.push(i)
      else bins!.set(key,[i])
    })
    spatial.set(scene,bins)
  }
  const lists:number[][]=[]
  for(let x=Math.floor((u-radius)/4);x<=Math.floor((u+radius)/4);x++)
    for(let y=Math.floor((v-radius)/4);y<=Math.floor((v+radius)/4);y++) {
      const list=bins.get(x+','+y)
      if(list) lists.push(list)
    }
  return lists
}

export function voxelHit(scene:VoxelScene,u:number,v:number) {
  if(!(u>=scene.left && v>=scene.top && u<=scene.left+scene.width && v<=scene.top+scene.height)) return
  let nearest=-1
  for(const list of nearby(scene,u,v,1.5)) for(let j=list.length-1;j>=0 && list[j]>nearest;j--) {
    const hit=scene.faces[list[j]], {origin,a,b}=hit
    const x=u-origin[0], y=v-origin[1], det=a[0]*b[1]-a[1]*b[0]
    const s=(x*b[1]-y*b[0])/det, t=(y*a[0]-x*a[1])/det
    if(s>=-1e-9 && s<=1+1e-9 && t>=-1e-9 && t<=1+1e-9) nearest=list[j]
  }
  if(nearest>=0) return scene.faces[nearest]
}

// Clip the preview against foreground cubes. Along an intersecting camera ray
// each of the three signed grid indices increases monotonically.
export function voxelCover(scene:VoxelScene,{x,y,z}:Pick<Face,'x'|'y'|'z'>) {
  const [u,v]=scene.point(x+.5,y+.5,z+.5)
  const [dx,dy,dz]=scene.toward
  const paths:string[]=[]
  for(const list of nearby(scene,u,v,2.5)) for(const i of list) {
    const f=scene.faces[i]
    if(f.z<0 || (f.x-x)*dx<0 || (f.y-y)*dy<0 || (f.z-z)*dz<0 ||
      f.x===x && f.y===y && f.z===z) continue
    const {origin,a,b}=f
    if(Math.abs(origin[0]+(a[0]+b[0])/2-u)>1.6 || Math.abs(origin[1]+(a[1]+b[1])/2-v)>1.6) continue
    const points=corners(f)
    if(a[0]*b[1]<a[1]*b[0]) points.reverse()
    paths.push('M'+points.join('L')+'Z')
  }
  return paths.join('')
}

export function voxelTarget(grid:ReliefGrid,hit:Face,remove:boolean,layer=1) {
  const [dx,dy,dz]=remove?[0,0,0]:hit.normal
  const x=hit.x+dx,y=hit.y+dy,z=hit.face==='ground'&&!remove?layer-1:hit.z+dz
  const error=remove && hit.face==='ground'?'此处没有方块':
    x<0||x>=grid.width||y<0||y>=grid.height?'超出底板范围':
    z<0?'低于底板':z>=RELIEF_HEIGHT?'已达 '+RELIEF_HEIGHT+' 层上限':
    !Number.isInteger(z)?'层号无效':!remove&&hasVoxel(grid,x,y,z)?'该层已有方块':''
  return {x,y,z,error}
}

export interface VoxelPress {
  id:number; x:number; y:number; button:number; view:ReliefView; moved:boolean
  hit?:Face; remove:boolean; layer?:number
}

export function voxelClick(start:VoxelPress, up:Pick<PointerEvent,'pointerId'|'button'|'clientX'|'clientY'|'shiftKey'>,
  hit:Face|undefined, layer?:number) {
  // Face identity also rejects clicks spanning a replaced grid or camera.
  return !start.moved && start.id===up.pointerId && start.button===up.button && start.layer===layer &&
    start.remove===(up.button===2||up.shiftKey) && !!hit && hit===start.hit &&
    Math.hypot(up.clientX-start.x,up.clientY-start.y)<4
}

export function voxelProjection(grid:ReliefGrid,view:ReliefView):string {
  const {faces,left,top,width,height}=voxelScene(grid,view)
  const scale=(n:number)=>Math.round(n*100000)/1000
  const parts=faces.map(hit=>{
    const {x,y,z,face,fill}=hit
    const points=corners(hit).map(([u,v])=>scale(u)+','+scale(v)).join(' ')
    return '<polygon data-x="'+x+'" data-y="'+y+'" data-z="'+z+'" data-face="'+face+'" fill="'+fill+'" stroke="'+(z<0?'#b1c3b9':'#286c63')+'" points="'+points+'"/>'
  })
  return '<svg xmlns="http://www.w3.org/2000/svg" data-voxel-projection="" viewBox="'+[left,top,width,height].map(scale).join(' ')+'" stroke-width="1.6" stroke-linejoin="round">'+parts.join('')+'</svg>'
}
