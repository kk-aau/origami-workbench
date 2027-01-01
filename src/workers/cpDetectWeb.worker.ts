/// <reference lib="webworker" />
// 网页版「从图像检测 CP」的推理 worker（来自 ori-studio 的 pixel-vertex 检测管线）：
//   onnxruntime-web (1.26, wasm EP) 跑 cp-detector 像素模型 → runPixelInference 得到证据 →
//   oristudio-cp-detect-wasm 的 cp_detect_decode_pixel_evidence 解码成 FOLD 折痕图。
import * as ort from 'onnxruntime-web/webgpu';
import init, {cp_detect_decode_pixel_evidence} from '../wasm/cpdetect/oristudio_cp_detect_wasm.js';
import {runPixelInference, type PixelSession, type PixelTensor} from '../app/cpDetectPixelInference';
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';

type DetectRequest = {
  type: 'detect';
  modelUrl: string;
  width: number;
  height: number;
  rgba: ArrayBuffer;
  threshold?: number;
};

let cachedModelUrl = '';
let session: ort.InferenceSession | null = null;

async function ensureSession(modelUrl: string): Promise<ort.InferenceSession> {
  if (session && cachedModelUrl === modelUrl) return session;
  const response = await fetch(modelUrl);
  if (!response.ok) throw new Error('检测模型加载失败（' + response.status + '）。');
  const bytes = new Uint8Array(await response.arrayBuffer());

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
  if (!req || req.type !== 'detect') return;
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
    self.postMessage({type: 'result', foldJson: decoded.fold_json, report: decoded.report});
  } catch (e) {
    self.postMessage({type: 'error', message: e instanceof Error ? e.message : String(e)});
  }
};
