import type {Doc} from '../../core/types';
import {exportDocument} from '../../core/formats';
import {blankCoDocument} from './document';
import {readStickFigure,writeStickFigure} from './inspiration';
import {meshCPFold,meshFold,meshDoc,readMesh} from './mesh';
import {currentSolution,operationKey,sourceKey,stageMesh,stageLabel,type CoDocument,type CoMesh,type CoStage} from './protocol';

export function readStudioAsset(raw:unknown,filename:string):{doc:CoDocument;name:string}{
  if(!raw||typeof raw!=='object')throw Error('请选择骨架 JSON 或带展开帧的 COrigami FOLD。');
  const data=raw as Record<string,unknown>;
  const doc=blankCoDocument();
  const title=(text:unknown)=>typeof text==='string'&&text.trim()?text.trim():filename.replace(/\.(fold|json)$/i,'')||'立体骨架';
  if(Array.isArray(data.children)){
    return {name:title(data.name),doc:{...doc,tree:readStickFigure(data)}};
  }
  const mesh=readMesh(raw);
  // Imported poses carry no verifiable tree or operation history. Preserve
  // their actual angles and vertices. The verification action extracts a
  // separate set of base angles without pretending to know its 3D pose.
  return {name:title(data.file_title),doc:{...doc,solution:{
    base:mesh,strategy:'import',sourceKey:sourceKey(doc.tree,doc.strategy),operationKey:operationKey([]),
    global:null,warnings:['这是已保存的空间姿态，未提供骨架和整形步骤。可检查原纸对应关系或手改 CP。'],
  }}};
}

export function checkSource(value:CoDocument):CoMesh|undefined {
  const s=currentSolution(value);
  if(!s)return;
  const m=s.base;
  if(s.strategy!=='import')return m;
  if(!m.baseAngles?.some(angle=>angle!==0))return;
  const angles=m.baseAngles;
  return {...m,angles,assignments:angles.map((v,i)=>m.assignments[i]==='B'?'B':v===0?'F':v<0?'M':'V')};
}

export function studioCP(d:CoDocument,name:string,stage:CoStage):Doc|null{
  const mesh=stageMesh(d,stage);
  if(!mesh)return null;
  return meshDoc(mesh,d.paperWidth,name+' · '+stageLabel(stage,d.solution?.strategy==='import'));
}
export type ExportKind='tree'|'flat'|'model'|'checked';
export function exportAsset(kind:ExportKind,value:CoDocument,name:string,stage:CoStage,checked?:Doc){
  if(kind==='tree'){
    if(!value.tree.edges.length)throw Error('请先画出一条分支。');
    return {suffix:'.stick_figure.json',text:JSON.stringify(writeStickFigure(value.tree,name),null,2)};
  }
  if(kind==='checked'){
    if(!checked)throw Error('请先运行工坊平折验证。');
    return {suffix:'-验证副本.fold',text:exportDocument(checked,'fold').text};
  }
  const mesh=stageMesh(value,stage);
  if(!mesh)throw Error('当前画面没有可导出的有效纸面。');
  const title=name+' · '+stageLabel(stage,value.solution?.strategy==='import');
  if(kind==='model')return {suffix:'-空间姿态.fold',text:JSON.stringify(meshFold(mesh,title))};
  return {suffix:'-'+stageLabel(stage,value.solution?.strategy==='import')+'-CP.fold',text:JSON.stringify(meshCPFold(mesh,value.paperWidth,title))};
}

