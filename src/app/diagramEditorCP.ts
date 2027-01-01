import {upgradeProject} from '../core/project';
import {validateDoc,type Doc} from '../core/types';
import {splitEditableSegments} from './planarize';

/** A cross-workspace CP carries geometry and drawing data. Each destination
 * keeps the paper appearance it owns, including legacy state-local prints. */
export function diagramCPForTransfer(source:Doc,destination?:Doc):Doc {
  let metadata:Doc['metadata'];
  const local=destination?.metadata??{},incoming=source.metadata??{};
  for(const key of ['paperPatterns','simulationPaperPatterns'] as const){
    const keep=Object.hasOwn(local,key);
    if(local[key]===incoming[key]&&keep===Object.hasOwn(incoming,key))continue;
    metadata??={...incoming};
    if(keep)metadata[key]=local[key];
    else delete metadata[key];
  }
  return metadata?{...source,metadata:Object.keys(metadata).length?metadata:undefined}:source;
}

/** Prepare a detached document for an ordinary editor history frame. This is
 * an explicit source handoff, not a material edit against the previous CP. */
export function prepareDiagramEditorCP(source:Doc):Doc {
  const doc=splitEditableSegments(upgradeProject(structuredClone(source)));
  validateDoc(doc);return doc;
}

/** A COrigami frame has already been indexed and topology checked. Re-running
 * an interactive snap pass may move nearby border points onto a crease. Only a
 * workspace handoff explicitly marked by the sending editor uses this path. */
export function prepareDesignTransfer(source:Doc,indexed=false):Doc {
  if(!indexed||source.metadata?.sourceFormat!=='corigami')return prepareDiagramEditorCP(source);
  const doc=upgradeProject(structuredClone(source));
  validateDoc(doc);return doc;
}
