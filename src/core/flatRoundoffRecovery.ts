import ear from 'rabbit-ear';
import {distance,polygonArea} from './geometry';
import {hasWeakMaterialRings} from './materialWeak';
import {makeFlatFaceMatrices} from './flatFaceMatrices';
import {fitFlatContacts} from './flatContactFit';
import {fitPlanarIsometry,materialArithmeticBudget} from './planarIsometry';
import {acceptsRigidBoundaryGaps} from './flatRigidBoundaryGaps';
import type {FlatFoldResult,FoldGraph,Point} from './types';

// A newly generated reference can be placed around another fixed face only
// for the same material source, after its closure and rigidity were checked.
const calibratedSource=new WeakMap<FlatFoldResult['geometry'],FoldGraph>();

/** Produce a single, bounded geometric realization for both the contact solver
 * and exact visible surfaces. A caller must solve and certify it in full. */
export function flatRoundoffRecovery(input:FlatFoldResult,epsilon:number,source?:FoldGraph):FlatFoldResult|null {
  if(input.geometry.status!=='ready'||input.geometry.modified||!input.geometry.graph||!Number.isFinite(epsilon)||epsilon<=0)return null;
  const step=10**Math.floor(Math.log10(epsilon/100));
  const vertices:Point[]=input.geometry.vertices.map(p=>p.map(x=>Math.round(x/step)*step) as Point);
  let displacement=0;
  for(let v=0;v<vertices.length;v++){
    const p=vertices[v],original=input.geometry.vertices[v];
    if(!p.every(Number.isFinite))return null;
    displacement=Math.max(displacement,Math.hypot(p[0]-original[0],p[1]-original[1]));
  }
  if(!displacement||displacement>epsilon/100)return null;
  if(source&&(!sameTopology(input.geometry,source)||!acceptsRigidBoundaryGaps(source,vertices,epsilon)))return null;
  for(const face of input.geometry.faces){
    const before=polygonArea(face.map(v=>input.geometry.vertices[v]));
    const after=polygonArea(face.map(v=>vertices[v]));
    if(!Number.isFinite(after)||Math.abs(after)<=epsilon*epsilon||Math.sign(before)!==Math.sign(after))return null;
    // Distinct material corners must retain distinct projected positions.
    const positions=new Map<string,Point>();
    for(const v of face){
      const key=vertices[v].join(','),prior=positions.get(key),original=input.geometry.vertices[v];
      if(prior&&(prior[0]!==original[0]||prior[1]!==original[1]))return null;
      positions.set(key,original);
    }
  }
  return {...input,geometry:{...input.geometry,vertices,graph:{...input.geometry.graph,vertices_coords:vertices}},
    layers:{status:'unknown',message:'正在完整复核稳定后的折后坐标。'},
    warnings:[...input.warnings,`折后坐标已进行精度归一，最大调整 ${displacement.toExponential(2)} 毫米；层序与可见轮廓使用同一份坐标重新计算。`]};
}

// Register the CP coordinates of the stationary face in the displayed frame.
// Aligned results may already be reflected or rotated about a fixed face.
function stationaryFrame(cp:Point[],raw:Point[],face:number[],eps:number):number[]|null {
  if(face.every(i=>distance(cp[i],raw[i])<=eps))return [1,0,0,1,0,0];
  const first=face[0],a=cp[first],x=raw[first];
  const far=face.reduce((i,j)=>distance(cp[i],a)>distance(cp[j],a)?i:j);
  const b=cp[far],y=raw[far],length=distance(a,b),shown=distance(x,y);
  if(length<=eps||shown<=eps||Math.abs(length-shown)>eps*20)return null;
  const parity=Math.sign(polygonArea(face.map(i=>cp[i]))*polygonArea(face.map(i=>raw[i])));
  if(!parity)return null;
  const u=(b[0]-a[0])/length,v=(b[1]-a[1])/length,s=(y[0]-x[0])/shown,t=(y[1]-x[1])/shown;
  const m=[s*u+parity*t*v,t*u-parity*s*v,s*v-parity*t*u,t*v+parity*s*u,0,0];
  m[4]=x[0]-m[0]*a[0]-m[2]*a[1];m[5]=x[1]-m[1]*a[0]-m[3]*a[1];
  return m;
}

