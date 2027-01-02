export type CpDetectQuad = Record<'top_left' | 'top_right' | 'bottom_right' | 'bottom_left', {x: number; y: number}>;
export interface CpDetectProgress {
  stage: 'decode' | 'rectify' | 'model' | 'inference' | 'boundary' | 'compile' | 'measure' | 'supplement' | 'solve' | 'refit' | 'review';
  loaded: number;
  total: number;
}

export interface CpDetectResult {
  foldJson: string;
  edges: number;
  preview: ImageData;
  paperOnly?: boolean;
  auxiliaryOnly?: boolean;
  topology: {blocked: boolean; repairSites: number};
  // 随候选保存。停止或崩溃后可交给新线程，无需重跑或猜测上次识别的是哪张图。
  solveInput: string | null;
  measuredLines?: number;
  measurementWarning?: string;
  oddVertices?: number;
  supplement?: {added: number; additions: number[]; repairSites: number; solveInput: string; measuredLines: number; foldJson: string};
  supplementWarning?: string;
}

export interface CpDetectSolveOutcome {
  ok: boolean;
  exact?: boolean;
  refitted?: boolean;
  imageRefined?: boolean;
  maxMovement?: number;
  movementLimit?: number;
  rejected?: string[];
  text: string;
  foldJson?: string;
  partialFoldJson?: string;
  preview?: ImageData;
  edges?: number;
}

type Operations = {
  decode: [{file: File}, ImageData];
  rectify: [{source: ImageData; quad?: CpDetectQuad}, {rectified: ImageData; quad: CpDetectQuad; warning?: string}];
  detect: [{rectified: ImageData; model?: File}, CpDetectResult];
  solve: [{solveInput: string; mode: 'auto' | 'manual'; preserveGraph?: string; additions?: number[]; sourceFold?: string}, CpDetectSolveOutcome];
  review: [{foldJson: string; name: string; rectified?: ImageData; side: number}, string];
};
type Operation = keyof Operations;
export type CpDetectRequest = {
  [K in Operation]: {id: number; op: K} & Operations[K][0]
}[Operation];
export type CpDetectReply = {id: number} & (
  | {type: 'progress'; progress: CpDetectProgress}
  | {type: 'error'; message: string}
  | {[K in Operation]: {type: 'result'; op: K; value: Operations[K][1]}}[Operation]
);

/** 一个对话框只有一个活动请求。切换输入、停止、重试和卸载都可直接销毁同步计算中的 WASM。 */
export class CpDetectClient {
  private worker?: Worker;
  private sequence = 0;
  private abort?: () => void;

  constructor(
    private readonly onProgress?: (progress: CpDetectProgress) => void,
    private readonly createWorker = () => new Worker(new URL('../workers/cpDetect.worker.ts', import.meta.url), {type: 'module'}),
  ) {}

  decode(file: File) { return this.run('decode', {file}); }
  rectify(source: ImageData, quad?: CpDetectQuad) { return this.run('rectify', {source, quad}); }
  detect(rectified: ImageData, model?: File) { return this.run('detect', {rectified, model}); }
  solve(solveInput: string, mode: 'auto' | 'manual', proposal?: CpDetectResult['supplement'], sourceFold?:string) {
    return this.run('solve', proposal ? {solveInput, mode, sourceFold, preserveGraph:proposal.foldJson, additions:proposal.additions}
      : mode==='manual'&&sourceFold ? {solveInput,mode,sourceFold} : {solveInput,mode});
  }
  review(foldJson: string, name: string, rectified: ImageData | undefined, side: number) {
    return this.run('review', {foldJson, name, rectified, side});
  }

  cancel() {
    if (this.abort) this.abort();
    else this.disposeWorker();
  }

  private disposeWorker() {
    const worker = this.worker;
    this.worker = undefined;
    worker?.terminate();
  }

  private run<K extends Operation>(op: K, args: Operations[K][0]): Promise<Operations[K][1]> {
    this.abort?.();
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const worker = this.worker ??= this.createWorker();
      const clear = () => {
        this.abort = undefined;
        worker.onmessage = worker.onerror = worker.onmessageerror = null;
      };
      const fail = (error: unknown) => {
        if (this.abort !== abort) return;
        clear();
        try { this.disposeWorker(); } finally { reject(error); }
      };
      const abort = this.abort = () => fail(new DOMException('已停止图像识别任务。', 'AbortError'));
      worker.onerror = event => fail(new Error(event.message || '图像识别线程未能启动或意外退出。'));
      worker.onmessageerror = () => fail(new Error('无法读取图像识别线程的消息。'));
      worker.onmessage = ({data}: MessageEvent<CpDetectReply>) => {
        if (this.abort !== abort || (Number.isInteger(data?.id) && data.id !== id)) return;
        try {
          if (data?.id !== id) throw new Error('图像识别线程返回了无效请求编号。');
          if (data.type === 'error') return fail(new Error(data.message));
          if (data.type === 'progress' && data.progress) {
            Promise.resolve(this.onProgress?.(data.progress)).catch(fail);
            return;
          }
          if (data.type !== 'result' || data.op !== op || data.value == null) {
            throw new Error('图像识别线程返回了无效结果。');
          }
          clear();
          resolve(data.value as Operations[K][1]);
        } catch (error) { fail(error); }
      };
      // 输入由界面持有，结构化克隆而不移交缓冲区，以便取消后继续裁剪、求解或修复。
      try { worker.postMessage({id, op, ...args}); }
      catch (error) { fail(error); }
    });
  }
}
