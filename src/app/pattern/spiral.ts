import type {Mesh,Resolve,SpiralSpec,XY} from './model';

export type SpiralSource={arms:number;shift:number;layers:number;turn:number;subdivide:boolean;editedVertices?:number[]};

/** There is no repeat-cell budget for a spiral. Bound allocation using the
 * shared engine vertex/edge envelope, including the finite cap. A disk has
 * E=V+F-1. Check before looping, including inputs such as 10^15 layers. */
export function spiralSize(arms:number,shift:number,layers:number,subdivide:boolean){
  if(!Number.isSafeInteger(arms)||arms<3)throw Error('螺旋臂数须为不小于 3 的整数。');
  if(!Number.isSafeInteger(shift)||shift<0)throw Error('螺旋错层须为非负整数。');
  if(!Number.isSafeInteger(layers)||layers<1)throw Error('螺旋层数须为正整数。');
  if(typeof subdivide!=='boolean')throw Error('需要明确是否进行三角细分。');
  if(arms>24||shift>21)throw Error('补心面最多 24 边，请减少臂数或错层。');
  const vertices=arms*(layers+shift+2);
  const faces=arms*(layers*(subdivide?2:1)+1)+1;
  const edges=vertices+faces-1;
  if(vertices>3000||edges>6000)throw Error('母网本身已超出计算引擎的 3000 个顶点或 6000 条边，请减少递推层数或臂数。');
  return {vertices,faces,edges};
}

const rad=Math.PI/180;
const cross=([x,y]:XY,[u,v]:XY)=>x*v-y*u;
const minus=([x,y]:XY,[u,v]:XY):XY=>[x-u,y-v];
const length=([x,y]:XY)=>Math.hypot(x,y);
const dot=([x,y]:XY,[u,v]:XY)=>x*u+y*v;

/** The sign at the lower endpoint is positive, at the upper endpoint negative. */
function bisect(lo:number,hi:number,f:(x:number)=>number){
  if(!(f(lo)>0&&f(hi)<0))throw Error('无法在螺旋主分支内确认解，请调整错层或步进角。');
  for(let i=0;i<64;i++){
    const mid=(lo+hi)/2;
    if(mid===lo||mid===hi)break;
    if(f(mid)>0)lo=mid;
    else hi=mid;
  }
  return (lo+hi)/2;
}

/** 相邻三臂 A1′=P(i−1,0)、A2=P(i,1)、An2=P(i+1,k)。
 * k=1 时令 u=φ−θ，共线要求 S cos(φ/2)=cos(φ/2+u)。
 * 代入共圆方程得 sin u · [2 sin u−sin(φ+u)]=0。舍去退化的 u=0，
 * 余下唯一解满足 exp(iu)/S=2−exp(−iφ)，即 A2 恰是另两点的中点。 */
function alignedTurn(phi:number,k:number){
  // k≥2 时 v=φ−(k−1)θ 满足 0<v≤u<π。共线需
  // S^(1−k) sin u + S sin v = sin(u+v)。若 u+v≥π，右端非正；
  // 否则 sin u≥sin v，左端≥sin u+sin v>sin(u+v)。
  if(k>1)throw Error('错层大于 0 时相邻三臂在主分支无共线解，请关闭三点共线反求或把错层设为 0。');
  return phi-Math.atan2(Math.sin(phi),2-Math.cos(phi));
}

export function spiralSource(spec:SpiralSpec,resolve:Resolve):SpiralSource{
  const arms=resolve(spec.arms),shift=resolve(spec.shift),layers=resolve(spec.layers);
  spiralSize(arms,shift,layers,spec.subdivide);
  const turn=spec.align?alignedTurn(2*Math.PI/arms,shift+1)/rad:resolve(spec.turn);
  if(!(turn>0&&turn<360/(arms*(shift+1))))
    throw Error(`螺旋步进角须大于 0° 且小于 360°/(${arms}×${shift+1})，端点会退化。`);
  return {arms,shift,layers,turn,subdivide:spec.subdivide};
}