export function materialLengthError(cp:Point[],placed:Point[],faces:number[][]):number {
  let maximum=0;
  // Include diagonals: a sheared quadrilateral can keep every edge length.
  for(const face of faces)for(let a=0;a<face.length;a++)for(let b=a+1;b<face.length;b++){
    const i=face[a],j=face[b];
    maximum=Math.max(maximum,Math.abs(distance(cp[i],cp[j])-distance(placed[i],placed[j])));
  }
  return maximum;
}

/** Intersect the admissible scales of all material chords. A single positive
 * scale preserves angles and relative placement, including a genuine gap.
 * An empty intersection means the candidate has incompatible paper lengths. */
function fitMaterialScale(cp:Point[],placed:Point[],faces:number[][],root:number,eps:number):Point[]|null {
  if(materialLengthError(cp,placed,faces)<=eps)return placed;
  const anchor=faces[root];
  const origin=anchor.reduce(([x,y],v):Point=>[x+placed[v][0]/anchor.length,y+placed[v][1]/anchor.length],[0,0] as Point);
  const radius=placed.reduce((r,p)=>Math.max(r,distance(p,origin)),0);
  if(!(radius>eps))return null;
  let low=1-eps/radius,high=1+eps/radius;
  for(const face of faces)for(let i=0;i<face.length;i++)for(let j=i+1;j<face.length;j++){
    const a=face[i],b=face[j],length=distance(placed[a],placed[b]),material=distance(cp[a],cp[b]);
    if(a===b)continue;
    if(!(material>0&&length>0))return null;
    low=Math.max(low,(material-eps)/length);
    high=Math.min(high,(material+eps)/length);
    if(low>high)return null;
  }
  const scale=low+(high-low)/2;
  if(!(scale>0&&Number.isFinite(scale)))return null;
  return placed.map(([x,y])=>[origin[0]+(x-origin[0])*scale,origin[1]+(y-origin[1])*scale]);
}

function sameTopology(geom:FlatFoldResult['geometry'],source:FoldGraph):boolean {
  const graph=geom.graph,same=(a:unknown,b:unknown)=>a===b||JSON.stringify(a)===JSON.stringify(b);
  if(!graph||!same(geom.faces,source.faces_vertices)||graph.zhezhi_flatCreases!==source.zhezhi_flatCreases)return false;
  return (['faces_vertices','edges_vertices','edges_assignment','faces_edges','edges_faces','faces_faces',
    'faces_holes','faces_holeEdges','faces_holeFaces'] as const).every(key=>same(graph[key],source[key]));
}

/** A multi-face fit is only a candidate. Keep original material identities,
 * verify every diagonal and the stationary face, then require a fresh solve. */
