import type {FlatFoldResult,FlatWorkerRequest,FoldGraph,Point} from '../core/types';
import {diagnose} from '../core/diagnostics';
import {hasMaterialTopology} from '../core/materialTopology';
import {epsilonFor} from '../core/geometry';
import {resolveStartingFace} from '../core/startingFace';
import {computeFlatGeometry} from '../core/flatFold';
import {diagnoseFlatLayerCoverage} from '../core/flatLayerSelfDiagnosis';
import {reportFlatComputationProgress} from '../core/flatComputationProgress';
import {readNumberDesign} from './numberOrigamiPaper';
import type {NumberLayout} from './numberOrigamiSearch';
import type {ObliqueCertificate} from './numberOblique';

function verify(ok:unknown):asserts ok{
  if(!ok)throw Error('数字折纸的材料、折后几何或纸层关系与生成记录不符。');
}

// Each mesh triangle belongs to exactly one original face. All source edges
// lie on mesh edges. Test the interior centroid using integer sixths of a cell.
function materialFaces(graph:FoldGraph,n:number,step:number){
  const owner=new Int32Array(n*n*4).fill(-1);
  for(const [f,face] of graph.faces_vertices!.entries()){
    const p=face.map(i=>graph.vertices_coords[i].map(v=>6*v/step));
    const xs=p.map(v=>v[0]),ys=p.map(v=>v[1]);
    const right=Math.ceil(Math.max(...xs)/6),bottom=Math.ceil(Math.max(...ys)/6);
    for(let y=Math.floor(Math.min(...ys)/6);y<bottom;y++)for(let x=Math.floor(Math.min(...xs)/6);x<right;x++){
      for(let d=0;d<4;d++){
        const u=x*6+[3,5,3,1][d],v=y*6+[1,3,5,3][d];
        let inside=false;
        for(let a=0,b=p.length-1;a<p.length;b=a++){
          const [s,t]=p[a],[l,r]=p[b];
          if((t>v)!==(r>v)&&((u-s)*(r-t)<(l-s)*(v-t))===(r>t))inside=!inside;
        }
        if(inside){
          const i=4*(y*n+x)+d;
          verify(owner[i]===-1);owner[i]=f;
        }
      }
    }
  }
  verify(!owner.includes(-1));
  return owner;
}

// Recover the actual rigid map of every facet from oriented material
// triangles. A single integer isometry must agree across each entire face,
// and at shared vertices, and with the editor's independent hinge traversal.
function certifyPlacement(source:FoldGraph,result:FlatFoldResult,layout:NumberLayout,n:number,step:number,epsilon:number){
  const {faces,vertices,startingFace}=result.geometry;
  const owner=materialFaces(source,n,step);
  const transforms:number[][]=[],stacks:number[][]=[];
  const vx=[1,0,-1,0],vy=[0,1,0,-1];
  for(const [target,pile] of layout.orders.entries()){
    const {x:u,y:v,d:direction}=layout.mesh.regions[target];
    const X=2*u+1,Y=2*v+1;
    stacks.push(pile.map(tri=>{
      const i=Math.floor(tri/4),x=i%n,y=Math.floor(i/n);
      const d=tri%4,face=owner[tri],sign=layout.mesh.front[tri]?1:-1;
      const a=sign*vx[direction]*vx[d]+vy[direction]*vy[d];
      const b=sign*vy[direction]*vx[d]-vx[direction]*vy[d];
      const c=-sign*b,e=sign*a;
      const map=[a,b,c,e,X-a*(2*x+1)-c*(2*y+1),Y-b*(2*x+1)-e*(2*y+1),sign];
      if(transforms[face])verify(map.every((v,j)=>v===transforms[face][j]));
      else transforms[face]=map;
      return face;
    }));
  }
  const anchor=transforms[startingFace!];
  verify(anchor&&anchor[0]===1&&anchor[3]===1);
  const exact:Point[]=Array(vertices.length);
  for(const [i,face] of faces.entries()){
    verify(transforms[i]);
    const [a,b,c,d,tx,ty]=transforms[i];
    for(const v of face){
      const [x,y]=source.vertices_coords[v];
      const u=a*x+c*y+(tx-anchor[4])*step/2,w=b*x+d*y+(ty-anchor[5])*step/2;
      if(exact[v])verify(exact[v][0]===u&&exact[v][1]===w);
      else exact[v]=[u,w];
      verify(Math.hypot(vertices[v][0]-u,vertices[v][1]-w)<=epsilon);
    }
  }
  result.geometry.vertices=exact;
  result.geometry.graph={...result.geometry.graph!,vertices_coords:exact};

  // Every positive-area overlapping pair has a common triangle. The local
  // stack tests have already checked crease nesting, non-penetration and
  // through-sheet order, including all unique material interfaces.
  const count=faces.length,seen=new Uint8Array(Math.ceil(count*count/8));
  const test=(i:number)=>seen[i>>>3]&(1<<(i&7));
  const orders:NonNullable<FlatFoldResult['layers']['faceOrders']>=[];
  for(const stack of stacks)for(let j=1;j<stack.length;j++)for(let k=0;k<j;k++){
    const upper=stack[k],lower=stack[j],bit=upper*count+lower;
    if(test(bit))continue;
    verify(upper!==lower&&!test(lower*count+upper));
    seen[bit>>>3]|=1<<(bit&7);
    orders.push([upper,lower,transforms[lower][6]]);
  }
  for(const [i,type] of source.edges_assignment.entries()){
    if(type==='B')continue;
    const [a,b]=source.edges_faces![i];
    verify(transforms[a][6]===-transforms[b][6]);
    const firstOnTop=(type==='M')===(transforms[a][6]===1);
    verify(test(firstOnTop?a*count+b:b*count+a));
  }
  result.layers={status:'solved',message:'已按四位数字的折痕和显色顺序验证静态平折。',faceOrders:orders};
  // Use the same exact arrangement and coverage certificate as a normal
  // editor fold. Missing pairs here would indicate a construction error.
  return diagnoseFlatLayerCoverage(result,()=>{throw Error('数字纸面有未覆盖的重叠关系。');});
}