function spiralRatio(phi:number,k:number,theta:number){
  const a=Math.cos((phi-(k-1)*theta)/2);
  const b=Math.cos((phi-(k+1)*theta)/2);
  // Reorder the cyclicity equation to avoid subtracting near-equal cosines.
  // (1-S)(1-S^k) decreases from 1 to 0 and S+S^k strictly increases.
  const delta=2*Math.sin(theta/2)*Math.sin((phi-k*theta)/2);
  const s=bisect(0,1,x=>a*(1-x)*(1-x**k)-delta*(x+x**k));
  const denominator=b-a*s**k;
  if(!(s>0&&s<1&&denominator>1e-12))throw Error('螺旋缩放或方程分母退化，请将步进角移离区间端点。');
  return {ratio:s,error:Math.abs(s-(a-b*s**k)/denominator)};
}

// Compute the circumcenter relative to A, independently of the ratio equation.
function circleError(a:XY,b:XY,c:XY,d:XY){
  const u=minus(b,a),v=minus(d,a),w=minus(c,a),det=2*cross(u,v);
  if(!(det>1e-10*length(u)*length(v)))throw Error('螺旋四边形顶点共线或方向错误。');
  const p=dot(u,u),q=dot(v,v);
  const center:XY=[(p*v[1]-q*u[1])/det,(q*u[0]-p*v[0])/det];
  return Math.abs(length(minus(w,center))/length(center)-1);
}

function verifyDisk({vertices,faces,faceIds}:Mesh,m:number,k:number){
  // The exterior contour goes from (a,0) to (a,k), then to (a-1,0).
  // Its polar angle strictly increases by θ or φ-kθ, for one full turn.
  // Positive convex cells with all internal halfedges cancelled therefore
  // cover the disk once (winding number), without gaps or overlapping cells.
  const boundary=new Set<string>();
  for(let a=0;a<m;a++){
    for(let j=0;j<k;j++)boundary.add(`${a+j*m}/${a+(j+1)*m}`);
    boundary.add(`${a+k*m}/${(a+m-1)%m}`);
  }
  const buckets=new Map<string,number[]>();
  for(const [i,p] of vertices.entries()){
    const x=Math.floor(p[0]/1e-6),y=Math.floor(p[1]/1e-6),key=x+','+y;
    for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++){
      const near=buckets.get(a+','+b);
      if(near)for(const j of near)if(length(minus(p,vertices[j]))<1e-6)
        throw Error(`螺旋顶点 ${i} 与 ${j} 距离过近，请减少层数或调整步进角。`);
    }
    const cell=buckets.get(key);
    if(cell)cell.push(i);else buckets.set(key,[i]);
  }
  const edges=new Set<string>();
  let areaEdges=0;
  for(const [index,face] of faces.entries()){
    let maxCross=0;
    for(let i=0;i<face.length;i++){
      const a=face[i],b=face[(i+1)%face.length],c=face[(i+2)%face.length];
      const turn=cross(minus(vertices[b],vertices[a]),minus(vertices[c],vertices[b]));
      if(!(turn>0))throw Error(`螺旋面 ${faceIds[index]} 共线、反向或不凸。`);
      maxCross=Math.max(maxCross,turn);
      const key=`${a}/${b}`;
      if(edges.has(key))throw Error(`螺旋面 ${faceIds[index]} 的共边方向重复。`);
      edges.add(key);
      areaEdges++;
    }
    if(maxCross<1e-9)throw Error(`螺旋面 ${faceIds[index]} 过小，请减少层数或调整步进角。`);
  }
  const edgeCount=(areaEdges+boundary.size)/2;
  for(const key of edges){
    const [a,b]=key.split('/');
    if(!edges.has(`${b}/${a}`)&&!boundary.delete(key))throw Error('螺旋母网存在未配对的接缝。');
  }
  if(boundary.size||vertices.length-edgeCount+faces.length!==1)throw Error('螺旋母网的边界或补心不完整。');
}

/** Unit outer radius, mathematical y-up orientation. Only the recurrent
 * quadrilaterals are subject to cyclicity. The finite cap is independent. */
