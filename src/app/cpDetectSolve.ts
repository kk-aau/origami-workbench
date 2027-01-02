import {cp_detect_solve_exact_to_fold} from '../wasm/cpdetect/oristudio_cp_detect_wasm.js';
import type {CpDetectSolveOutcome} from './cpDetectClient';

interface Analysis {
  max_kawasaki_residual_degrees: number;
  max_carrier_residual: number;
  odd_degree_vertices: number[];
  maekawa_failures: number[];
  boundary_failures: number[];
  degenerate_edges: number[][];
  unmodeled_crossings: number[][];
}
interface SolveResult {
  solved: {
    status: 'solved' | 'ambiguous' | 'failed';
    movement_report: {
      accepted?: boolean; timed_out?: boolean; rejection_reasons?: string[];
      max_vertex_movement_budget?: number; max_vertex_movement?: number;
      image_recovery?: {candidates?: {adopted?: boolean}[]};
    };
    theorem_residual_report?: {accepted: boolean; before: Analysis; after: Analysis};
    merged_vertices?: unknown[];
    vertices_exact?: {x:number; y:number}[];
    edges_exact?: number[][];
  };
  fold?: unknown;
  partial_fold?: unknown;
}

function accepted(r: SolveResult) {
  const {status, movement_report: report} = r.solved;
  return report.accepted === true && !report.timed_out && !report.rejection_reasons?.length &&
    (status === 'solved' || status === 'ambiguous') && !!r.fold;
}
const exact = (r: SolveResult) => accepted(r) && r.solved.status === 'solved';

function movementOnly(r: SolveResult) {
  const m = r.solved.movement_report;
  const reasons = m.rejection_reasons ?? [];
  return !m.timed_out && !m.accepted && reasons.includes('movement_budget_exceeded') &&
    reasons.every(v => v === 'candidate_status_failed' || v === 'movement_budget_exceeded');
}

interface Fold {
  vertices_coords: number[][];
  edges_vertices: number[][];
  edges_assignment: string[];
  edges_foldAngle: (number|null)[];
}

interface RefitSource {
  vertices:{id:number;point:{x:number;y:number}}[];
  selected_spans:{vertices:number[]}[];
}

// The FOLD bridge reattaches guides and splits their crossings after solving.
// Verify the physical graph and the complete editable graph independently.
function preservesPhysical(source:RefitSource, result:SolveResult['solved'], limit:number) {
  const {vertices_exact:points,edges_exact:edges}=result;
  if (!points || !edges || !Array.isArray(source.vertices) || !Array.isArray(source.selected_spans) ||
      source.vertices.length!==points.length || source.selected_spans.length!==edges.length) return false;
  return source.vertices.every(({id,point},i)=>{
    const q=points[i];
    return id===i&&q && Math.hypot(q.x-point.x,q.y-point.y)<=limit;
  }) && source.selected_spans.every(({vertices:[a,b]},i)=>edges[i]?.[0]===a&&edges[i][1]===b);
}

function safeRefit(original: SolveResult, proposal: SolveResult, source: RefitSource, frame:unknown): boolean {
  if (!accepted(proposal) || !original.fold || proposal.solved.merged_vertices?.length) return false;
  const bound = original.solved.movement_report.max_vertex_movement_budget;
  const m = proposal.solved.movement_report;
  if (bound == null || !Number.isFinite(bound) || bound <= 0 || m.max_vertex_movement_budget !== bound ||
      m.max_vertex_movement == null || !Number.isFinite(m.max_vertex_movement) || m.max_vertex_movement > bound) return false;
  const theorem = proposal.solved.theorem_residual_report;
  if (!theorem?.accepted || !theorem.before || !theorem.after) return false;
  const {before, after} = theorem;
  for (const key of ['degenerate_edges','unmodeled_crossings','boundary_failures'] as const) {
    if (after[key]?.length !== 0) return false;
  }
  for (const key of ['odd_degree_vertices','maekawa_failures'] as const) {
    if (!Array.isArray(before[key]) || !Array.isArray(after[key]) || after[key].length > before[key].length) return false;
  }
  const angles = after.max_kawasaki_residual_degrees;
  const lines = after.max_carrier_residual;
  if (![angles, lines, before.max_kawasaki_residual_degrees, before.max_carrier_residual].every(Number.isFinite) ||
      angles > before.max_kawasaki_residual_degrees || lines > before.max_carrier_residual) return false;
  return preservesPhysical(source,proposal.solved,bound)&&preservesGraph(frame,proposal.fold,bound);
}

function withinMovement(points: number[][] | undefined, next: number[][], bound: number) {
  if (!Array.isArray(points) || !points.length || !Array.isArray(next) || next.length !== points.length) return false;
  for (let i=0;i<points.length;i++) {
    const p = points[i], q = next[i];
    if (!p || !q || ![p[0],p[1],q[0],q[1]].every(Number.isFinite) || Math.hypot(q[0]-p[0],q[1]-p[1]) > bound) return false;
  }
  return true;
}

