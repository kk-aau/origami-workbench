import type {NumberLayout} from './numberOrigamiSearch';
import type {NumberOrigamiModel} from './numberOrigamiPaper';
import {gridQuality} from './numberOrigamiImprove';
import {generateObliqueNumber} from './numberOblique';
import {joinNumberNet,turnNumberNet} from './numberObliqueNet';
import {cornerPatches} from './numberObliqueCorner';
import {turnPatches} from './numberObliqueTurn';
import {obliquePatches,type ObliquePatch} from './numberObliquePatch';
import {obliqueParts} from './numberObliqueParts';

interface Quality {peak:number;energy:number;length:number}

// A smaller peak always wins. At equal peak compare the area integral
// of squared thickness (fixed mean for the same side), then crease length.
function better(a:Quality,b:Quality){
  if(a.peak!==b.peak)return a.peak<b.peak;
  if(Math.abs(a.energy-b.energy)>1e-7)return a.energy<b.energy;
  return a.length<b.length-1e-7;
}

function measure(model:NumberOrigamiModel):Quality{
  const length=model.doc.segments.reduce((sum,s)=>s.assignment==='B'?sum:
    sum+Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]),0)*model.divisions/model.doc.paper.width;
  const energy=model.oblique!.regions.reduce((sum,r)=>sum+r.area*r.depth**2,0);
  return {peak:model.maxDepth,energy,length};
}

/** Two routes share one exact verifier. A compact common junction can
 * replace a whole layout. Local triangular substitutions can instead be
 * applied to an arbitrary solved grid, including a newly searched one. */
export function chooseObliqueNumber(text:string,side:number,layout?:NumberLayout){
  let best:NumberOrigamiModel|undefined;
  for(const parts of obliqueParts(text,side)){
    const candidate=generateObliqueNumber(text,joinNumberNet(parts));
    if(candidate&&(!best||better(measure(candidate),measure(best))))best=candidate;
  }
  if(!layout)return best;
  const {lattice}=layout;
  const original=gridQuality(layout),{length}=original;
  let limit:Quality=original;
  if(best){
    const quality=measure(best);
    if(better(quality,limit))limit=quality;
    else best=undefined;
  }
  const options=obliquePatches(lattice).map(p=>({...p,length:length+p.lengthDelta}))
    .filter(p=>better(p,limit)).sort((a,b)=>better(a,b)?-1:better(b,a)?1:0);
  let base:ObliquePatch|undefined;
  for(const option of options){
    const model=generateObliqueNumber(text,joinNumberNet(option.net));
    if(!model)continue;
    const score=measure(model);
    if(!better(score,limit))continue;
    best=model;limit=score;base=option;break;
  }
  // A 22.5° bisector may route an additional layer away from a crowded
  // corner. It is worth the extra markings only for a thinner peak, a
  // smaller peak area or a useful spread relative to added crease length.
  // Only disjoint changes are combined. The final, whole sheet is solved
  // again, including exact radical coordinates and all new contacts.
  const parent=base?limit:original;
  const turns=[...turnPatches(lattice,base),...cornerPatches(lattice,base)]
    .filter(p=>p.peak<parent.peak||p.peakAreaDelta< -1e-7||p.energyDelta+2*p.lengthDelta< -1e-7)
    .sort((a,b)=>a.peak-b.peak||a.peakAreaDelta-b.peakAreaDelta||
      (a.energyDelta-b.energyDelta)+2*(a.lengthDelta-b.lengthDelta));
  for(const turn of turns){
    const score={peak:turn.peak,energy:parent.energy+turn.energyDelta,length:parent.length+turn.lengthDelta};
    if(!better(score,limit))continue;
    const model=generateObliqueNumber(text,turnNumberNet(turn.net));
    if(model&&better(measure(model),limit))return model;
  }
  return best;
}
