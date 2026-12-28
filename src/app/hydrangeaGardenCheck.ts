import {flatCreaseFacesAtPoint} from '../core/flatCreaseSupport';
import {buildFold,cross,distance,epsilonFor,sub} from '../core/geometry';
import {hasMaterialTopology} from '../core/materialTopology';
import {pointBounds} from '../core/pointBounds';
import type {Doc,FlatFoldResult,FoldGraph,Point} from '../core/types';

export interface GardenCheck {
  ok:boolean;
  message:string;
  /** Solver coordinates, indexed by the original row and column. */
  actual:Point[][];
  width:number;
  height:number;
  maxError:number;
}

const finite=(p:Point)=>p?.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1]);
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1];

/** Fit an isometry so an affine interpolation cannot conceal a stretched face. */
function faceMotion(face:number[],source:Point[],vertices:Point[],eps:number){
  const a=face[0],origin=source[a],target=vertices[a];
  const b=face.reduce((best,i)=>distance(source[i],origin)>distance(source[best],origin)?i:best);
  const u=sub(source[b],origin),v=sub(vertices[b],target);
  const length=Math.hypot(...u),folded=Math.hypot(...v);
  const offset=(i:number)=>cross(u,sub(source[i],origin));
  const c=face.reduce((best,i)=>Math.abs(offset(i))>Math.abs(offset(best))?i:best);
  const side=cross(v,sub(vertices[c],target));
  if(length<=eps||Math.abs(length-folded)>eps||Math.abs(offset(c))<=eps*length||Math.abs(side)<=eps*folded)
    throw Error('纸面已退化或边长改变，无法确认花心位置。');
  const sign=Math.sign(offset(c))*Math.sign(side);
  function rotate(d:Point):Point{
    const x=dot(u,d)/(length*folded),y=sign*cross(u,d)/(length*folded);
    return [x*v[0]-y*v[1],x*v[1]+y*v[0]];
  }
  function map(p:Point):Point{
    const [x,y]=rotate(sub(p,origin));
    return [target[0]+x,target[1]+y];
  }
  if(face.some(i=>!(distance(map(source[i]),vertices[i])<=eps)))throw Error('平折结果与原纸面的形状不一致。');
  return {map,rotate};
}

function mapCenters(graph:FoldGraph,{vertices,faces}:FlatFoldResult['geometry'],centers:Point[][],eps:number){
  const source=graph.vertices_coords;
  if(!faces.length||graph.faces_vertices?.length!==faces.length||source.length!==vertices.length||
    !source.every(finite)||!vertices.every(finite)||graph.faces_holes?.some(rings=>rings.length))
    throw Error('原纸面与平折结果的顶点或面不完整。');
  const actual:Point[][]=centers.map(()=>[]);
  const marks=centers.flatMap((row,r)=>row.map((p,c)=>({r,c,p})));
  if(marks.length!==centers.length*centers[0].length||marks.some(({p})=>!finite(p)))
    throw Error('花心坐标缺失或无效。');
  marks.sort((a,b)=>a.p[0]-b.p[0]);
  let axis:Point|undefined;
  for(const [f,face] of faces.entries()){
    const ids=graph.faces_vertices[f];
    if(face.length<3||face.length!==ids.length||face.some((id,i)=>id!==ids[i]))
      throw Error('平折结果的面编号与原纸面不一致。');
    const motion=faceMotion(face,source,vertices,eps);
    // Visit each face once. Narrow the indexed centres to its material bounds
    // before checking inclusion, including both sides of a crease.
    const {minX,maxX,minY,maxY}=pointBounds(face.map(v=>source[v]));
    let lo=0,hi=marks.length;
    while(lo<hi){
      const mid=Math.floor((lo+hi)/2);
      if(marks[mid].p[0]<minX-eps)lo=mid+1;else hi=mid;
    }
    for(let i=lo;i<marks.length&&marks[i].p[0]<=maxX+eps;i++){
      const {p,r,c}=marks[i];
      if(p[1]<minY-eps||p[1]>maxY+eps||!flatCreaseFacesAtPoint({...graph,faces_vertices:[face]},p,eps).length)continue;
      const next=motion.map(p),prior=actual[r][c];
      if(!finite(next)||prior&&distance(prior,next)>eps)throw Error('相邻纸面对同一花心的定位不一致。');
      actual[r][c]=next;
      axis??=motion.rotate([1,0]);
    }
  }
  for(const {r,c} of marks)if(!actual[r][c])throw Error(`第 ${r+1} 行第 ${c+1} 列的花心不在原纸面上。`);
  return {actual,axis:axis!};
}