export function spiralMesh(spec:SpiralSpec,resolve:Resolve):{mesh:Mesh;ratio:number;turn:number;residual:number}{
  const {arms:m,shift:n,layers,turn}=spiralSource(spec,resolve),k=n+1;
  const phi=2*Math.PI/m;
  const theta=turn*rad;
  const {ratio,error}=spiralRatio(phi,k,theta);
  if(2*Math.sin(phi/2)*ratio**(layers+k)<1e-6)
    throw Error('最内圈螺旋顶点距离过近，请减少递推层数或调整步进角。');
  const vertexIds:string[]=[];
  const mesh:Mesh={vertices:[],vertexIds,faces:[],faceIds:[],sourceIds:[]};
  const {vertices}=mesh;
  const p=(a:number,j:number)=>j*m+(a%m);
  const add=(face:number[],id:string,source:string)=>{
    mesh.faces.push(face);mesh.faceIds.push(id);mesh.sourceIds.push(source);
  };
  for(let j=0;j<=layers+k;j++){
    const radius=ratio**j;
    for(let a=0;a<m;a++){
      const angle=j*theta-a*phi;
      vertexIds.push(`@s:${m}:${n}:${j}:${a}`);
      vertices.push([radius*Math.cos(angle),radius*Math.sin(angle)]);
    }
  }
  let residual=error;
  const step:XY=[ratio*Math.cos(theta),ratio*Math.sin(theta)];
  for(let j=0;j<layers+k;j++)for(let arm=0;arm<m;arm++){
    // 与按极坐标直接生成的点对照，含最内圈和补心边界。
    const [x,y]=vertices[p(arm,j)],b=vertices[p(arm,j+1)];
    const expected:XY=[x*step[0]-y*step[1],x*step[1]+y*step[0]];
    residual=Math.max(residual,length(minus(b,expected))/length(b));
    if(spec.align){
      const u=minus(b,vertices[p(arm+m-1,j)]),v=minus(vertices[p(arm+1,j+1)],b);
      residual=Math.max(residual,length(minus(u,v))/length(u));
    }
  }
  for(let j=0;j<layers;j++)for(let arm=0;arm<m;arm++){
    const a=p(arm,j),b=p(arm,j+1),c=p(arm+1,j+k+1),d=p(arm+1,j+k);
    residual=Math.max(residual,circleError(vertices[a],vertices[b],vertices[c],vertices[d]));
    const id=`spiral-${j}-${arm}`;
    // Split across BD, keeping the outer tip A and the inner tip C separate.
    if(spec.subdivide){
      add([a,b,d],id+'-outer','spiral-outer');
      add([b,c,d],id+'-inner','spiral-inner');
    }else add([a,b,c,d],id,'spiral-cell');
  }
  if(!(residual<1e-8))throw Error('螺旋缩放、共圆或三点共线复核失败，请调整步进角或错层。');
  const q=(a:number)=>p(a,layers+k);
  for(let a=0;a<m;a++){
    const cap=[q(a+1)];
    for(let j=layers;j<=layers+k;j++)cap.push(p(a,j));
    add(cap,`spiral-cap-${a}`,'spiral-cap');
  }
  add(Array.from({length:m},(_,a)=>q(m-a)),'spiral-center','spiral-center');
  verifyDisk(mesh,m,k);
  return {mesh,ratio,turn,residual};
}

/** Deformation may change positions, not the ordered incidences of the
 * recurrent cells. Never attest a sketch by a source name or counts alone. */
export function detachedSource(base:SpiralSource,mesh:Pick<Mesh,'vertices'|'faces'>):SpiralSource|undefined{
  const size=spiralSize(base.arms,base.shift,base.layers,base.subdivide);
  if(size.vertices!==mesh.vertices.length||size.faces!==mesh.faces.length)return;
  const {mesh:reference}=spiralMesh({...base,align:false},Number);
  if(mesh.faces.some((f,i)=>f.length!==reference.faces[i].length||f.some((v,j)=>v!==reference.faces[i][j])))return;
  const editedVertices:number[]=[];
  for(const [i,p] of mesh.vertices.entries()){
    if(length(minus(p,reference.vertices[i]))>1e-10)editedVertices.push(i);
  }
  return editedVertices.length?{...base,editedVertices}:base;
}