export function flatFittedContactCandidate(input:FlatFoldResult,epsilon:number,source:FoldGraph):FlatFoldResult|null {
  const geom=input.geometry,raw=geom.vertices,faces=source.faces_vertices,cp=source.vertices_coords,root=geom.startingFace??0;
  if(geom.status!=='ready'||geom.modified||!faces?.[root]||cp.length!==raw.length||!(epsilon>0)||!Number.isFinite(epsilon)||
     source.faces_holes?.some(rings=>rings.length)||hasWeakMaterialRings(source)||!sameTopology(geom,source))return null;
  let fixed=stationaryFrame(cp,raw,faces[root],epsilon);
  if(!fixed)return null;
  // Saved step poses can be quarter-turned. A tiny fixed-face closure error
  // must not become a new rotation of every subsequent material traversal.
  // Use the exact orientation only if every original stationary corner agrees.
  const cardinal=fixed.slice(0,4).map(Math.round);
  if(cardinal.some((value,i)=>value!==fixed![i])&&Math.abs(cardinal[0]*cardinal[3]-cardinal[1]*cardinal[2])===1&&
    cardinal[0]**2+cardinal[1]**2===1&&cardinal[2]**2+cardinal[3]**2===1){
    const face=faces[root],placement=[...cardinal,0,0];
    for(const v of face){
      placement[4]+=(raw[v][0]-cardinal[0]*cp[v][0]-cardinal[2]*cp[v][1])/face.length;
      placement[5]+=(raw[v][1]-cardinal[1]*cp[v][0]-cardinal[3]*cp[v][1])/face.length;
    }
    if(face.every(v=>distance(raw[v],ear.math.multiplyMatrix2Vector2(placement,cp[v]))<=epsilon))fixed=placement;
  }
  const fit=fitFlatContacts(source,raw,root,fixed,epsilon);
  const vertices=fit&&(fit.skippedTraversal?fitMaterialScale(cp,fit.vertices,faces,root,epsilon):fit.vertices);
  if(!vertices||vertices.some(p=>!p.every(Number.isFinite))||faces[root].some(v=>
    distance(vertices[v],ear.math.multiplyMatrix2Vector2(fixed!,cp[v]))>epsilon||distance(vertices[v],raw[v])>epsilon))return null;
  let moved=0;
  for(let i=0;i<vertices.length;i++)moved=Math.max(moved,distance(vertices[i],raw[i]));
  if(!(moved>0&&moved<=20*epsilon))return null;
  for(const face of faces){
    const before=polygonArea(face.map(v=>raw[v])),after=polygonArea(face.map(v=>vertices[v]));
    if(Math.abs(after)<=epsilon*epsilon||Math.sign(before)!==Math.sign(after))return null;
    const occupied=new Map<string,number>();
    for(const v of face){
      const key=vertices[v].join(','),prior=occupied.get(key);
      if(prior!==undefined&&distance(raw[v],raw[prior])>0)return null;
      occupied.set(key,v);
    }
  }
  const strain=materialLengthError(cp,vertices,faces);
  if(!(strain<=epsilon&&strain<materialLengthError(cp,raw,faces)))return null;
  const geometry={...geom,vertices,graph:{...geom.graph!,vertices_coords:vertices}};
  calibratedSource.set(geometry,source);
  return {...input,geometry,layers:{status:'unknown',message:'正在复核按材料等距条件校准的接触。'},
    warnings:[...input.warnings,`已按各纸面的等距变换校准折后接触，最大位移 ${moved.toExponential(2)} 毫米，材料长度最大偏差 ${strain.toExponential(2)} 毫米。`]};
}

/** Use one material frame for all choices of fixed face. The reference is
 * computed from the source, never from a saved layer certificate. Only the
 * final rigid placement depends on the chosen face or restored view. */
