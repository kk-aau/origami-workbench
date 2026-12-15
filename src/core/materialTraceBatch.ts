import type { Doc } from './types';
import { materialFaceFail as fail, type MaterialFaceEditResult } from './materialFaceCommon';
import { appendMaterialTraceGroup } from './materialCurveModel';
import {
  type MaterialBatchDetails, type MaterialTraceBatchIntent, buildMaterialTraceBatch,
} from './materialOperations/traceBatch';

export {
  type MaterialBatchAssignment, type MaterialBatchLine, type MaterialBatchDetails,
  type MaterialTraceBatchIntent, MATERIAL_BATCH_LIMITS,
} from './materialOperations/traceBatch';

type BatchResult = MaterialFaceEditResult & {batch: MaterialBatchDetails};

export function traceMaterialBatch(doc: Doc, intent: MaterialTraceBatchIntent): BatchResult {
  if (Object.hasOwn(intent ?? {}, 'parametric')) {
    if (typeof intent.parametric !== 'boolean')
      fail('保存参数设置必须为布尔值。');
    if (intent.parametric)
      return appendMaterialTraceGroup(doc, intent) as BatchResult;
    const { parametric: _, ...recipe } = intent;
    return buildMaterialTraceBatch(doc, recipe);
  }
  return buildMaterialTraceBatch(doc, intent);
}
