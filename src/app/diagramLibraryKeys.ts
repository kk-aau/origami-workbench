export const DIAGRAM_LIBRARY_KEY='zhezhi.diagram-library.v1';
export const DIAGRAM_LEGACY_DRAFT_KEY='zhezhi.diagram-project.v1';
export const DIAGRAM_DOCUMENT_KEY=/^zhezhi\.diagram-library-doc-[a-p]{32}\.v1$/;

export function isDiagramPreference(key:string){
  return key===DIAGRAM_LIBRARY_KEY||key===DIAGRAM_LEGACY_DRAFT_KEY||DIAGRAM_DOCUMENT_KEY.test(key);
}
