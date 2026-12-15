export const MIN_TOTAL_METHOD='original-min-total-pleat' as const;
export function minTotalPleatInputAllowed(raw:Record<string,unknown>):boolean{
 const m=raw.motherParams as Record<string,any>|undefined;
 return raw.family==='primal-dual'&&raw.reciprocalMethod===MIN_TOTAL_METHOD&&!!m&&typeof m==='object'&&!Array.isArray(m)&&m.family==='custom'&&
  Object.keys(m).every(k=>['family','vertices','faces','repeatX','repeatY','angle','scale','customOutput'].includes(k))&&
  (m.repeatX??1)===1&&(m.repeatY??1)===1&&[undefined,'twist'].includes(m.customOutput)&&
  !['dualEdgeFlips','pruneBoundary','paper'].some(k=>Object.hasOwn(raw,k))&&[undefined,'none'].includes(raw.postRotation as any)&&
  Array.isArray(m.faces)&&m.faces.length>=2&&m.faces.length<=16&&m.faces.every((f:unknown)=>Array.isArray(f)&&f.length>=3&&f.length<=8)&&
  Array.isArray(m.vertices)&&m.vertices.length>=3&&m.vertices.length<=64&&Array.isArray(raw.dualTargets)&&raw.dualTargets.length===m.faces.length;
}
