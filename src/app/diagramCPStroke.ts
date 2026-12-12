import type {Doc,Segment} from '../core/types';
import {overlayDrawnSegments} from './drawOverlay';
import {prepareEditorCommit} from './editorCommit';

// Undo restores immutable CP snapshots. Two distinct branches can share the
// same numeric revision, but cannot share a document identity after an edit.
const documentVersions=new WeakMap<Doc,number>();
let nextVersion=1;
export function diagramCPDocumentVersion(doc:Doc):number {
  const existing=documentVersions.get(doc);
  if(existing!==undefined)return existing;
  const version=nextVersion++;
  documentVersions.set(doc,version);
  return version;
}

/** Replay the same stroke against the current CP on each side of the window. */
export function drawDiagramCPStroke(doc:Doc,stroke:Segment):Doc {
  return prepareEditorCommit(doc,overlayDrawnSegments(doc,[stroke])).doc;
}
