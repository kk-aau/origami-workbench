import type {NumberOrigamiModel,rebuildNumberGrid} from './numberOrigamiPaper';
import type {NumberNet} from './numberObliqueNet';
import {hasSolidBackground} from './numberOrigamiBack';
import six from './numberOrigami2027Six.json';
import backing from './numberOrigami2027Back.json';

// Additional materials are independent of the single-sided catalogue.
// Both retain their physical paper size and their own tested layer order.
const variants=[{
  id:'2027-six',text:'2027',side:20,centers:6,slants:9,peak:11,
  material:six,
},{
  id:'2027-back',text:'2027',side:24,centers:7,slants:0,peak:12,
  material:backing,
}] as const;
export type NumberVariantId=typeof variants[number]['id'];
export const numberVariantsFor=(text:string)=>variants.filter(v=>v.text===text);
export const numberVariant=(id:NumberVariantId)=>variants.find(v=>v.id===id);
export function numberVariantMaterial(id:NumberVariantId){
  const v=numberVariant(id);
  if(!v)throw Error('找不到所选的数字折法。');
  if(v.id==='2027-back')return {
    grid:structuredClone(v.material.grid) as Parameters<typeof rebuildNumberGrid>[0],
  };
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
    if(v.text!==text||v.side!==divisions||model.maxDepth!==v.peak||
       (model.oblique?.count??0)!==v.slants)continue;
    if(v.id==='2027-back'){
      if(!hasSolidBackground(model.back)||doc.segments.length!==v.material.creases.length)continue;
      const expected=new Set(v.material.creases);
      if(doc.segments.every(s=>expected.delete(edgeKey(s.a,s.b,s.assignment)))&&!expected.size)return v;
      continue;
    }
    const {points,edges,assignments}=v.material;
    if(doc.segments.length!==edges.length)continue;
    const step=doc.paper.width/divisions;
    const xy=points.map(([x,y])=>[x*step,y*step]);
    const expected=new Set(edges.map(([a,b],i)=>edgeKey(xy[a],xy[b],assignments[i])));
    if(doc.segments.every(s=>expected.delete(edgeKey(s.a,s.b,s.assignment)))&&!expected.size)return v;
  }
}

export function numberPositionSuffix(model:NumberOrigamiModel){
  const v=numberVariantOf(model);
  const variant=v?.id==='2027-back'?'-整片浅背':v?'-'+v.centers+'格心':'';
  const marking=model.markingDivisions;
  return variant+(marking?(marking===model.divisions?'-整格点':'-局部对半'):'');
}
