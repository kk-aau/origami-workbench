import type { Doc } from './types';
import { appendMaterialNetworkGroup } from './materialCurveModel';
import { type MaterialFaceNetworkIntent, buildMaterialNetworkGeometry } from './materialOperations/network';

export { type MaterialFaceNetworkIntent, buildMaterialNetworkGeometry } from './materialOperations/network';

export function constructMaterialNetwork(doc: Doc, intent: MaterialFaceNetworkIntent) {
  return intent?.parametric === true
    ? appendMaterialNetworkGroup(doc, intent)
    : buildMaterialNetworkGeometry(doc, intent);
}
