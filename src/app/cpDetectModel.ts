import {appAsset} from './webRuntime';

const modelRoot = appAsset('models/cp-detector/workbench-synthetic-v1/');
// 用户自己选择的原版像素模型。应用不下载、不保存该文件。
const original = {
  size_bytes: 1_553_712,
  sha256: '32f491d512975819e401ecd7b9f86c12296c2576fd23f7e95fee70d24173cc8b',
};

async function localAsset(file: 'manifest.json' | 'model.onnx') {
  const response = await fetch(modelRoot + file, {mode: 'same-origin', redirect: 'error'});
  if (!response.ok) throw new Error(`无法加载本地识别模型 ${file}（${response.status}）。`);
  return response;
}

/** 只从固定同源目录读取，不把清单内容作为网络地址。模型在进入 ORT 前须核对长度和指纹。 */
export async function readPixelModel(file: File | undefined, progress: (loaded: number, total: number) => void) {
  let expected = original;
  let threshold = 0.35;
  if (file) {
    if (file.size !== expected.size_bytes) throw new Error('所选文件大小与原版 pixel-vertex-synthetic-20260916 模型不符。');
  } else {
    const manifest = await (await localAsset('manifest.json')).json();
    if (manifest?.schema !== 'oristudio/cp-detect-model-manifest/v1' || manifest.id !== 'workbench-synthetic-v1' ||
        manifest.model?.url !== 'model.onnx' || manifest.model.format !== 'onnx' ||
        manifest.inference?.preprocessing !== 'rgb_chw_float32_0_1_pixel_v1' ||
        !/^[a-f0-9]{64}$/.test(manifest.model.sha256) ||
        !Number.isSafeInteger(manifest.model.size_bytes) || manifest.model.size_bytes <= 0 ||
        manifest.inference.image_size !== 1024 || manifest.outputs?.pixel_evidence !== 'vertices' ||
        !Number.isFinite(manifest.inference.threshold) || !(manifest.inference.threshold > 0 && manifest.inference.threshold < 1)) {
      throw new Error('本地识别模型清单无效或与像素检测器不兼容。');
    }
    expected = manifest.model;
    threshold = manifest.inference.threshold;
  }
  const total = expected.size_bytes;
  progress(0, total);
  const stream = file ? file.stream() : (await localAsset('model.onnx')).body;
  if (!stream) throw new Error('本地识别模型没有可读取的数据。');
  const reader = stream.getReader();
  const bytes = new Uint8Array(total);
  let loaded = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (loaded + value.length > total) throw new Error('识别模型大于清单记录的长度。');
      bytes.set(value, loaded);
      loaded += value.length;
      progress(loaded, total);
    }
  } finally { reader.releaseLock(); }
  if (loaded !== total) throw new Error('识别模型不完整，请检查本地文件。');
  if (!globalThis.crypto?.subtle) throw new Error('当前环境无法校验识别模型，请使用 HTTPS、本机地址或桌面版。');
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  if (Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('') !== expected.sha256) {
    throw new Error(file
      ? '所选文件 SHA-256 校验失败，请选择 pixel-vertex-synthetic-20260916 的原始 model.onnx。'
      : '本地识别模型 SHA-256 校验失败，请核对文件版本和完整性。');
  }
  return {bytes, threshold};
}
