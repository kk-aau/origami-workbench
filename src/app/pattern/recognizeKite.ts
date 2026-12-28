import {arrayMesh} from './array';
import {evaluateScalar,evaluateVariables} from './expressions';
import type {Mesh,PatternDocument,XY} from './model';
import {spiralMesh} from './spiral';
import {recognizeFaces} from './topology';

const edge=(a:number,b:number)=>a<b?a+'/'+b:b+'/'+a;
function ringEdges(faces:number[][]){
  const result=new Set<string>();
  for(const face of faces)face.forEach((a,i)=>result.add(edge(a,face[(i+1)%face.length])));
  return result;
}
function cycle(face:number[]){
  const i=face.indexOf(Math.min(...face));
  return [...face.slice(i),...face.slice(0,i)].join('/');
}

function drawing(doc:PatternDocument,coords:Record<string,XY>,mesh?:Mesh){
  if(doc.source!=='sketch')throw Error('请先切换至草图，再识别风筝网。');
  // A line drawing may exceed the ordinary face-recognition budget. Work
  // directly on its segments, without filling the hole as one large face.
  const single=doc.array.kind==='single';
  const draft=single||doc.faces.length?doc:recognizeFaces(doc,coords);
  const ids=new Map(draft.points.map(({id},i)=>[id,i]));
  const lookup=(id:string)=>{
    const i=ids.get(id);
    if(i===undefined)throw Error('草图引用的点已丢失，请检查线段和面。');
    return i;
  };
  const segments=new Set<string>();
  const faces=draft.faces.map(f=>f.points.map(lookup));
  const boundaries=ringEdges(faces);
  for(const e of draft.edges){
    if(e.kind!=='segment')continue;
    const key=edge(lookup(e.a),lookup(e.b));
    if(e.a===e.b||segments.has(key))throw Error('草图含零长或重复线段，请检查端点。');
    if(draft.faces.length&&!boundaries.has(key))throw Error('草图含未参与母面的线段，请检查悬边或多余斜线。');
    segments.add(key);
  }
  if(single&&(!mesh||!faces.length)){
    if(!segments.size&&!faces.length)throw Error('请先绘制完整风筝网或将单臂旋转成环。');
    return {vertices:draft.points.map(p=>coords[p.id]),faces,segments:faces.length?boundaries:segments};
  }
  const values=evaluateVariables(draft.variables);
  const expanded=arrayMesh(draft,coords,v=>evaluateScalar(v,values));
  // Never convert a stale preview or a different array from a previous solve.
  if(mesh&&doc.faces.length&&(mesh.vertices.length!==expanded.vertices.length||
    mesh.faces.length!==expanded.faces.length||
    mesh.vertices.some(([x,y],i)=>x!==expanded.vertices[i][0]||y!==expanded.vertices[i][1])||
    mesh.faces.some((f,i)=>cycle(f)!==cycle(expanded.faces[i]))))
    throw Error('母网预览与当前草图不一致，请等阵列更新后重试。');
  return {vertices:expanded.vertices,faces:expanded.faces,segments:ringEdges(expanded.faces)};
}

/** Recognize a complete half-step kite net up to a direct similarity.
 * Coordinates, all edges and (when present) face cycles must correspond
 * bijectively. Only the complete final cap can be absent. */
export function recognizeKite(doc:PatternDocument,coords:Record<string,XY>,mesh?:Mesh):
  {arms:number;layers:number;turn:number;withCap:boolean}{
  const {vertices,faces,segments}=drawing(doc,coords,mesh);
  if(!vertices.length||vertices.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))
    throw Error('草图含未解出的顶点，请先检查坐标和约束。');
  // Complete rings have a common centroid even before adding the cap.
  const cx=vertices.reduce((s,p)=>s+p[0],0)/vertices.length;
  const cy=vertices.reduce((s,p)=>s+p[1],0)/vertices.length;
  const radii=vertices.map(([x,y])=>Math.hypot(x-cx,y-cy));
  const radius=Math.max(...radii);
  if(!(radius>0&&Number.isFinite(radius)))throw Error('草图半径退化，请检查重合点和坐标。');
  const eps=1e-8;
  const arms=radii.filter(r=>radius-r<=eps*radius).length;
  const layers=vertices.length/arms-2;
  if(arms<5||arms>24||!Number.isInteger(layers)||layers<3)
    throw Error('各圈点数或圆心不一致，请检查缺点、偏移和阵列接缝。编织需要 5 至 24 臂，至少 3 层。');
  const turn=180/arms,half=Math.PI/arms;
  const [x0,y0]=vertices[radii.indexOf(radius)];
  const phase=Math.atan2(y0-cy,x0-cx);
  const {mesh:reference,ratio}=spiralMesh({arms,layers,turn,shift:0,align:false,subdivide:false},Number);
  const seen=new Set<number>();
  const match=vertices.map(([x,y],i)=>{
    const r=radii[i]/radius;
    const j=Math.round(Math.log(r)/Math.log(ratio));
    const angle=Math.atan2(y-cy,x-cx)-phase;
    const arm=Math.round((j-angle/half)/2);
    const index=j*arms+(arm%arms+arms)%arms;
    const expected=reference.vertices[index];
    if(!expected||seen.has(index)||Math.hypot(r*Math.cos(angle)-expected[0],r*Math.sin(angle)-expected[1])>eps*r)
      throw Error(`母点 ${i+1} 不满足等比递推，请检查重合点、圈距和 ${turn}° 步进角。`);
    seen.add(index);
    return index;
  });
  const cells=reference.faces.slice(0,layers*arms);
  const open=ringEdges(cells);
  const withCap=segments.size>open.size;
  const expected=withCap?ringEdges(reference.faces):open;
  for(const key of segments){
    const [a,b]=key.split('/').map(Number);
    if(!expected.delete(edge(match[a],match[b])))
      throw Error(`母边 ${a+1}–${b+1} 不属于规则风筝网，请检查斜线或跨圈连接。`);
  }
  if(expected.size)throw Error('母网缺边，请补齐每臂风筝。补心边须全部保留或全部省去。');
  if(faces.length){
    const rings=new Set((withCap?reference.faces:cells).map(cycle));
    for(const [i,f] of faces.entries()){
      if(!rings.delete(cycle(f.map(v=>match[v]))))
        throw Error(`母面 ${i+1} 的轮廓不符，请检查细分、重叠和补心。`);
    }
    if(rings.size)throw Error('母网缺面，请补齐风筝面或完整补心。');
  }
  return {arms,layers,turn,withCap};
}

