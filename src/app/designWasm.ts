// 基础形设计的浏览器端内核：把 src-tauri/src/backend/design.rs 的 compute 编译成 wasm。
// 静态网页版 (GitHub Pages) 用它代替 /api/design/compute 的本机 Rust 服务。
import init, {compute_json} from '../wasm/design/zhezhi_design_wasm.js';

let ready: Promise<unknown> | null = null;

export async function computeDesignWasm(input: unknown): Promise<unknown> {
  if (!ready) ready = init();
  await ready;
  let out: any;
  try {
    out = JSON.parse(compute_json(JSON.stringify(input)));
  } catch (cause) {
    throw new Error('设计计算 wasm 失败：' + (cause as Error).message);
  }
  if (out && typeof out === 'object' && typeof out.error === 'string') {
    throw Object.assign(new Error(out.error), {status: 400});
  }
  return out.result;
}
