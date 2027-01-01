import type {NumberOrigamiModel} from './numberOrigamiPaper';
import type {NumberNet} from './numberObliqueNet';
import six from './numberOrigami2027Six.json';

// Additional materials on an existing paper size. These do not replace a
// standard or automatic solution and never become fictitious grid sizes.
const variants=[{
  id:'2027-six',text:'2027',side:20,centers:6,slants:9,peak:11,
  material:six,
}] as const;
export type NumberVariantId=typeof variants[number]['id'];
export const numberVariantsFor=(text:string)=>variants.filter(v=>v.text===text);
export const numberVariant=(id:NumberVariantId)=>variants.find(v=>v.id===id);
export function numberVariantMaterial(id:NumberVariantId){
  const v=numberVariant(id);
  if(!v)throw Error('找不到所选的数字折法。');
  const {side,points,edges,ranks}=v.material;
  const net=structuredClone({side,points,edges}) as NumberNet;
  return {net,ranks};
}

const edgeKey=(a:readonly number[],b:readonly number[],mark:string)=>
  mark+[a.join(','),b.join(',')].sort().join('|');

// Old projects and the CP for standalone use may order edges differently.
// Identify the design by its actual endpoints and M/V flags, never by a
// filename, a grid size or the maximum depth alone.
export function numberVariantOf(model:NumberOrigamiModel|null){
  if(!model)return;
  const {text,divisions,doc}=model;
  for(const v of variants){
    const {points,edges,assignments}=v.material;
    if(v.text!==text||v.side!==divisions||model.maxDepth!==v.peak||
       doc.segments.length!==edges.length||model.oblique?.count!==v.slants)continue;
    const step=doc.paper.width/divisions;
    const xy=points.map(([x,y])=>[x*step,y*step]);
    const expected=new Set(edges.map(([a,b],i)=>edgeKey(xy[a],xy[b],assignments[i])));
    if(doc.segments.every(s=>expected.delete(edgeKey(s.a,s.b,s.assignment)))&&!expected.size)return v;
  }
}

export function numberPositionSuffix(model:NumberOrigamiModel){
  const v=numberVariantOf(model);
  const variant=v?'-'+v.centers+'格心':'';
  const marking=model.markingDivisions;
  return variant+(marking?(marking===model.divisions?'-整格点':'-局部对半'):'');
}
