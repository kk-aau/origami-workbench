import {importDocument} from '../core/formats';
import {MAX_BACKGROUND_DATA_LENGTH, validateBackground} from '../core/backgroundData.mjs';
import {serializeProject} from '../core/projectData.mjs';
import {
  cp_detect_auto_rectify_rgba, cp_detect_manual_rectify_pixel_rgba,
  cp_detect_decode_pixel_evidence, cp_detect_measure_source_image,
} from '../wasm/cpdetect/oristudio_cp_detect_wasm.js';
import type {CpDetectQuad, CpDetectResult} from './cpDetectClient';
export {solveCandidate} from './cpDetectSolve';
import type {PixelEvidence} from './cpDetectPixelInference';

const size = 1024;
const inset = 32; // 同 pixelVertices 和 oristudio_cp_detect::rectify 的单位纸张坐标约定。
function canvas2D(width: number, height: number) {
  const context = new OffscreenCanvas(width, height).getContext('2d', {willReadFrequently: true});
  if (!context) throw new Error('无法创建离屏图像画布。');
  return context;
}

export async function decodeImage(file: File) {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    throw new Error('当前环境不支持后台图像处理，请更新浏览器或 WebView2。');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas2D(width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  } finally { bitmap.close(); }
}

const rgba = ({data}: ImageData) => new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
const warnings: Record<string, string> = {
  cp_panel_not_detected: '未定位到可靠的纸边，已按整图预览，请手动核对四角。',
  low_confidence_crop: '纸边定位的置信度较低，请核对四角。',
  rectified_input_not_square: '原图非正方形，预览已补边。',
  dense_input_evidence: '图中线条密集，细节可能遗漏。',
};

export function rectifyImage(source: ImageData, quad?: CpDetectQuad) {
  const {width, height} = source;
  const out = quad
    ? cp_detect_manual_rectify_pixel_rgba(rgba(source), width, height, size, JSON.stringify(quad))
    : cp_detect_auto_rectify_rgba(rgba(source), width, height, size);
  try {
    const report: {source_quad: CpDetectQuad; warnings: {code: string}[]} = JSON.parse(out.reportJson());
    const warning = report.warnings.map(w => warnings[w.code]).filter(Boolean).join('');
    const rectified = new ImageData(new Uint8ClampedArray(out.rgba()), out.width, out.height);
    return {rectified, quad: report.source_quad, warning};
  } finally { out.free(); }
}

type Diagnostics = {
  blockers: string[];
  combinatorial: {
    odd_degree_vertices: number[];
    maekawa_failures: number[];
    boundary_failures: number[];
    degenerate_edges: number[][];
    unmodeled_crossings: number[][];
  };
};
export function candidateTopology(d?: Diagnostics) {
  if (!d || d.blockers.length) return {blocked: true, repairSites: 0};
  const c = d.combinatorial;
  const flagged = new Set([...c.odd_degree_vertices, ...c.maekawa_failures, ...c.boundary_failures]);
  return {blocked: false, repairSites: flagged.size + c.degenerate_edges.length + c.unmodeled_crossings.length};
}

// The detector writes its non-physical guides as F. The general FOLD importer
// retains those marks, but a solved paper border cannot certify a guide.
export function detectorContent(assignments: readonly {assignment:string}[]) {
  const paperOnly=assignments.every(s=>s.assignment==='B');
  const auxiliaryOnly=!paperOnly&&assignments.every(s=>s.assignment==='B'||s.assignment==='A'||s.assignment==='F');
  return {paperOnly,auxiliaryOnly};
}

/** 预览和修复均使用工作台的 FOLD 解析和校验，界面无需再遍历模型。 */
export function foldPreview(foldJson: string, additions: readonly number[] = []) {
  const {doc} = importDocument(foldJson, 'fold');
  if (!doc.segments.length) throw new Error('识别结果没有线段，请重新检查裁剪区域。');
  // Match the rectified image's paper border in the side-by-side preview.
  const side = 512, pad = side * inset / size, span = side - 2 * pad;
  const ctx = canvas2D(side, side);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, side, side);
  ctx.lineCap = 'round';
  // Highlight only in the preview. The exported FOLD and the imported
  // drawing keep their original assignments, colors and exact coordinates.
  for (const index of additions) {
    const {a,b}=doc.segments[index];
    ctx.beginPath();
    ctx.moveTo(pad+a[0]*span,pad+a[1]*span);
    ctx.lineTo(pad+b[0]*span,pad+b[1]*span);
    ctx.lineWidth=12;
    ctx.strokeStyle='rgba(242, 146, 16, .42)';
    ctx.stroke();
  }
  const colors = {M: '#c0392b', V: '#2d6cdf', B: '#444', U: '#888', F: '#459bac', A: '#9aa0a6'};
  for (const {a, b, assignment} of doc.segments) {
    ctx.strokeStyle = colors[assignment];
    ctx.lineWidth = assignment === 'B' ? 2.3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(pad + a[0] * span, pad + a[1] * span);
    ctx.lineTo(pad + b[0] * span, pad + b[1] * span);
    ctx.stroke();
  }
  return {
    preview: ctx.getImageData(0, 0, side, side), edges: doc.segments.length,
    ...detectorContent(doc.segments),
  };
}

