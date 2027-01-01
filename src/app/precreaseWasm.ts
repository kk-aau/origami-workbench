// 自动预折的浏览器端内核：precrease 的 Rust compute 编成 wasm；ReferenceFinder 查询
// 通过 globalThis.__zhezhiRfQuery → 静态 ReferenceFinder wasm (Emscripten, C++ core)。
import init, {compute_json} from '../wasm/precrease/zhezhi_precrease_wasm.js';
import createRfModule from '../wasm/rf/rf.js';

const rfWasmUrl = new URL('../wasm/rf/rf.wasm', import.meta.url).href;

let ready: Promise<unknown> | null = null;

export async function computePrecreaseWasm(input: unknown): Promise<unknown> {
  if (!ready) {
    ready = (async () => {
      const rf: any = await createRfModule({
        locateFile: (p: string) => (p.endsWith('.wasm') ? rfWasmUrl : p),
      });
      (globalThis as any).__zhezhiRfQuery = (
        w: number, h: number, rank: number, nx: number, ny: number, d: number, count: number, error: number,
      ) => rf.ccall('zhezhi_rf_query', 'string',
        ['number', 'number', 'number', 'number', 'number', 'number', 'number', 'number'],
        [w, h, rank, nx, ny, d, count, error]);
      await init();
    })();
  }
  await ready;
  let out: any;
  try {
    out = JSON.parse(compute_json(JSON.stringify(input)));
  } catch (cause) {
    throw new Error('自动预折 wasm 失败：' + (cause as Error).message);
  }
  if (out && typeof out === 'object' && typeof out.error === 'string') {
    throw Object.assign(new Error(out.error), {status: 400});
  }
  return out.result;
}