/** The source, when supplied, must come from this solve's onSource callback. */
export function projectGarden(result:FlatFoldResult,cp:Doc,centers:Point[][],extraSource?:FoldGraph){
  const {geometry,layers}=result;
  if(geometry.status!=='ready')throw Error(geometry.message||'平折几何尚未完成。');
  if(geometry.modified||hasMaterialTopology(cp))throw Error('需要单张原纸的未变形平折结果。');
  if(layers.status!=='solved')throw Error(layers.message||'层序求解尚未完成。');
  const proof=layers.selfDiagnosis,orders=layers.faceOrders,count=geometry.faces.length;
  // Every interior hinge in these connected M/V patterns creates a contact.
  // A completed diagnosis records how many missing contacts it repaired.
  const valid=(id:number)=>Number.isInteger(id)&&id>=0&&id<count;
  if(!proof||!(proof.status==='verified'&&proof.missingPairs===0||proof.status==='completed'&&proof.missingPairs>0)||
    !orders?.length||orders.length<count-1||orders.some(([a,b,s])=>!valid(a)||!valid(b)||a===b||Math.abs(s)!==1))
    throw Error('层序关系不完整或尚未通过区域自检。');
  const cols=centers[0]?.length,eps=epsilonFor(cp);
  if(!cols||centers.some(row=>row.length!==cols))throw Error('花心行列不完整。');
  if(!Number.isFinite(eps))throw Error('原纸精度无效。');
  return {...mapCenters(extraSource??buildFold(cp).graph,geometry,centers,eps),eps};
}

export function gardenFrame(actual:Point[][],axis:Point,eps:number,origin=actual[0][0]){
  const first=actual[0][0],across=sub(actual[0].at(-1)!,first),down=sub(actual.at(-1)![0],first);
  const w=Math.hypot(...across),h=Math.hypot(...down);
  // A single flower has no baseline. Its axial and diagonal folds preserve
  // the material axes up to a quarter turn or reflection.
  const x:Point=w>eps?[across[0]/w,across[1]/w]:h>eps?[down[1]/h,-down[0]/h]:axis;
  const sign=cross(x,down)<0?-1:1;
  return (p:Point):Point=>{
    const d=sub(p,origin);
    return [dot(x,d),sign*cross(x,d)];
  };
}

/** Measure the fresh solve in the garden's frame. The caller also checks the
 * complete front and back surfaces before publishing the result. */
export function checkGarden(result:FlatFoldResult,cp:Doc,centers:Point[][],gapX:number,gapY:number,extraSource?:FoldGraph):GardenCheck {
  try{
    if(![gapX,gapY].every(gap=>[0,1,2].includes(gap)))throw Error('花距无效。');
    const {actual,axis,eps}=projectGarden(result,cp,centers,extraSource);
    const rows=centers.length,cols=centers[0].length;
    const dx=40+20*gapX,dy=40+20*gapY;
    const local=gardenFrame(actual,axis,eps);
    const {minX,maxX,minY,maxY}=pointBounds(result.geometry.vertices.map(local));
    const width=maxX-minX,height=maxY-minY;
    const targetWidth=80+(cols-1)*dx,targetHeight=80+(rows-1)*dy;
    let maxError=Math.max(Math.abs(width-targetWidth),Math.abs(height-targetHeight),
      Math.abs(minX+40),Math.abs(minY+40),Math.abs(maxX+40-targetWidth),Math.abs(maxY+40-targetHeight));
    let message=maxError>eps?'折后外框尺寸或花心至纸边的距离与目标不符。':'花心位置和折后尺寸均与目标一致。';
    actual.forEach((row,r)=>row.forEach((p,c)=>{
      const error=distance(local(p),[c*dx,r*dy]);
      if(error>eps&&error>=maxError-eps)message=`第 ${r+1} 行第 ${c+1} 列的花心与目标位置不符。`;
      maxError=Math.max(maxError,error);
    }));
    if(!Number.isFinite(maxError))throw Error('无法确认花心位置的计算精度。');
    return {ok:maxError<=eps,message,actual,width,height,maxError};
  }catch(error){
    return {ok:false,message:error instanceof Error?error.message:String(error),actual:[],width:0,height:0,maxError:Infinity};
  }
}
