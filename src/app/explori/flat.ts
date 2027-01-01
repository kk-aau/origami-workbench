import {solveConvexLayerCandidate} from '../../core/convexLayerCandidate';
import {convexLayerGeometry} from '../../core/convexLayerGeometry';
import {reportExactTopologyProgress,reportLayerRegionProgress} from '../../core/flatComputationProgress';
import {flatExactProof} from '../../core/flatExactProof';
import {computeVerifiedFirst} from '../../core/flatFold';
import {buildFold,cross,distance,epsilonFor,polygonArea,sub} from '../../core/geometry';
import {buildExactModelTopology,walkExactCoverage} from '../../core/modelExactTopology';
import {defaultAngle,type Doc,type FlatFoldResult,type FoldGraph} from '../../core/types';
import {creaseDoc22} from './creaseDoc';
import {completeExactSurface} from '../completeExactSurface';
import {flatPresentation} from '../flatPresentation';
import {modelExactSurfacePath} from '../modelExactSurface';
import type {FlatRequest22} from './material';
import type {Candidate22,Material22,Point22} from './protocol';

type Direction = 'M'|'V';
const pair = (a:number,b:number)=>a<b ? `${a},${b}` : `${b},${a}`;
const topology = (g:FoldGraph)=>JSON.stringify([g.edges_vertices,g.faces_vertices,g.faces_edges,g.edges_faces,g.faces_holes]);

function samePlacement(a:FlatFoldResult,b:FlatFoldResult,eps:number) {
  if (b.geometry.status!=='ready' || topology(a.geometry.graph!)!==topology(b.geometry.graph!)) return false;
  // Same starting face and same hinges. A sign change cannot move paper.
  return a.geometry.vertices.length===b.geometry.vertices.length &&
    a.geometry.vertices.every((v,i)=>distance(v,b.geometry.vertices[i])<=20*eps);
}

function convex(points:Point22[],eps:number) {
  const sign = Math.sign(polygonArea(points));
  return points.every((a,i)=>{
    const b = points[(i+1)%points.length];
    return points.every(p=>sign*cross(sub(b,a),sub(p,a)) >= -eps*distance(a,b));
  });
}

/** FOLD signs use the SECOND face normal. Across a reflected, two-sided
 * crease the normals are opposite. A mountain places the upright face
 * above the reversed face, i.e. sign -1 for either order of the pair. */
function directions(graph:FoldGraph,orders:readonly [number,number,number][],nonContact?:Uint32Array) {
  const signs = new Map<string,number>(),excluded = new Set(nonContact);
  orders.forEach(([a,b,sign],i)=>{if (!excluded.has(i)) signs.set(pair(a,b),sign);});
  const normals = graph.faces_vertices!.map(face=>Math.sign(polygonArea(face.map(v=>graph.vertices_coords[v]))));
  return graph.edges_assignment.map((kind,e):Direction|undefined=>{
    if (kind==='B' || kind==='F') return;
    const owners = graph.edges_faces?.[e];
    if (owners?.length!==2 || normals[owners[0]]*normals[owners[1]]!==-1)
      throw Error('折口两侧缺少法向相反的相邻纸面。');
    const sign = signs.get(pair(owners[0],owners[1]));
    if (sign!==1 && sign!==-1) throw Error('折口两侧缺少实际重叠区的层序关系。');
    const direction = sign===-1 ? 'M' : 'V';
    if (kind!=='U' && direction!==kind) throw Error('层序与指定的山谷方向冲突。');
    return direction;
  });
}

function certified(base:Material22,result:FlatFoldResult):Material22 {
  const proof = flatExactProof(result);
  if (result.layers.status!=='solved' || !proof || !result.layers.faceOrders)
    throw Error('未取得完整的静态层序与分区证书。');
  directions(result.geometry.graph!,result.layers.faceOrders,proof.nonContactRows);
  const {certificate,topology} = proof;
  let maxDepth = 0,cells = 0,area = 0;
  certificate.depth.forEach((depth,i)=>{
    if (!depth) return;
    cells++;
    maxDepth = Math.max(maxDepth,depth);
    area += topology.cellArea[i]*depth;
  });
  const width = base.doc.paper.width;
  if (!cells || certificate.verifiedCells!==topology.cellCount ||
      !Number.isFinite(area) || Math.abs(area-width*width)>width*epsilonFor(base.doc)*20)
    throw Error('分区覆盖未能核对整张方纸的材料面积。');
  const surface=completeExactSurface(result,proof,{bothSides:true,shadows:false});
  if(!surface.opposite||surface.exactAnalysis.maxDepth!==maxDepth)throw Error('两面覆盖或层数尚未确认。');
  const paths=(side:'front'|'back')=>{
    const exact=side==='front'?surface.exact:surface.opposite!.exact;
    const presentation=flatPresentation(result,side);
    return Array.from(exact.faceIds,(face,i)=>({
      face,front:presentation.frontMaterial[face],d:modelExactSurfacePath(exact,i,p=>p),
    }));
  };
  return {...base,layers:'solved',maxDepth,cells,visible:{front:paths('front'),back:paths('back')},
    message:'已核验整纸静态层序，可在「折后」查看两面。'};
}