export function flatArithmeticContactFrame(input:FlatFoldResult,epsilon:number,source:FoldGraph,
  reference:()=>FlatFoldResult,closure?:number):FlatFoldResult|null {
  const geom=input.geometry,raw=geom.vertices;
  if(source.zhezhi_flatCreases!=='marks'||geom.modified||geom.status!=='ready'||!(epsilon>0)||!Number.isFinite(epsilon)||
    raw.length!==source.vertices_coords.length||!sameTopology(geom,source))return null;
  const {unit,limit}=materialArithmeticBudget(source.vertices_coords,epsilon);
  if(!(limit>0)||!Number.isFinite(unit))return null;
  const restored=closure===undefined;
  if(restored){
    if(JSON.stringify(raw)!==JSON.stringify(geom.graph!.vertices_coords))return null;
  }else if(!(closure>8*unit&&closure<=limit))return null;

  const base=reference();
  if((base.geometry.startingFace??0)!==0||base.geometry.modified)return null;
  const fitted=flatFittedContactCandidate(base,limit,source);
  if(!fitted||fitted.geometry.vertices.some((p,i)=>distance(p,base.geometry.vertices[i])>limit))return null;
  const candidate=base===input?fitted:placeVerifiedMaterial(input,fitted.geometry.vertices,source,limit,0,restored?raw:source.vertices_coords);
  if(!candidate)return null;
  const vertices=candidate.geometry.vertices;
  // The common frame already passed a strict decrease in material error.
  // Re-registering it must not introduce strain beyond rounding the isometry.
  if(materialLengthError(source.vertices_coords,vertices,geom.faces)>materialLengthError(source.vertices_coords,raw,geom.faces)+8*unit||
    !acceptsRigidBoundaryGaps(source,vertices,limit))return null;
  return candidate;
}

/** Independent local recovery when a canonical frame could not be established.
 * The contact solver and exact verifier retain the original CP precision. */
export function flatArithmeticContactCandidate(input:FlatFoldResult,epsilon:number,source:FoldGraph):FlatFoldResult|null {
  if(source.zhezhi_flatCreases!=='marks'||input.geometry.modified||!(epsilon>0)||!Number.isFinite(epsilon)||
     input.layers.selfDiagnosis?.status!=='conflict'||input.layers.selfDiagnosis.stage!=='遗漏关系补全')return null;
  const {limit}=materialArithmeticBudget(source.vertices_coords,epsilon);
  const candidate=flatFittedContactCandidate(input,limit,source);
  if(!candidate||candidate.geometry.vertices.some((p,i)=>distance(p,input.geometry.vertices[i])>limit))return null;
  return candidate;
}

/** Only join coordinates supported by overlapping closure estimates of the
 * same material corners. Nearby parallel lines alone are not contact evidence. */