export function preservesGraph(source: unknown, solved: unknown, bound: number, origin:unknown=source): boolean {
  if (!source || !solved || !origin || !Number.isFinite(bound) || bound<=0) return false;
  const first = source as Fold, next = solved as Fold;
  const points = first.vertices_coords;
  if (!withinMovement(points,next.vertices_coords,bound)) return false;
  // Supplement compilation can refine a border contact by a fraction of a
  // pixel. That shift and the subsequent solve must share one movement budget.
  if (origin!==source && !withinMovement((origin as Fold).vertices_coords,next.vertices_coords,bound)) return false;
  const n = first.edges_vertices?.length;
  if (!n || next.edges_vertices?.length !== n || first.edges_assignment?.length !== n || next.edges_assignment?.length !== n) return false;
  for (let i=0;i<n;i++) {
    const a = first.edges_vertices[i], b = next.edges_vertices[i];
    if (!a || !b || a.length!==2 || b.length!==2 || a[0]===a[1] ||
        !a.every(index=>Number.isInteger(index)&&index>=0&&index<points.length) ||
        a[0] !== b[0] || a[1] !== b[1] || first.edges_assignment[i] !== next.edges_assignment[i] ||
        first.edges_foldAngle?.[i] !== next.edges_foldAngle?.[i]) return false;
  }
  return true;
}

function reasonText(reasons: string[]) {
  if (reasons.includes('movement_budget_exceeded')) return '需要移动的交点超出允许范围，请核对短折痕、漏线和靠得很近的交点。';
  if (reasons.includes('degenerate_edges_worsened') || reasons.includes('preflight_degenerate_edges'))
    return '有折痕端点过近或重合，请先修复。';
  if (reasons.includes('unmodeled_crossings_worsened')) return '存在未连接的交叉线，请核对交点。';
  if (reasons.includes('boundary_failures_worsened')) return '纸边连接异常，请核对裁剪与边界。';
  if (reasons.includes('odd_degree_vertices_worsened')) return '有交点连接的折痕数量异常，请核对漏线。';
  return '求解未通过校验，请对照原图检查交点和山谷方向。';
}

export function solveCandidate(
  input: string, mode: 'auto'|'manual', solve = cp_detect_solve_exact_to_fold, onRefit?: () => void, sourceFold?: string,
): CpDetectSolveOutcome {
  // The optional recognition recovery has its own budget. Always give a manual
  // request the full primary solve first and keep the accepted result on failure.
  const run = (fallback: boolean, prior?:{movement_sigma:number;carrier_incidence_sigma?:number}): SolveResult => solve(input,JSON.stringify({
    polish:true, construction_recovery:'constructions', recognition_fallback:fallback,
    timeout_seconds:mode==='auto' ? 25 : -1, work_budget:null,
    ...prior,
  }));
  let result = run(mode==='auto'), refitted = false;
  if (mode==='manual' && !exact(result)) {
    const alternate = run(true);
    if (exact(alternate) || (!accepted(result) && accepted(alternate))) result=alternate;
    else if (!accepted(result)) {
      if (!result.partial_fold && alternate.partial_fold) result={...result,partial_fold:alternate.partial_fold};
      if (movementOnly(result) && movementOnly(alternate) && result.fold) {
        const source:RefitSource=JSON.parse(input);
        const frame=sourceFold?JSON.parse(sourceFold):result.fold;
        onRefit?.();
        // Native sigmas are 0.003 and 0.0008. First penalize displacement
        // alone. If that spoils collinearity, tighten both priors together.
        // Each proposal starts from the original measurements, never from
        // a rejected fit. The movement budget and solver tests stay unchanged.
        for (const prior of [{movement_sigma:0.003/2},
            {movement_sigma:0.003/8,carrier_incidence_sigma:0.0008/8}]) {
          const closer=run(false,prior);
          if (safeRefit(result,closer,source,frame)) {
            result=closer;
            refitted=true;
            break;
          }
          if (!movementOnly(closer) && !accepted(closer)) break;
        }
      }
    }
  }
  const report=result.solved.movement_report;
  if (accepted(result)) {
    const adopted = report.image_recovery?.candidates?.some(c=>c.adopted===true)===true;
    const how = refitted ? '已收紧交点位移约束并保留原有折线。' : adopted ? '已按图像测量结果调整交点。' : '';
    return {
      ok:true, exact:exact(result), refitted, imageRefined:adopted,
      maxMovement:report.max_vertex_movement, movementLimit:report.max_vertex_movement_budget,
      text:how+(exact(result) ? '已对识别出的折痕精确求解。请对照原图检查漏线和山谷方向。' : '已取得近似解，请核对坐标、漏线和山谷方向。'),
      foldJson:JSON.stringify(result.fold),
    };
  }
  const reasons=report.rejection_reasons ?? [];
  const detail=report.timed_out ? '求解时间已用尽。' : reasonText(reasons);
  return {
    ok:false, exact:false, rejected:reasons,
    text:detail+(result.partial_fold?'可检查部分求解结果。':'原始识别结果已保留。'),
    partialFoldJson:result.partial_fold ? JSON.stringify(result.partial_fold) : undefined,
  };
}