function propose(doc:Doc,fold:FlatFoldResult,release:boolean) {
  const eps = epsilonFor(doc),graph = fold.geometry.graph!;
  if (graph.faces_holes?.some(rings=>rings.length) ||
      fold.geometry.faces.some(face=>!convex(face.map(v=>fold.geometry.vertices[v]),eps)))
    throw Error('含凹面或孔洞，当前无法确认未定折线的山谷方向。');
  const projection = convexLayerGeometry(graph,eps);
  // Keep all hinges folded. Releasing an M/V only removes its required
  // adjacency direction, never its geometry or contact constraints.
  if (release) projection.graph.edges_assignment = graph.edges_assignment.map(a=>a==='M'||a==='V' ? 'U' : a);
  const partition = buildExactModelTopology(fold,reportExactTopologyProgress);
  const answer = solveConvexLayerCandidate(projection.graph,projection.epsilon,{
    coverage:{faceCount:partition.faceCount,cellCount:partition.cellCount,walk:v=>walkExactCoverage(partition,v)},
    onProgress:reportLayerRegionProgress,
  });
  if (!answer) return null;
  if (answer.coverageCertificate?.verifiedCells!==partition.cellCount) throw Error('候选层序缺少完整分区证书。');
  const kinds = directions(projection.graph,answer.orders,answer.nonContactRows);
  const source = buildFold(doc);
  if (topology(source.graph)!==topology(graph)) throw Error('原纸与投影的拓扑不一致。');
  const assigned = new Map<string,Direction>();
  kinds.forEach((kind,e)=>{
    if (!kind) return;
    for (const id of source.edgeSourceIds[e]) {
      if (assigned.has(id) && assigned.get(id)!==kind) throw Error('同一原始折线被分成方向不同的折痕，无法保留原线序。');
      assigned.set(id,kind);
    }
  });
  const changed:number[] = [];
  const segments = doc.segments.map((s,i)=>{
    const assignment = assigned.get(s.id);
    if (s.assignment==='U' && !assignment) throw Error('存在未参与纸面分隔的未定线。');
    if (!assignment || assignment===s.assignment) return s;
    if (s.assignment!=='U' && !(release && (s.assignment==='M'||s.assignment==='V')))
      throw Error('试配将改变受保护的原始线型。');
    changed.push(i);
    return {...s,assignment,angle:defaultAngle(assignment)};
  });
  return {doc:{...doc,segments},changed};
}

/** Projected material face rings in millimetres, X right and Y down.
 * These show the footprint and retain hidden faces even before ordering. */
function projection(result:FlatFoldResult) {
  const {faces,vertices} = result.geometry;
  return faces.map(face=>face.map(v=>vertices[v]));
}

export function inspect22(candidate:Candidate22,paperWidth:number,mode:FlatRequest22['mode'],
  progress?:(text:string)=>void):Material22 {
  const doc = creaseDoc22(candidate,paperWidth);
  const original = computeVerifiedFirst(doc);
  const ready = original.geometry.status==='ready';
  const base:Material22 = {doc,changed:[],source:'original',geometry:ready?'ready':'invalid',
    layers:'unknown',message:original.geometry.message};
  if (!ready) return base;
  base.polygons = projection(original);
  const pending = doc.segments.some(s=>s.assignment==='U');
  try {
    if (!pending && original.layers.status==='solved') return certified(base,original);
    if (mode==='original' || (!pending && mode==='assign')) {
      if (pending) return {...base,message:'含未定山谷，当前仅显示全折几何投影。'};
      return {...base,layers:original.layers.status==='no-solution'?'no-solution':'unknown',message:original.layers.message};
    }
    if (pending) progress?.('保留已有山谷，搜索未定折口的层序');
    let choice = pending ? propose(doc,original,false) : null;
    if (!choice && mode==='repair' && doc.segments.some(s=>s.assignment==='M'||s.assignment==='V')) {
      progress?.('在独立副本中重新分配山谷');
      choice = propose(doc,original,true);
    }
    if (!choice) return {...base,layers:'no-solution',message:mode==='assign'
      ? '保留已有山谷时，未定折痕没有满足接触和层序约束的分配。'
      : '重新分配山谷后仍未找到符合整纸约束的层序。'};
    progress?.('从新副本重建纸面，复核全部山谷和分区');
    const verified = computeVerifiedFirst(choice.doc);
    if (!samePlacement(original,verified,epsilonFor(doc)))
      throw Error('试配副本未保持原纸拓扑或折后位置。');
    const source = choice.changed.some(i=>doc.segments[i].assignment!=='U') ? 'reassigned' : 'assigned';
    return certified({...base,...choice,source,polygons:projection(verified)},verified);
  } catch (error) {
    return {...base,message:error instanceof Error ? error.message : String(error)};
  }
}