export function flatContactRoundoffCandidate(input:FlatFoldResult,epsilon:number,source:FoldGraph):FlatFoldResult|null {
  const geom=input.geometry,raw=geom.vertices,faces=source.faces_vertices,cp=source.vertices_coords,root=geom.startingFace??0;
  if(geom.status!=='ready'||geom.modified||!geom.graph||!faces?.[root]||cp.length!==raw.length||!(epsilon>0)||!Number.isFinite(epsilon)||
    source.faces_holes?.some(r=>r.length)||hasWeakMaterialRings(source)||!sameTopology(geom,source))return null;
  const fixed=stationaryFrame(cp,raw,faces[root],epsilon);
  if(!fixed)return null;
  const apply=ear.math.multiplyMatrix2Vector2,multiply=ear.math.multiplyMatrices2;
  const folded={...source,edges_foldAngle:source.edges_assignment.map(a=>a==='M'?-180:a==='V'||a==='U'?180:0)};
  let scale=1;
  for(const p of [...raw,...cp])scale=Math.max(scale,Math.abs(p[0]),Math.abs(p[1]));
  const noise=128*Number.EPSILON*scale;
  if(noise>=epsilon/10)return null;
  // Use the source boundary direction as a covariant frame for an oblique CP.
  let longest=0,axis:Point=[1,0];
  for(const [e,[a,b]] of source.edges_vertices.entries())if(source.edges_assignment[e]==='B'){
    const length=distance(cp[a],cp[b]);
    if(length>longest){longest=length;axis=[(cp[b][0]-cp[a][0])/length,(cp[b][1]-cp[a][1])/length];}
  }
  if(!longest)return null;
  // A placed model can have a different world frame from the original sheet.
  // Keep exact source axes if the rotation only differs by closure noise.
  const placed:Point=[fixed[0]*axis[0]+fixed[2]*axis[1],fixed[1]*axis[0]+fixed[3]*axis[1]];
  const along=Math.abs(placed[0]*axis[0]+placed[1]*axis[1]),across=Math.abs(placed[1]*axis[0]-placed[0]*axis[1]);
  if(Math.min(along,across)*scale>epsilon)axis=placed;
  const project=(p:Point):Point=>[axis[0]*p[0]+axis[1]*p[1],axis[0]*p[1]-axis[1]*p[0]];
  const local=raw.map(project),low=local.map(p=>[...p] as Point),high=local.map(p=>[...p] as Point);
  const minimumWitness=epsilon/100,firstPrediction:(Point|undefined)[]=Array(raw.length);
  let closure=0;
  for(const start of new Set([root,0,faces.length-1,Math.floor(faces.length/2),Math.floor(faces.length/4)])){
    const matrices=makeFlatFaceMatrices(folded,start),inverse=ear.math.invertMatrix2(matrices[root]);
    if(!inverse)return null;
    const frame=multiply(fixed,inverse);
    for(let f=0;f<faces.length;f++){
      const matrix=multiply(frame,matrices[f]);
      for(const v of faces[f]){
        const p=project(apply(matrix,cp[v])),error=distance(p,local[v]);
        if(!Number.isFinite(error)||error>20*epsilon)return null;
        const first=firstPrediction[v];
        if(first)closure=Math.max(closure,distance(p,first));else firstPrediction[v]=p;
        for(const d of [0,1]){low[v][d]=Math.min(low[v][d],p[d]);high[v][d]=Math.max(high[v][d],p[d]);}
      }
    }
  }
  if(closure<=minimumWitness)return null;
  const overlaps=(i:number,j:number,d:number)=>Math.max(low[i][d],low[j][d])<=Math.min(high[i][d],high[j][d])+noise;
  const groups=local.map((_,i)=>i);
  const find=(parents:number[],i:number)=>{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;};
  const order=groups.slice().sort((i,j)=>local[i][0]-local[j][0]);
  for(let n=0;n<order.length;n++){
    const i=order[n];
    for(let k=n+1;k<order.length;k++){
      const j=order[k];if(local[j][0]-local[i][0]>2*epsilon)break;
      if(distance(local[i],local[j])<=2*epsilon&&overlaps(i,j,0)&&overlaps(i,j,1))groups[find(groups,j)]=find(groups,i);
    }
  }
  const next=local.map(p=>[...p] as Point);
  for(const d of [0,1]){
    const parents=groups.slice();
    for(const [a,b] of source.edges_vertices)if(Math.abs(local[a][d]-local[b][d])<=2*epsilon&&overlaps(a,b,d)){
      parents[find(parents,b)]=find(parents,a);
    }
    const ranges=new Map<number,Point>();
    for(let i=0;i<local.length;i++){
      const id=find(parents,i),x=local[i][d],range=ranges.get(id);
      if(range){range[0]=Math.min(range[0],x);range[1]=Math.max(range[1],x);}else ranges.set(id,[x,x]);
    }
    for(let i=0;i<local.length;i++){
      const range=ranges.get(find(parents,i))!;
      if(range[1]-range[0]>2*epsilon)return null;
      next[i][d]=range[0]+(range[1]-range[0])/2;
    }
  }
  const vertices=next.map(([x,y],i):Point=>x===local[i][0]&&y===local[i][1]?raw[i]:[axis[0]*x-axis[1]*y,axis[1]*x+axis[0]*y]);
  let moved=0;
  for(let i=0;i<raw.length;i++)moved=Math.max(moved,distance(raw[i],vertices[i]));
  if(!(moved>noise&&moved<=epsilon))return null;
  for(const face of faces){
    const before=polygonArea(face.map(i=>raw[i])),after=polygonArea(face.map(i=>vertices[i]));
    if(!Number.isFinite(after)||Math.sign(before)!==Math.sign(after)||Math.abs(after)<=epsilon*epsilon)return null;
    const corners=new Map<string,number>();
    for(const i of face){
      const key=vertices[i].join(','),prior=corners.get(key);
      if(prior!==undefined&&distance(raw[prior],raw[i])>0)return null;
      corners.set(key,i);
    }
  }
  const adjustedStrain=materialLengthError(cp,vertices,faces);
  if(!(adjustedStrain<=epsilon&&adjustedStrain<=materialLengthError(cp,raw,faces)+noise)||!acceptsRigidBoundaryGaps(source,vertices,epsilon))return null;
  const geometry={...geom,vertices,graph:{...geom.graph,vertices_coords:vertices}};
  calibratedSource.set(geometry,source);
  return {...input,geometry,
    layers:{status:'unknown',message:'正在按校准后的折叠位置复核纸层。'},
    warnings:[...input.warnings,`折后接触坐标已按同一材料顶点的折叠闭合误差校准，最大调整 ${moved.toExponential(2)} 毫米。`]};
}

