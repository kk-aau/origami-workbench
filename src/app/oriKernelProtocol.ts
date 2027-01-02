type ComputeJson = (request: string) => string;

// Match the Rust server's request limit and the native worker's result frame
// (server.rs and tess.rs). This is a transport limit, never a search budget.
const maxBytes = 128 * 1024 * 1024;
function exceedsLimit(text: string, limit: number) {
  return text.length > limit || (text.length * 3 > limit && new Blob([text]).size > limit);
}

function failure(status: number, message: string, cause?: unknown) {
  return Object.assign(new Error(message, {cause}), {status});
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Keep the synchronous kernels off the UI thread and out of shared workers. */
export function createOriKernel(kind: 'design' | 'precrease', initialize: () => Promise<ComputeJson>) {
  const name = kind === 'design' ? '基础形设计' : '自动预折';
  let ready: Promise<ComputeJson> | undefined;
  return async (input: unknown): Promise<unknown> => {
    const {DedicatedWorkerGlobalScope} = globalThis as typeof globalThis & {
      DedicatedWorkerGlobalScope?: new () => object;
    };
    if (typeof DedicatedWorkerGlobalScope !== 'function' || !(globalThis instanceof DedicatedWorkerGlobalScope)) {
      throw failure(403, name + '计算只能在专用工作线程中执行。');
    }
    if (!record(input)) throw failure(400, name + '输入须为对象。');
    let request: string;
    try {
      // The native service sets this discriminator before framing precrease.
      request = JSON.stringify(kind === 'precrease' ? {...input, kind} : input);
    } catch (cause) {
      throw failure(400, '请求不是有效的 JSON 数据。', cause);
    }
    if (exceedsLimit(request, maxBytes - 1)) throw failure(413, '设计工程请求超过 128 MiB，请拆分工程后重试。');

    ready ??= initialize().catch(cause => {
      ready = undefined;
      throw failure(503, name + '计算内核加载失败，请检查本地资源后重试。', cause);
    });
    const compute = await ready;
    let text: string;
    try {
      text = compute(request);
    } catch (cause) {
      throw failure(422, name + '计算发生内部错误，原工程未改变。', cause);
    }
    if (exceedsLimit(text, maxBytes - 1)) throw failure(422, '生成结果超过安全大小，已停止。');
    const invalid = '计算结果格式异常，原工程未改变。';
    let answer: unknown;
    try {
      answer = JSON.parse(text);
    } catch (cause) {
      throw failure(422, invalid, cause);
    }
    if (!record(answer)) throw failure(422, invalid);
    if (typeof answer.error === 'string') throw failure(422, answer.error);
    const result = answer.result;
    if (!record(result) || (kind === 'design'
      ? result.kind !== input.kind || !record(result.project)
      : !record(result.engine) || !Array.isArray(result.sheets))) throw failure(422, invalid);
    return result;
  };
}
