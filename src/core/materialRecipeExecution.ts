import {validateDoc,type Doc} from './types';
import {inspectMaterialTopology} from './materialTopology';
import type {MaterialFaceEditResult} from './materialFaceCommon';
import {buildMaterialAuxiliary,type MaterialAuxiliaryIntent} from './materialOperations/auxiliary';
import {buildMaterialReferenceFace,type MaterialReferenceFaceIntent} from './materialOperations/referenceFace';
import {buildMaterialLineProperties,type MaterialLinePropertiesIntent} from './materialOperations/lineProperties';
import {buildMaterialEdgeReflect,type MaterialEdgeReflectIntent} from './materialOperations/reflect';
import {buildMaterialCurveGeometry,type MaterialCurveIntent} from './materialOperations/curves';
import {buildMaterialNetworkGeometry,type MaterialFaceNetworkIntent} from './materialOperations/network';
import {buildMaterialComponentTransform,type MaterialComponentTransformIntent} from './materialOperations/componentTransform';
import {buildMaterialTraceBatch,type MaterialTraceBatchIntent} from './materialOperations/traceBatch';
import {
  buildMaterialTraceFaces,buildMaterialTraceRay,type MaterialFaceTraceIntent,type MaterialFaceRayIntent,
} from './materialOperations/trace';
import {
  buildMaterialFaceInsert,buildMaterialFaceRemove,type MaterialFaceInsertIntent,type MaterialFaceRemoveIntent,
} from './materialOperations/faceEdit';
import type {MaterialConstructionMoveIntent} from './materialOperations/constructionMove';
import type {MaterialConstructionCopyIntent} from './materialOperations/constructionCopy';
import type {MaterialCopyIntent} from './materialOperations/copy';
import {buildMaterialClipboardGeometry,type MaterialClipboardRecipe} from './materialClipboardRecipe';
import {buildMaterialTopologyGeometry,type MaterialTopologyRecipe} from './materialTopologyRecipe';
import {buildMaterialConstructionMoveGeometry} from './materialConstructionMoveRecipe';
import {buildMaterialConstructionCopyGeometry} from './materialConstructionCopyRecipe';
import {buildMaterialCopyGeometry} from './materialCopyRecipe';

export type MaterialTraceRecipe=MaterialFaceTraceIntent|MaterialFaceRayIntent|MaterialTraceBatchIntent;
export type MaterialFaceOperationRecipe=MaterialFaceInsertIntent|MaterialFaceRemoveIntent;
export type MaterialGroupRecipe=
  | MaterialAuxiliaryIntent | MaterialReferenceFaceIntent | MaterialLinePropertiesIntent
  | MaterialConstructionMoveIntent | MaterialEdgeReflectIntent | MaterialClipboardRecipe
  | MaterialConstructionCopyIntent | MaterialFaceOperationRecipe | MaterialCopyIntent
  | MaterialCurveIntent | MaterialFaceNetworkIntent | MaterialTraceRecipe
  | MaterialTopologyRecipe | MaterialComponentTransformIntent;

export function requireRecipeMaterial(doc:Doc){
  validateDoc(doc);
  const material=inspectMaterialTopology(doc);
  if(!material.ok)throw Error(material.reason);
  return material;
}

/** Execute one resolved recipe. Group IDs, ancestry, snapshots and recording
 * belong to the caller. Never enter a parametric editing command from here. */
export function executeMaterialRecipe(doc:Doc,recipe:MaterialGroupRecipe):MaterialFaceEditResult{
  if(Object.hasOwn(recipe,'parametric'))throw Error('材料重放配方不得包含保存参数开关。');
  switch(recipe.kind){
    case 'material-auxiliary':return buildMaterialAuxiliary(doc,recipe);
    case 'material-reference-face':return buildMaterialReferenceFace(doc,recipe);
    case 'material-line-properties':return buildMaterialLineProperties(doc,recipe);
    case 'material-construction-move':return buildMaterialConstructionMoveGeometry(doc,recipe);
    case 'material-edge-reflect':return buildMaterialEdgeReflect(doc,recipe);
    case 'material-clipboard-paste':
    case 'material-clipboard-cut':return buildMaterialClipboardGeometry(doc,recipe);
    case 'material-construction-copy':return buildMaterialConstructionCopyGeometry(doc,recipe);
    case 'material-face-insert':return buildMaterialFaceInsert(doc,recipe);
    case 'material-face-remove':return buildMaterialFaceRemove(doc,recipe);
    case 'material-copy':return buildMaterialCopyGeometry(doc,recipe);
    case 'material-transform':return buildMaterialComponentTransform(doc,recipe);
    case 'material-cut':
    case 'material-join':return buildMaterialTopologyGeometry(doc,recipe);
    case 'material-face-curves':return buildMaterialCurveGeometry(doc,recipe);
    case 'material-face-network':return buildMaterialNetworkGeometry(doc,recipe);
    case 'material-face-traces':return buildMaterialTraceBatch(doc,recipe);
    case 'material-face-ray':return buildMaterialTraceRay(doc,requireRecipeMaterial(doc),recipe);
    case 'material-face-trace':return buildMaterialTraceFaces(doc,requireRecipeMaterial(doc),recipe);
  }
  recipe satisfies never;
  throw Error('未知材料构造配方。');
}