// For a genuine oblique fold, the image of a grid diagonal can have
// unequal x/y spans. Compare every material vertex with the editor's
// independent reflection traversal, then restore the certified coordinates
// before testing coverage. Rounding a near miss would hide a thin sliver.
function certifyOblique(source:FoldGraph,result:FlatFoldResult,proof:ObliqueCertificate,epsilon:number){
  const {xy,uv,faces,front,above}=proof;
  const {vertices,startingFace}=result.geometry;
  verify(startingFace!==undefined&&faces.length===result.geometry.faces.length&&vertices.length===uv.length);
  verify(faces.every((ring,i)=>ring.length===result.geometry.faces[i].length&&ring.every((v,j)=>v===result.geometry.faces[i][j])));
  const root=faces[startingFace][0],x=xy[root][0]-uv[root][0],y=xy[root][1]-uv[root][1];
  const exact=uv.map(([u,v],i):Point=>{
    verify(source.vertices_coords[i][0]===xy[i][0]&&source.vertices_coords[i][1]===xy[i][1]);
    verify(Math.hypot(vertices[i][0]-u-x,vertices[i][1]-v-y)<=epsilon);
    return [u+x,v+y];
  });
  const count=faces.length,orders:NonNullable<FlatFoldResult['layers']['faceOrders']>=[];
  for(const key of above){
    const low=key%count;
    orders.push([Math.floor(key/count),low,front[low]?1:-1]);
  }
  result.geometry.vertices=exact;
  result.geometry.graph={...result.geometry.graph!,vertices_coords:exact};
  result.layers={status:'solved',message:'已验证斜折结构的静态平折、纸层和显色。',faceOrders:orders};
  return diagnoseFlatLayerCoverage(result,()=>{throw Error('数字纸面有未覆盖的重叠关系。');});
}

/** Only the unchanged generated CP, in its original orientation. Explicit
 * constraints, other solutions and edits always use the ordinary solver. */
export function analyzeNumberOrigami(request:FlatWorkerRequest,onSource?:(g:FoldGraph)=>void,onGeometry?:(g:FlatFoldResult)=>void){
  if('kind' in request)return;
  const {doc,options}=request;
  if(!doc.metadata?.numberOrigami||hasMaterialTopology(doc)||options?.flatCreases||options?.solutionIndex!==undefined||
    options?.constraints?.length||options?.relativeConstraints?.length||options?.layerAdjustment||options?.layerPreferences?.length)return;
  const prepared=readNumberDesign(doc);
  if(!prepared)return;
  const {model:expected,layout}=prepared;
  reportFlatComputationProgress({stage:'diagnostics',label:'校验数字折纸的材料与折痕'});
  let graph:FoldGraph|undefined;
  const report=diagnose(doc,source=>{graph=source.graph;});
  if(!graph||report.issues.some(i=>i.severity==='error'))return;
  const original=resolveStartingFace(expected.doc,graph),actual=resolveStartingFace(doc,graph);
  if(original.stale||actual.stale||original.face!==(options?.startingFace??actual.face))return;
  onSource?.(graph);
  const eps=epsilonFor(doc);
  const result=computeFlatGeometry(graph,eps,{startingFace:original.face});
  if(result.geometry.status!=='ready')return result;
  onGeometry?.(structuredClone(result));
  reportFlatComputationProgress({stage:'search',label:'复核数字的折后位置、接缝及全部纸层'});
  if(prepared.oblique)return certifyOblique(graph,result,prepared.oblique,eps);
  verify(layout);
  return certifyPlacement(graph,result,layout,expected.divisions,doc.paper.width/expected.divisions,eps);
}
