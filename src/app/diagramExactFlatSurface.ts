import type {FlatFoldResult,Point} from '../core/types';
import type {DiagramPose} from './diagramProject';
import type {ModelViewState} from './modelViewState';
import type {ModelRegionSurfaceData} from './modelRegionSVG';
import {computeModelSurface} from './modelSurfaceAnalysis';
import {modelExactSurfacePath,type ExactModelSurface} from './modelExactSurface';
import {flatExactProof,releaseFlatExactProof} from './flatExactProof';

export type BoundarySide={a:Point;b:Point;inward:Point};
export type DiagramBoundaryInk={replacesModelInk?:true;epsilon?:number;markup:string;byFace:Map<number,BoundarySide[]>;visiblePaper:(face:number)=>string};
const exactCache=new WeakMap<FlatFoldResult,Map<string,ExactModelSurface|null>>();

/** Test the material joint, not just two coincident projected strokes. */
export function diagramIsFlatJoint(pose:DiagramPose,left:number|undefined,right:number|undefined,a:Point,b:Point):boolean {
  const graph=pose.result.geometry.graph;if(!graph||left===undefined||right===undefined||left===right)return false;
  const epsilon=Math.max(1e-8,Math.max(pose.sourceDoc.paper.width,pose.sourceDoc.paper.height)*1e-9);
  return graph.edges_vertices.some(([u,v],index)=>{
    const flat=graph.edges_assignment[index]==='F'||pose.spatial&&typeof pose.spatial.measuredAngles[index]==='number'&&Math.abs(pose.spatial.measuredAngles[index]!)<=1e-5;
    if(!flat||!graph.edges_faces?.[index]?.includes(left)||!graph.edges_faces[index].includes(right))return false;
    const start=graph.vertices_coords[u],end=graph.vertices_coords[v],dx=end[0]-start[0],dy=end[1]-start[1],length=Math.hypot(dx,dy);if(length<=epsilon)return false;
    return [a,b].every(p=>{const x=p[0]-start[0],y=p[1]-start[1],along=(x*dx+y*dy)/length;return Math.abs(x*dy-y*dx)<=epsilon*length&&along>=-epsilon&&along<=length+epsilon;});
  });
}
/** Use the existing complete surface verifier once; never promote a partial
 * probe result to a visible edge or retain its working topology in the UI. */
export function diagramExactFlatSurface(pose:DiagramPose,side:'front'|'back',data:ModelRegionSurfaceData|null):ExactModelSurface|null {
  if(!data||(!data.boundaries?.ambiguousEdges&&!data.omittedThinRegions))return null;
  if(pose.spatial||pose.hiddenFaces?.length||pose.paperDeformation?.nodes.length)return null;
  const result=pose.result,order=result.layers.faceOrder,manual=pose.displayOrder;
  if(manual?.length&&(!order||manual.length!==order.length||manual.some((face,i)=>face!==order[i])))return null;
  let variants=exactCache.get(result);if(!variants){variants=new Map();exactCache.set(result,variants);}
  if(!variants.has(side)){
    const previousProof=flatExactProof(result);
    try{
      const reply=computeModelSurface({result,side,bothSides:true,shadows:false});
      variants.set(side,reply.status==='complete'&&reply.exact?reply.exact:null);
      if(reply.status==='complete'&&reply.exact&&reply.opposite?.exact)variants.set(side==='front'?'back':'front',reply.opposite.exact);
    }catch{variants.set(side,null);}
    finally{if(!previousProof)releaseFlatExactProof(result);}
  }
  return variants.get(side)??null;
}
export function exactBoundaryInk(pose:DiagramPose,view:ModelViewState,surface:ExactModelSurface,color:string,width:number,omitFlatCreases:boolean,project:(point:Point)=>Point):DiagramBoundaryInk {
  const point=(id:number):Point=>[surface.vertexXY[id*2],surface.vertexXY[id*2+1]],mirror=view.side==='back'?-1:1;
  const byFace=new Map<number,BoundarySide[]>(),paths:string[]=[],clips=new Map<number,string>();
  for(let e=0;e<surface.boundaryVertices.length;e+=2){
    const sourceA=point(surface.boundaryVertices[e]),sourceB=point(surface.boundaryVertices[e+1]);
    const left=surface.boundaryFaces[e],right=surface.boundaryFaces[e+1];
    if(omitFlatCreases&&diagramIsFlatJoint(pose,left<0?undefined:left,right<0?undefined:right,sourceA,sourceB))continue;
    const a=project(sourceA),b=project(sourceB),dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(!length)continue;
    paths.push(`M${a.join(',')}L${b.join(',')}`);
    for(const [face,sign] of [[left,mirror],[right,-mirror]])if(face>=0){const row=byFace.get(face)??[];row.push({a,b,inward:[-dy*sign/length,dx*sign/length]});byFace.set(face,row);}
  }
  const visiblePaper=(face:number)=>{
    if(!clips.has(face)){const fill=surface.faceIds.indexOf(face);clips.set(face,fill<0?'':`<path d="${modelExactSurfacePath(surface,fill,project)}" fill-rule="nonzero"/>`);}
    return clips.get(face)!;
  };
  // One stroke operation, replacing the original per-face outlines. Separate
  // near-coincident edges must not accumulate alpha or enlarge the pen width.
  return {replacesModelInk:true,byFace,visiblePaper,markup:`<g data-diagram-boundary-overlay="true" data-diagram-exact-boundaries="true" pointer-events="none"><path data-diagram-top-boundary="true" data-region-boundary="true" d="${paths.join('')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></g>`};
}
