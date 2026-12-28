/** The solver exposes front-facing paper for every dark stroke. M/V
 * assignments in the CP are relative to this same side of the flat sheet. */
export const numberPaperGuide = {
  face:'字色面',
  opposite:'底色面',
  instruction:'字色面朝上打线',
  ink:'#1e6550',
  background:'#fffefb',
  mountain:'#ce3836',
  valley:'#2465be',
} as const;

// PaperPatternControls stores the finished raster as well as the editable
// style. These two 1×1 opaque PNGs match makePaperImage with texture "none"
// and are also usable by the generation worker, where there is no DOM.
export const numberPaperFills = {
  front:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4AWKSSw34DwAAAP//K2CGzgAAAAZJREFUAwADVQHVIQI/wQAAAABJRU5ErkJggg==',
  back:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADklEQVR4AWL6/+/3fwAAAAD//3HtjAgAAAAGSURBVAMACfoD+gV8miMAAAAASUVORK5CYII=',
} as const;

export function numberPaperMetadata(record:object){
  return {numberOrigami:record,paperPatterns:{...numberPaperFills,styles:{
    front:{mode:'color',texture:'none',color:numberPaperGuide.ink},
    back:{mode:'color',texture:'none',color:numberPaperGuide.background},
  }}};
}
