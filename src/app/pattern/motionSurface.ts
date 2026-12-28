import {flatLayerEdges} from '../../core/flatLayerOrder'
import {polygonArea} from '../../core/geometry'
import type {FlatFoldResult, Point} from '../../core/types'

interface MotionSurface {
 paths:{face:number;rings:Point[][]}[]
 edges:[Point,Point][]
 uncertain:boolean
 /** Draw first with nonzero fill, then paint paths opaquely. This backing
  * covers whole affected faces. Only its uncovered part is uncertain. */
 unknownRings:Point[][]
}

// Signed distance to an inward-facing support line, relative to a local origin.
interface Plane {x:number;y:number;nx:number;ny:number}
function distance(h:Plane,p:Point){
 return (p[0]-h.x)*h.nx+(p[1]-h.y)*h.ny
}
function separated(lines:Plane[],points:Point[],eps:number){
 for(const h of lines){
   let outside=true
   for(const p of points)if(distance(h,p)>eps){outside=false;break}
   if(outside)return true
 }
 return false
}

// Emit the outside once at each cut. Only the inside is cut again, so
// pieces share boundaries but never interiors. All rings wind CCW.
function subtract(poly:Point[],lines:Plane[],eps:number,out:Point[][],unknown?:Point[][]){
 const start=out.length
 let inside=poly
 for(const h of lines){
   let min=Infinity,max=-Infinity
   for(const p of inside){
     const d=distance(h,p)
     min=Math.min(min,d);max=Math.max(max,d)
   }
   if(max<=eps){out.length=start;out.push(poly);return}
   if(min>=-eps)continue
   const left:Point[]=[],right:Point[]=[]
   let a=inside[inside.length-1],da=distance(h,a)
   for(const b of inside){
     const db=distance(h,b)
     if(da*db<0){
       const t=da/(da-db)
       const p:Point=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]
       left.push(p);right.push(p)
     }
     if(db>=0)left.push(b)
     if(db<=0)right.push(b)
     a=b;da=db
   }
   out.push(right)
   inside=left
 }
 unknown?.push(inside)
}

/** Display only. Reuse direct relations on the same indexed convex mesh.
 * No global sorting: weaving can have cycles across disjoint overlaps.
 * A previously unrelated pair cannot determine a new visible winner. */
export function motionSurface(base:FlatFoldResult,vertices:Point[],back:boolean):MotionSurface|undefined{
 const {faces,vertices:original}=base.geometry,orders=base.layers.faceOrders
 if(base.geometry.status!=='ready'||base.layers.status!=='solved'||!orders||
    !faces.length||vertices.length!==original.length)return
 let scale=0
 for(const [x,y] of vertices)scale=Math.max(scale,Math.abs(x),Math.abs(y))
 if(!Number.isFinite(scale)||!scale)return
 // Roundoff guard in display coordinates only. No source precision changes.
 const eps=scale*1e-11
 const normals:number[]=[]
 const mesh=[]
 for(let face=0;face<faces.length;face++){
   const ids=faces[face],points=ids.map(i=>vertices[i])
   if(points.length<3||points.some(p=>!p))return
   const normal=Math.sign(polygonArea(ids.map(i=>original[i])))
   if(!normal||Math.sign(polygonArea(points))!==normal)return
   normals.push(normal)
   if(normal<0)points.reverse()
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
   const lines:Plane[]=[]
   for(let i=0;i<points.length;i++){
     const [x,y]=points[i],[u,v]=points[(i+1)%points.length]
     x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
     const len=Math.sqrt((x-u)**2+(y-v)**2)
     if(len<=eps)return
     const h={x,y,nx:(y-v)/len,ny:(u-x)/len}
     for(const p of points)if(distance(h,p)<-eps)return
     lines.push(h)
   }
   mesh.push({face,points,lines,x0,x1,y0,y1,above:[] as number[],missing:[] as number[]})
 }
 const n=mesh.length
 // A dense directed lookup is faster on medium meshes. Keep large input
 // memory proportional to actual contacts.
 const matrix=n<=2048?new Uint8Array(n*n):undefined
 const sparse=new Set<number>()
 const has=(key:number)=>matrix?matrix[key]!==0:sparse.has(key)
 if(orders.some(([, ,sign])=>Math.abs(sign)!==1))return
 for(const [low,high] of flatLayerEdges(orders,normals)){
   if(!mesh[low]||!mesh[high]||low===high||has(high*n+low))return
   if(matrix)matrix[low*n+high]=1
   else sparse.add(low*n+high)
   mesh[back?high:low].above.push(back?low:high)
 }
 // A cycle around a hole is legal. A cycle within a single overlap is
 // not. Every cyclic complete tournament contains a directed triangle.
 for(const a of mesh)for(const j of a.above){
   if(j<=a.face)continue
   for(const k of mesh[j].above){
     if(k<=a.face||!has(back?a.face*n+k:k*n+a.face))continue
     const overlap:Point[][]=[],triple:Point[][]=[]
     subtract(a.points,mesh[j].lines,eps,[],overlap)
     if(overlap.length)subtract(overlap[0],mesh[k].lines,eps,[],triple)
     if(triple.length)return
   }
 }
 const unknownRings:Point[][]=[]
 const sweep=mesh.slice().sort((a,b)=>a.x0-b.x0)
 for(let i=0;i<n;i++){
   const a=sweep[i]
   for(let j=i+1;j<n;j++){
     const b=sweep[j]
     if(b.x0>=a.x1-eps)break
     if(b.y0>=a.y1-eps||a.y0>=b.y1-eps||
        has(a.face*n+b.face)||has(b.face*n+a.face)||
        separated(a.lines,b.points,eps)||separated(b.lines,a.points,eps))continue
     a.missing.push(b.face);b.missing.push(a.face)
   }
 }
 const paths:MotionSurface['paths']=[],edges:[Point,Point][]=[]
 for(const a of mesh){
   let rings=[a.points]
   if(a.missing.length)unknownRings.push(a.points)
   for(const list of [a.above,a.missing]){
     for(const j of list){
       if(!rings.length)break
       const b=mesh[j]
       const next:Point[][]=[]
       for(const ring of rings)subtract(ring,b.lines,eps,next)
       rings=next
     }
   }
   if(!rings.length)continue
   paths.push({face:a.face,rings})
   // Only original perimeter segments are drawable. A cut across the
   // interior is either another face's edge or an invisible partition.
   for(const ring of rings){
     let p=ring[ring.length-1]
     for(const q of ring){
       for(const h of a.lines)if(Math.abs(distance(h,p))<=eps&&Math.abs(distance(h,q))<=eps){
         edges.push([p,q]);break
       }
       p=q
     }
   }
 }
 if(paths.length||unknownRings.length)return {paths,edges,uncertain:unknownRings.length>0,unknownRings}
}
