import {validateDoc,type Doc} from './types';
import {inspectMaterialTopology} from './materialTopology';
import {materialFaceFail as fail,type MaterialFaceEditResult} from './materialFaceCommon';
import {traceMaterialFaces,traceMaterialRay} from './materialTrace';
import {traceMaterialBatch} from './materialTraceBatch';
import {reflectMaterialEdge} from './materialReflect';
import {
  editMaterialCurveModel,appendMaterialTopologyGroup,appendMaterialFaceOperationGroup,
  appendMaterialCopyGroup,appendMaterialConstructionCopyGroup,appendMaterialConstructionMoveGroup,
  appendMaterialClipboardGroup,type MaterialCurveModelIntent,
} from './materialCurveModel';
import {executeMaterialRecipe,type MaterialGroupRecipe} from './materialRecipeExecution';
import {constructMaterialCurves} from './materialCurves';
import {constructMaterialNetwork} from './materialNetwork';
import {transformMaterialComponents} from './materialComponentTransform';
import {editMaterialLineProperties} from './materialLineProperties';
import {editMaterialReferenceFace} from './materialReferenceFace';
import {editMaterialAuxiliary} from './materialAuxiliary';
import {insert,remove} from './materialOperations/faceEdit';

export {
  type MaterialFaceInsertIntent,type MaterialFaceRemoveIntent,materialAnchorPoint,
  buildMaterialFaceInsert,buildMaterialFaceRemove,
} from './materialOperations/faceEdit';
export type {MaterialFaceAnchor,MaterialFaceEditResult} from './materialFaceCommon';
export type {MaterialFaceTraceIntent,MaterialFaceRayIntent} from './materialTrace';
export type {MaterialCurveIntent} from './materialCurves';
export type {MaterialFaceNetworkIntent} from './materialNetwork';
export type {MaterialTraceBatchIntent} from './materialTraceBatch';
export type MaterialFaceEditIntent=MaterialGroupRecipe|MaterialCurveModelIntent;

function checkRecordingFlag(intent:{parametric?:boolean}){
  if(Object.hasOwn(intent,'parametric')&&typeof intent.parametric!=='boolean')fail('保存参数设置必须为布尔值。');
}

/** Commands that may create or restore a material topology must run before
 * requiring the existing indexed faces. Replay never enters this dispatcher. */
export function editMaterialFaces(doc:Doc,intent:MaterialFaceEditIntent):MaterialFaceEditResult{
  validateDoc(doc);
  if(!intent||typeof intent!=='object')fail('缺少明确编辑意图。');
  switch(intent.kind){
    case 'material-curve-group-edit':
    case 'material-curve-group-remove':
    case 'material-curves-rebase':return editMaterialCurveModel(doc,intent);
    case 'material-clipboard-paste':
    case 'material-clipboard-cut':{
      checkRecordingFlag(intent);
      const {parametric,...recipe}=intent;
      return parametric?appendMaterialClipboardGroup(doc,recipe):executeMaterialRecipe(doc,recipe);
    }
    case 'material-auxiliary':return editMaterialAuxiliary(doc,intent);
  }
  const old=inspectMaterialTopology(doc);
  if(!old.ok)fail(old.reason);
  switch(intent.kind){
    case 'material-reference-face':return editMaterialReferenceFace(doc,intent);
    case 'material-line-properties':return editMaterialLineProperties(doc,intent);
    case 'material-transform':return transformMaterialComponents(doc,intent);
    case 'material-construction-move':
    case 'material-construction-copy':
    case 'material-copy':{
      checkRecordingFlag(intent);
      const {parametric,...recipe}=intent;
      if(!parametric)return executeMaterialRecipe(doc,recipe);
      if(recipe.kind==='material-construction-move')return appendMaterialConstructionMoveGroup(doc,recipe);
      if(recipe.kind==='material-construction-copy')return appendMaterialConstructionCopyGroup(doc,recipe);
      return appendMaterialCopyGroup(doc,recipe);
    }
    case 'material-cut':
    case 'material-join':{
      checkRecordingFlag(intent);
      if(intent.parametric)return appendMaterialTopologyGroup(doc,intent);
      const {parametric:_,...recipe}=intent;
      return executeMaterialRecipe(doc,recipe);
    }
    case 'material-face-insert':
    case 'material-face-remove':{
      checkRecordingFlag(intent);
      const {parametric,...recipe}=intent;
      if(parametric)return appendMaterialFaceOperationGroup(doc,recipe);
      return recipe.kind==='material-face-insert'?insert(doc,old,recipe):remove(doc,old,recipe);
    }
    case 'material-face-trace':return traceMaterialFaces(doc,old,intent);
    case 'material-face-ray':return traceMaterialRay(doc,old,intent);
    case 'material-face-curves':return constructMaterialCurves(doc,intent);
    case 'material-face-network':return constructMaterialNetwork(doc,intent);
    case 'material-face-traces':return traceMaterialBatch(doc,intent);
    case 'material-edge-reflect':return reflectMaterialEdge(doc,intent);
  }
  return fail('未知面编辑操作。');
}