/** Place a geometrically verified common fold in the selected face's CP frame.
 * Use a single rotation or reflection for every corner; preserve local distances. */
export function flatPlacedContactCandidate(input:FlatFoldResult,reference:FlatFoldResult,source:FoldGraph,epsilon:number,closureResidual=0):FlatFoldResult|null {
  const ref=reference.geometry;
  if(calibratedSource.get(ref)!==source||ref.modified||(ref.startingFace??0)===(input.geometry.startingFace??0))return null;
  return placeVerifiedMaterial(input,ref.vertices,source,epsilon,closureResidual);
}

function placeVerifiedMaterial(input:FlatFoldResult,reference:Point[],source:FoldGraph,epsilon:number,closureResidual:number,
  stationary=source.vertices_coords):FlatFoldResult|null{
  const raw=input.geometry,cp=source.vertices_coords;
  const face=source.faces_vertices?.[raw.startingFace??0];
  if(raw.modified||raw.status!=='ready'||!raw.graph||!face?.length||!(epsilon>0)||!Number.isFinite(epsilon)||
    raw.vertices.length!==cp.length||!Number.isFinite(closureResidual)||closureResidual<0||closureResidual>20*epsilon||!sameTopology(raw,source))return null;
  const parity=Math.sign(polygonArea(face.map(i=>reference[i]))*polygonArea(face.map(i=>stationary[i])));
  if(!parity)return null;
  // Try to register only the stationary face first. When its material
  // corners carry different closure errors, fit all vertices and enforce
  // the same strict stationary-face tolerance afterwards.
  for(const local of [true,false]){
    const indices=local?face:raw.vertices.map((_,i)=>i);
    const target=local?stationary:raw.vertices;
    const register=fitPlanarIsometry(reference,target,indices,parity);
    if(!register)continue;
    const vertices=reference.map(register);
    if(!face.every(i=>distance(stationary[i],vertices[i])<=epsilon))continue;
    let moved=0;
    for(let i=0;i<vertices.length;i++)moved=Math.max(moved,distance(raw.vertices[i],vertices[i]));
    // A different traversal may already yield multiple positions for one
    // material corner. Only a whole-model isometry may use that observed
    // closure span; the fixed face and calibrated material keep source precision.
    if(!(moved>0&&moved<=Math.max(epsilon,closureResidual)&&materialLengthError(cp,vertices,raw.faces)<=epsilon))continue;
    const geometry={...raw,vertices,graph:{...raw.graph,vertices_coords:vertices}};
    calibratedSource.set(geometry,source);
    return {...input,geometry,
      layers:{status:'unknown',message:'正在按选定固定面的折叠位置复核纸层。'},
      warnings:[...input.warnings,`折后坐标已按统一的材料闭合结果配准至固定面，最大调整 ${moved.toExponential(2)} 毫米。`]};
  }
  return null;
}

/** Bridge an independently calibrated material-frame reference back to the
 * source coordinate system. Edge assignments, material incidences, oriented
 * rings and all CP coordinates must describe the same physical sheet. */
