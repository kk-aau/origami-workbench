import type { Doc } from '../core/types';
import { selectionContainsMaterial } from './materialConstructionCopy';
import {
  copySelectedSegments, copySelectedDrawingObjects, geometryClipboardCounts, type ClipboardSegment,
  type DrawingClipboard,
} from './selectionClipboard';
import { appendMaterialClipboardGroup } from '../core/materialCurveModel';
import {
  type MaterialClipboard, type MaterialPasteIntent, type MaterialClipboardCutIntent,
  copyMaterialSelection, buildMaterialClipboardCut, buildMaterialClipboardPaste,
} from '../core/materialOperations/clipboard';

export {
  type MaterialClipboard, type MaterialPasteIntent, type MaterialClipboardCutIntent,
  copyMaterialSelection, buildMaterialClipboardCut, prepareMaterialClipboardTarget,
  buildMaterialClipboardPaste,
} from '../core/materialOperations/clipboard';

export type WorkbenchClipboard = ClipboardSegment[] | DrawingClipboard | MaterialClipboard;
export const isMaterialClipboard = (clip: WorkbenchClipboard | null): clip is MaterialClipboard =>
  !!clip && !Array.isArray(clip) && clip.kind === 'material-clipboard';
export const clipboardSize = (clip: WorkbenchClipboard | null) => {
  if (!clip) return 0;
  if (isMaterialClipboard(clip)) return clip.doc.segments.length;
  const count = geometryClipboardCounts(clip);
  return count.segments + count.circles;
};

export function clipboardDescription(clip: WorkbenchClipboard | null): string {
  if (!clip)
    return '剪贴板为空';
  if (isMaterialClipboard(clip))
    return `${clip.doc.segments.length} 条完整材料边`;
  const counts = geometryClipboardCounts(clip);
  return [counts.segments ? `${counts.segments} 条线段` : '', counts.circles ? `${counts.circles} 个辅助圆` : ''].filter(Boolean).join('、');
}

export function copyWorkbenchSelection(doc: Doc, ids: ReadonlySet<string>, circleIds: ReadonlySet<string> = new Set()): WorkbenchClipboard {
  const hasCircles = doc.objects?.some(object => object.kind === 'circle' && circleIds.has(object.id));
  if (selectionContainsMaterial(doc, [...ids])) {
    // Material snapshots are replayable topology recipes, whose independent
    // construction objects are intentionally excluded. Never silently drop the
    // selected circles, or convert the component into disconnected CP strokes.
    if (hasCircles)
      throw new Error('材料剪贴板：完整材料部件与辅助圆不能混合复制或剪切，请分开选择；本次未修改工程或剪贴板。');
    return copyMaterialSelection(doc, [...ids]);
  }
  return hasCircles ? copySelectedDrawingObjects(doc, { segments: ids, circles: circleIds }) : copySelectedSegments(doc, ids);
}

export function cutMaterialSelection(doc: Doc, intent: MaterialClipboardCutIntent) {
  if (Object.hasOwn(intent ?? {}, 'parametric') && typeof intent.parametric !== 'boolean')
    throw new Error('材料剪贴板：保存参数设置必须为布尔值。');
  const { parametric: _, ...recipe } = intent ?? {};
  if (intent?.parametric) {
    const r = appendMaterialClipboardGroup(doc, recipe);
    return { ...r.clipboardCut!, doc: r.doc, descendants: r.descendants };
  }
  return buildMaterialClipboardCut(doc, recipe);
}

export function pasteMaterialSelection(doc: Doc, intent: MaterialPasteIntent) {
  if (Object.hasOwn(intent ?? {}, 'parametric') && typeof intent.parametric !== 'boolean')
    throw new Error('材料剪贴板：保存参数设置必须为布尔值。');
  const { parametric: _, ...recipe } = intent ?? {};
  if (intent?.parametric) {
    const r = appendMaterialClipboardGroup(doc, recipe);
    return { ...r.paste!, doc: r.doc, descendants: r.descendants, placement: r.placement === 'unavailable' ? 'unavailable' as const : 'preserved' as const };
  }
  return buildMaterialClipboardPaste(doc, recipe);
}
