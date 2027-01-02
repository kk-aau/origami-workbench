/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/wasm';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import init from '../wasm/cpdetect/oristudio_cp_detect_wasm.js';
import cpWasmUrl from '../wasm/cpdetect/oristudio_cp_detect_wasm_bg.wasm?url';
import type {CpDetectProgress, CpDetectReply, CpDetectRequest, CpDetectResult} from '../app/cpDetectClient';
import {readPixelModel} from '../app/cpDetectModel';
import {runPixelInference, type PixelSession} from '../app/cpDetectPixelInference';
import {compileCandidate, decodeImage, foldPreview, rectifyImage, reviewImage, solveCandidate} from '../app/cpDetectPipeline';
import {preservesGraph} from '../app/cpDetectSolve';
import {supplementEvidence,validateSupplement} from '../app/cpDetectSupplement';

// onnxruntime-web/wasm 的 ESM 已内嵌加载器。单线程无需共享内存或站点 COOP/COEP。
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = {wasm: ortWasmUrl};

const scope = self as unknown as DedicatedWorkerGlobalScope;
function send(reply: CpDetectReply, image?: ImageData) {
  scope.postMessage(reply, image ? [image.data.buffer] : []);
}

async function processRequest(req: CpDetectRequest) {
  const {id, op} = req;
  const progress = (stage: CpDetectProgress['stage'], loaded = 0, total = 0) =>
    send({id, type: 'progress', progress: {stage, loaded, total}});
  if (op === 'decode') {
    progress('decode');
    const value = await decodeImage(req.file);
    return send({id, op, type: 'result', value}, value);
  }
  if (op === 'review') {
    progress('review');
    const value = await reviewImage(req.foldJson, req.name, req.rectified, req.side);
    return send({id, op, type: 'result', value});
  }
  progress(op === 'detect' ? 'model' : op);
  await init({module_or_path: cpWasmUrl});
  if (op === 'rectify') {
    const value = rectifyImage(req.source, req.quad);
    return send({id, op, type: 'result', value}, value.rectified);
  }
  if (op === 'solve') {
    const value = solveCandidate(req.solveInput, req.mode, undefined, () => progress('refit'), req.preserveGraph??req.sourceFold);
    if (req.preserveGraph && (!value.ok || !value.foldJson || !value.movementLimit || !req.sourceFold ||
        !preservesGraph(JSON.parse(req.preserveGraph),JSON.parse(value.foldJson),value.movementLimit,JSON.parse(req.sourceFold)))) {
      return send({id, op, type: 'result', value:{
        ok:false, text:'补线候选未通过求解或原线保留检查。当前版本未改变。',
      }});
    }
    const fold = value.foldJson ?? value.partialFoldJson;
    if (fold) Object.assign(value, foldPreview(fold, req.additions));
    return send({id, op, type: 'result', value}, value.preview);
  }
  const {bytes, threshold} = await readPixelModel(req.model, (done, total) => progress('model', done, total));
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ['wasm'], graphOptimizationLevel: 'all',
  });
  const pixelSession = session as unknown as PixelSession;
  const tensor = (data:Float32Array,dims:number[]) => new ort.Tensor('float32',data,dims);
  let value: CpDetectResult;
  try {
    const evidence = await runPixelInference(
      pixelSession, tensor, req.rectified, threshold, 'vertices', (done, total) => progress('inference', done, total),
      req.model ? undefined : (done, total) => progress('boundary', done, total),
    );
    progress('compile');
    value = compileCandidate(req.rectified,evidence,()=>progress('measure'));
    // Only propose new edges for an unresolved junction pair. Never replace
    // the detector's source, auto-solve this graph or merge it without consent.
    if (!req.model && !value.topology.blocked && value.solveInput && (value.oddVertices??0)>=2) {
      try {
        const review = await supplementEvidence(pixelSession,tensor,req.rectified,evidence,
          (done,total)=>progress('supplement',done,total));
        const candidate = compileCandidate(req.rectified,review);
        if (candidate.solveInput && candidate.measuredLines && !candidate.topology.blocked &&
            candidate.topology.repairSites < value.topology.repairSites &&
            (candidate.oddVertices??Infinity)<=(value.oddVertices??0)) {
          const additions:number[]=[];
          const added = validateSupplement(req.rectified,value.foldJson,candidate.foldJson,additions);
          if (added) value.supplement={added,additions,foldJson:candidate.foldJson,solveInput:candidate.solveInput,
            measuredLines:candidate.measuredLines,repairSites:candidate.topology.repairSites};
        }
      } catch {
        value.supplementWarning='补线复核未完成，已保留原始识别。';
      }
    }
  } finally {
    await session.release();
  }
  // A release failure must not follow a successful reply for the same job.
  send({id, op, type: 'result', value}, value.preview);
}

scope.onmessage = ({data}: MessageEvent<CpDetectRequest>) => {
  processRequest(data).catch(error => {
    // wasm-bindgen 也会抛出 {code, message}，保留定位信息。
    const message = typeof error?.message === 'string' ? error.message : String(error);
    send({id: data.id, type: 'error', message: error?.code ? `${message}（${error.code}）` : message});
  });
};
