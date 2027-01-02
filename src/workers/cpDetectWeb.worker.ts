/// <reference lib="webworker" />
// 网页版「从图像检测 CP」的推理 worker（来自 ori-studio 的 pixel-vertex 检测管线）：
//   onnxruntime-web (1.26, wasm EP) 跑 cp-detector 像素模型 → runPixelInference 得到证据 →
//   oristudio-cp-detect-wasm 的 cp_detect_decode_pixel_evidence 解码成 FOLD 折痕图。
import * as ort from 'onnxruntime-web/webgpu';
import init, {cp_detect_decode_pixel_evidence, cp_detect_solve_exact_to_fold, cp_detect_measure_source_image} from '../wasm/cpdetect/oristudio_cp_detect_wasm.js';
import {runPixelInference, type PixelSession, type PixelTensor} from '../app/cpDetectPixelInference';
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';

type DetectRequest = {
  type: 'detect' | 'solve';
  modelUrl: string;
  width: number;
  height: number;
  rgba: ArrayBuffer;
  threshold?: number;
  inputJson?: string;
  timeoutSeconds?: number;
};

let cachedModelUrl = '';
let session: ort.InferenceSession | null = null;
let lastSolveInput: string | null = null;

async function ensureSession(modelUrl: string): Promise<ort.InferenceSession> {
  if (session && cachedModelUrl === modelUrl) return session;
  const response = await fetch(modelUrl);
  if (!response.ok) throw new Error('检测模型加载失败（' + response.status + '）。');
  const total = Number(response.headers.get('content-length') ?? 0);
  let bytes: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      self.postMessage({type: 'model-progress', loaded, total});
    }
    bytes = new Uint8Array(loaded);
    let at = 0;
    for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  } else bytes = new Uint8Array(await response.arrayBuffer());

  // GitHub Pages 没有 COOP/COEP，线程共享内存不可用 → 单线程 wasm。
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = {mjs: ortMjsUrl, wasm: ortWasmUrl};
  session = await ort.InferenceSession.create(bytes, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });
  cachedModelUrl = modelUrl;
  return session;
}

self.onmessage = async (event: MessageEvent<DetectRequest>) => {
  const req = event.data;
  if (!req || (req.type !== 'detect' && req.type !== 'solve')) return;
  if (req.type === 'solve') {
    try {
      await init();
      const options = JSON.stringify({
        polish: true,
        recognition_fallback: true,
        construction_recovery: 'constructions',
        timeout_seconds: req.timeoutSeconds ?? 25,
      });
      const result = cp_detect_solve_exact_to_fold(req.inputJson ?? lastSolveInput ?? '', options) as {
        solved?: {status?: string; movement_report?: {accepted?: boolean; timed_out?: boolean; rejection_reasons?: string[]; elapsed_seconds?: number}};
        fold?: unknown;
        partial_fold?: unknown;
      };
      self.postMessage({type: 'solved', result});
    } catch (e) {
      self.postMessage({type: 'solve-error', message: e instanceof Error ? e.message : String(e)});
    }
    return;
  }
  try {
    await init();
    const s = await ensureSession(req.modelUrl);
    const image = new ImageData(new Uint8ClampedArray(req.rgba), req.width, req.height);
    const evidence = await runPixelInference(
      s as unknown as PixelSession,
      (data: Float32Array, dims: readonly number[]) => new ort.Tensor('float32', data, [...dims]) as unknown as PixelTensor,
      image,
      req.threshold ?? 0.35,
      'vertices',
    );
    const bytes = new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength);
    const decoded = cp_detect_decode_pixel_evidence(
      bytes,
      evidence.crease,
      evidence.auxiliary,
      image.width,
      JSON.stringify(evidence.vertices),
      true,
      null,
    ) as {fold_json: string; report: unknown};
    const anyReport = decoded.report as any;
    const compiler = anyReport?.quality_report?.compiler_report;
    let solveInput = compiler?.exact_solve_input ?? null;
    // ori-studio: recognise-only 之后用源图像把 exact_solve_input 做一次 measureSourceImage 丰富化。
    if (solveInput && compiler) {
      try {
        const pad = 32;
        const quad = [[pad, pad], [image.width - pad, pad], [image.width - pad, image.height - pad], [pad, image.height - pad]];
        const enriched = cp_detect_measure_source_image(
          JSON.stringify(solveInput), bytes, image.width, image.height, JSON.stringify(quad), null, null,
        );
        solveInput = JSON.parse(enriched);
        compiler.exact_solve_input = solveInput;
      } catch (measureError) {
        // 保留未 enriched 的 input 仍可尝试
      }
    }
    lastSolveInput = typeof solveInput === 'string' ? solveInput : solveInput ? JSON.stringify(solveInput) : null;
    self.postMessage({type: 'result', foldJson: decoded.fold_json, report: decoded.report, hasSolveInput: !!lastSolveInput});
  } catch (e) {
    self.postMessage({type: 'error', message: e instanceof Error ? e.message : String(e)});
  }
};
