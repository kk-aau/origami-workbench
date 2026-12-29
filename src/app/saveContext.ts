/** Display only. Never put native bindings, document names or paths in host messages. */
const destinations = {
  'generate-file': ['创作工具 · 选择位置', 'Ctrl+S 保存可编辑的设计。汉字网格可导出 SVG。数字设计和向心翻色板可保存纸层顺序。CP 仅保留折痕，折纸迷宫和立方体凸出要保留折角请选择 FOLD。'],
  'crease-library': ['折痕 · 文档库', 'Ctrl+S 更新折痕文档库中的当前工程，不包含独立的折序与模型。'],
  'crease-file': ['折痕 · 原文件', 'Ctrl+S 写回当前绑定的折痕文件，沿用原格式。要保留其他工作区内容，请导出完整作品。'],
  'diagram-library': ['折序 · 文档库', 'Ctrl+S 保存当前绘图的步骤、CP、纸层、符号和图片到折序文档库。'],
  'diagram-file': ['折序 · 原文件', 'Ctrl+S 写回当前绑定的折序文件，折痕编辑区的独立修改需另存。'],
  'design-library': ['基础形 · 文档库', 'Ctrl+S 将当前设计保存到基础形设计文档库。'],
  'design-file': ['基础形 · 原文件', 'Ctrl+S 写回当前绑定的设计文件，已送往折痕编辑的副本保持独立。'],
  'precrease-library': ['预折 · 选择位置', 'Ctrl+S 选择位置保存独立的 .precrease.json 方案。自动暂存和转换后的折序草稿各自独立。'],
  'precrease-file': ['预折 · 原文件', 'Ctrl+S 写回绑定的 .precrease.json 文件，转换后的折序草稿保持独立。'],
  'artwork-library': ['作品 · 文档库', 'Ctrl+S 保存当前作品到折痕文档库，独立预折方案需另存。'],
  'artwork-file': ['作品 · ORIW', 'Ctrl+S 写回当前绑定的 .oriw 作品文件，独立预折方案需另存。'],
  'artwork-json': ['作品 · JSON', 'Ctrl+S 沿用当前完整作品的 JSON 格式写回，独立预折方案需另存。'],
  practice: ['独立练习', '当前为独立练习。退出后再保存原工程。'],
} as const;

export type SaveContext = keyof typeof destinations;
export type WorkspaceFileTarget = 'library' | 'file' | 'practice';

export function describeSaveContext(value?: string): {label: string; detail: string} {
  if (!value || !Object.hasOwn(destinations, value)) return {label:'', detail:'保存当前工程（Ctrl+S）'};
  const [label, detail] = destinations[value as SaveContext];
  return {label, detail};
}

export type SaveMode = 'edit'|'diagram'|'precrease'|'design'|'sim'|'tess'|'generate';

/** The same order is used by Ctrl+S, Save As and their scope indicator. */
export function saveRoute(mode: SaveMode, boundArtwork: 'archive'|'json'|undefined, artworkHome: 'sim'|'tess'|null) {
  if (mode==='generate') return {kind:'generate'} as const;
  if (mode==='precrease') return {kind:'precrease'} as const;
  if (boundArtwork) return {kind:'artwork',format:boundArtwork} as const;
  if (mode==='diagram'||mode==='design') return {kind:mode} as const;
  const workspace=mode==='sim'||mode==='tess'?mode:artworkHome;
  return workspace ? {kind:'collection',workspace} as const : {kind:'crease'} as const;
}

export function routeContext(route:ReturnType<typeof saveRoute>, target?: WorkspaceFileTarget):SaveContext|undefined {
  if (target==='practice') return 'practice';
  if (route.kind==='generate') return target==='file'?'generate-file':undefined;
  if (route.kind==='artwork') return route.format==='archive'?'artwork-file':'artwork-json';
  if (route.kind==='collection') return 'artwork-library';
  if (!target) return undefined;
  return `${route.kind}-${target}`;
}