// Match the rectified image, not the crop coordinates in the original photograph.
// The Rust bridge preserves the compiler input and adds observed line evidence.
export function measureSolveInput(input: unknown, image: ImageData, measure = cp_detect_measure_source_image) {
  if (input == null) return {solveInput: null};
  const raw = typeof input === 'string' ? input : JSON.stringify(input);
  const {width, height} = image;
  try {
    if (width !== size || height !== size || image.data.length !== size * size * 4)
      throw Error('矫正图与检测坐标系不匹配');
    const quad = [[inset,inset], [width-inset,inset], [width-inset,height-inset], [inset,height-inset]];
    const measured = measure(raw, rgba(image), width, height, JSON.stringify(quad), null, null);
    const parsed = JSON.parse(measured);
    const evidence = parsed?.image_evidence;
    if (!Array.isArray(evidence?.lines) || !Array.isArray(parsed?.vertices) ||
        evidence.observed_vertices?.length !== parsed.vertices.length ||
        evidence.fitted_vertices?.length !== parsed.vertices.length ||
        !(Number.isFinite(evidence.pixels_per_unit) && evidence.pixels_per_unit > 0)) {
      throw Error('图像测量结果不完整');
    }
    return {solveInput: measured, measuredLines: evidence.lines.length};
  } catch (cause) {
    const reason = (cause as {message?: string} | null)?.message;
    const what = typeof reason === 'string' && reason ? '（' + reason.slice(0,140) + '）' : '';
    return {solveInput: raw, measurementWarning: '图像测量未完成' + what + '。已保留原识别结果，可手动求解或检查底图。'};
  }
}

export function compileCandidate(image: ImageData, evidence: PixelEvidence, onMeasure?: () => void): CpDetectResult {
  const decoded = cp_detect_decode_pixel_evidence(
    rgba(image), evidence.crease, evidence.auxiliary, image.width, JSON.stringify(evidence.vertices), true, null,
  ) as {
    fold_json: string;
    report: {quality_report: {compiler_report?: {exact_solve_input?: unknown; topology_diagnostics?: Diagnostics}}};
  };
  const compiler = decoded.report.quality_report.compiler_report;
  const preview = foldPreview(decoded.fold_json);
  // 空白图也可能产生可解的单位纸框。保留供手动修复，避免把纸框求解误报为识别成功。
  const input = preview.paperOnly||preview.auxiliaryOnly ? null : compiler?.exact_solve_input;
  if(input!=null)onMeasure?.();
  return {
    foldJson: decoded.fold_json,
    ...preview,
    topology: candidateTopology(compiler?.topology_diagnostics),
    ...measureSolveInput(input, image),
    oddVertices: compiler?.topology_diagnostics?.combinatorial?.odd_degree_vertices?.length ?? 0,
  };
}

// The detector uses a unit square. Only the editable copy is expressed in mm.
// Reuse its exact same scale for the 960 pixel sheet and the 32 pixel margin.
export function reviewProject(foldJson: string, name: string, dataUrl?: string, side = 300) {
  if (!Number.isFinite(side) || side <= 0) throw new Error('请输入大于 0 的纸张边长。');
  const {doc} = importDocument(foldJson, 'fold');
  doc.name = name.trim() || '图像检测 CP';
  doc.paper = {width: side, height: side};
  for (const segment of doc.segments) {
    segment.a = [segment.a[0] * side, segment.a[1] * side];
    segment.b = [segment.b[0] * side, segment.b[1] * side];
  }
  if (!dataUrl) return serializeProject(doc);
  const unit = side / (size - 2 * inset);
  doc.background = {
    name: '检测底图', dataUrl, width: size, height: size, opacity: 0.5, visible: true,
    placement: {origin: [-inset * unit, -inset * unit], axis: [unit, 0]},
  };
  validateBackground(doc.background);
  return serializeProject(doc);
}

export async function reviewImage(foldJson: string, name: string, image: ImageData | undefined, side: number) {
  if (!image) return reviewProject(foldJson, name, undefined, side);
  if (image.width !== size || image.height !== size) throw new Error('矫正图尺寸与候选纸张不匹配。');
  const ctx = canvas2D(size, size);
  ctx.putImageData(image, 0, 0);
  let blob = await ctx.canvas.convertToBlob({type: 'image/png'});
  if (4 * Math.ceil(blob.size / 3) + 22 > MAX_BACKGROUND_DATA_LENGTH) {
    blob = await ctx.canvas.convertToBlob({type: 'image/jpeg', quality: 0.95});
  }
  return reviewProject(foldJson, name, new FileReaderSync().readAsDataURL(blob), side);
}
