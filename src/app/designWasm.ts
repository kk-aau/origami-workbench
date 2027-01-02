import init, {compute_json} from '../wasm/design/zhezhi_design_wasm.js';
import {createOriKernel} from './oriKernelProtocol';

export const computeDesignWasm = createOriKernel('design', async () => {
  await init();
  return compute_json;
});