export function flatMaterialFramePlacement(input:FlatFoldResult,source:FoldGraph,epsilon:number,closureResidual:number,
  localGraph:FoldGraph,localResult:FlatFoldResult,localIndexByPublicVertex:number[],frame:{origin:Point;axis:Point},localIndexByPublicFace:number[]):FlatFoldResult|null{
  const local=localResult.geometry,faces=source.faces_vertices,localFaces=localGraph.faces_vertices;
  const [u,v]=frame.axis,[x,y]=frame.origin;
  if(input.geometry.modified||local.modified||calibratedSource.get(local)!==localGraph||
    !faces||!localFaces||!sameTopology(local,localGraph)||!sameTopology(input.geometry,source)||
    source.faces_holes?.some(r=>r.length)||localGraph.faces_holes?.some(r=>r.length)||hasWeakMaterialRings(source)||
    !(Math.abs(Math.hypot(u,v)-1)<=32*Number.EPSILON)||!Number.isFinite(x)||!Number.isFinite(y))return null;
  const bijective=(map:number[],size:number,count:number)=>map.length===size&&size===count&&new Set(map).size===size&&map.every(i=>Number.isInteger(i)&&i>=0&&i<count);
  if(!bijective(localIndexByPublicVertex,source.vertices_coords.length,localGraph.vertices_coords.length)||
    !bijective(localIndexByPublicFace,faces.length,localFaces.length)||source.zhezhi_flatCreases!==localGraph.zhezhi_flatCreases||
    source.edges_vertices.length!==localGraph.edges_vertices.length)return null;
  const edgeKey=(a:number,b:number)=>a<b?`${a},${b}`:`${b},${a}`;
  const localEdges=new Map(localGraph.edges_vertices.map(([a,b],i)=>[edgeKey(a,b),i]));
  if(localEdges.size!==localGraph.edges_vertices.length||Boolean(source.edges_faces)!==Boolean(localGraph.edges_faces))return null;
  for(const [i,[a,b]] of source.edges_vertices.entries()){
    const key=edgeKey(localIndexByPublicVertex[a],localIndexByPublicVertex[b]),j=localEdges.get(key);
    if(j===undefined||source.edges_assignment[i]!==localGraph.edges_assignment[j]||
      source.edges_foldAngle[i]!==localGraph.edges_foldAngle[j])return null;
    if(source.edges_faces&&localGraph.edges_faces){
      const expected=source.edges_faces[i].map(f=>localIndexByPublicFace[f]).sort((p,q)=>p-q);
      const found=localGraph.edges_faces[j].slice().sort((p,q)=>p-q);
      if(expected.length!==found.length||expected.some((f,k)=>f!==found[k]))return null;
    }
    localEdges.delete(key);
  }
  const toWorld=([a,b]:Point):Point=>[x+u*a-v*b,y+v*a+u*b];
  let scale=Math.max(1,Math.abs(x),Math.abs(y));
  for(const p of source.vertices_coords)scale=Math.max(scale,Math.abs(p[0]),Math.abs(p[1]));
  const noise=128*Number.EPSILON*scale;
  if(noise>=epsilon/10||!localIndexByPublicVertex.every((j,i)=>distance(toWorld(localGraph.vertices_coords[j]),source.vertices_coords[i])<=noise))return null;
  for(const [i,face] of faces.entries()){
    const ring=localFaces[localIndexByPublicFace[i]],start=ring.indexOf(localIndexByPublicVertex[face[0]]);
    if(start<0||ring.length!==face.length||!face.every((p,k)=>localIndexByPublicVertex[p]===ring[(start+k)%ring.length]))return null;
  }
  const reference=localIndexByPublicVertex.map(j=>toWorld(local.vertices[j]));
  return placeVerifiedMaterial(input,reference,source,epsilon,closureResidual);
}
