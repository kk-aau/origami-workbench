import init, {compute_json} from '../wasm/precrease/zhezhi_precrease_wasm.js';
import {createOriKernel} from './oriKernelProtocol';

// Load ReferenceFinder as its own Emscripten module with independent memory.
// Rust exchanges only numerical query parameters and a JSON response with it.
const rfModuleUrl = new URL('../wasm/rf/rf.js', import.meta.url).href;
const rfWasmUrl = new URL('../wasm/rf/rf.wasm', import.meta.url).href;
const queryTypes = Array<string>(8).fill('number');
type Query = (...args: number[]) => string;

export const computePrecreaseWasm = createOriKernel('precrease', async () => {
  await init();
  const {default: createRfModule}: typeof import('../wasm/rf/rf.js') = await import(/* @vite-ignore */ rfModuleUrl);
  const rf = await createRfModule({locateFile: (path: string) => path === 'rf.wasm' ? rfWasmUrl : path});
  const query: Query = (...args) => rf.ccall('zhezhi_rf_query', 'string', queryTypes, args);
  const scope = globalThis as typeof globalThis & {__zhezhiRfQuery?: Query};
  return request => {
    // The wasm-bindgen import resolves this name during the synchronous call.
    scope.__zhezhiRfQuery = query;
    try {
      return compute_json(request);
    } finally {
      delete scope.__zhezhiRfQuery;
    }
  };
});
