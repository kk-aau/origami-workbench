import type {PreparedOrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/types';
import {OrigamiModel,simulationNormalization} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/model';
import {registerDiagramPositions} from '../app/diagramAnimationRegistration';
import type {SimulationStepAnimation} from './simStepAnimation';
import {validateSimulationStepDynamicMotion} from './simStepDynamic';

type V=[number,number,number];
const point=(p:ArrayLike<number>,i:number):V=>[p[3*i],p[3*i+1],p[3*i+2]];
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(v:V):V=>{const n=Math.hypot(...v);return [v[0]/n,v[1]/n,v[2]/n];};

type Rays={guideRay:V;tipRay:V;sideRay:V};

export const insideReverseContactProgress=0.5;

function closedSpineRays(p:number):Rays {
  // Both base panels remain coincident. The opposing auxiliary hinges are
  // the same spatial ray A. Each side crease H on a wing is 45° from A and T.
  const beforeContact=p<insideReverseContactProgress;
  const t=beforeContact?p/insideReverseContactProgress:(1-p)/(1-insideReverseContactProgress);
  const angle=Math.PI/2*t*t*(3-2*t);
  const c=p===insideReverseContactProgress?0:Math.cos(angle),s=Math.sin(angle);
  const guideRay:V=[0,0,1],sideRay:V=[Math.SQRT1_2*c,Math.SQRT1_2*s,Math.SQRT1_2];
  // Solving H·T = 1/√2 in the symmetry plane gives two branches. They
  // meet at c=0 (T=A); from there each wing closes as a two-layer flap.
  const tipRay:V=beforeContact?[2*c/(1+c*c),0,(1-c*c)/(1+c*c)]:guideRay;
  return {guideRay,tipRay,sideRay};
}

function openingSpineRays(p:number):Rays {
  const turn=Math.PI/2*p*p*(3-2*p);
  const opening=Math.PI/5*Math.sin(Math.PI*p);
  const guideRay:V=[0,Math.sin(opening),Math.cos(opening)];
  const tipRay:V=[Math.cos(turn),0,Math.sin(turn)];
  const sideRay:V=[Math.SQRT1_2,0,Math.SQRT1_2];
  if(p>0&&p<1){
    const cosine=dot(tipRay,guideRay),bisectorWeight=Math.SQRT1_2/(1+cosine);
    const normal=unit(cross(guideRay,tipRay)),normalWeight=Math.sqrt(cosine/(1+cosine));
    for(let k=0;k<3;k++)sideRay[k]=bisectorWeight*(guideRay[k]+tipRay[k])+normalWeight*normal[k];
  }
  return {guideRay,tipRay,sideRay};
}

/** Each material sector is spanned by two unit rays. Keep their included
 * angles exactly at 90 or 45 degrees while the tip turns between the wings. */
export function planInsideReverse(prepared:PreparedOrigamiModel,animation:SimulationStepAnimation){
  if(!animation.temporaryCreases?.length||animation.timings?.length)return;
  const edges=prepared.edgesVertices,closed=animation.insideReverseSpine==='closed';
  // The two mirrored sheets need the same material coordinate at contact.
  // Rounding the flat CP to GPU positions first distorts the 45° sector rays.
  const rest=closed?prepared.fold.vertices_coords.flat():new OrigamiModel(prepared).originalPositions;
  const scale=closed?simulationNormalization(prepared.originalPositions).scale:1;
  const tip=animation.ranges.find(r=>Math.abs(r.fromAngle)===180&&r.toAngle===-r.fromAngle);
  if(!tip)return;
  const pivot=edges[tip.edge].find(v=>animation.temporaryCreases!.some(e=>edges[e].includes(v)));
  if(pivot===undefined)return;
  const stem=prepared.creaseParams.find(c=>edges[c.edge].includes(pivot)&&animation.ranges.some(
    r=>r.edge===c.edge&&r.fromAngle===tip.fromAngle&&r.toAngle===tip.fromAngle));
  if(!stem)return;
  const o=point(rest,pivot),tipVertex=edges[tip.edge].find(v=>v!==pivot)!;
  const axis=unit(sub(point(rest,tipVertex),o));
  const material=Array.from({length:prepared.vertexCount},(_,i)=>{
    const d=sub(point(rest,i),o);
    return {x:dot(axis,d)/scale,z:(d[2]*axis[0]-d[0]*axis[2])/scale};
  });
  // The closed form applies only if every triangle fits wholly within one
  // of the six sectors. A different seed or an interrupted hinge on a more
  // complex sheet remains the general planner's responsibility.
  function singleSector(vertices:number[]){
    const points=vertices.map(v=>material[v]);
    const side=Math.sign(points.reduce((sum,p)=>sum+p.z,0));
    const x=points.reduce((sum,p)=>sum+p.x,0),y=points.reduce((sum,p)=>sum+p.z*side,0);
    return points.every(p=>{
      const v=p.z*side,tol=2e-7;
      return v>=-tol&&(x<=0?p.x<=tol:x<=y?p.x>=-tol&&p.x<=v+tol:p.x>=v-tol);
    });
  }
  if(!prepared.facesVertices.every(singleSector)||!singleSector(animation.fixedVertices))return;
  const wanted=material.map((_,i)=>point(animation.initialPositions,i));
  // Two adjacent rays span each sector. These material coordinates stay
  // constant for all poses, including vertices on their common hinges.
  const weights=material.map(({x,z})=>{
    const forward=Math.max(0,x),across=Math.abs(z);
    return {back:Math.min(x,0),side:Math.sign(z),guide:Math.max(0,across-forward),
      hinge:Math.SQRT2*Math.min(forward,across),tip:Math.max(0,forward-across)};
  });

  const rays=closed?closedSpineRays:openingSpineRays;
  function pose(p:number,openingSign:number){
    const {guideRay,tipRay,sideRay}=rays(p);
    const positions=weights.flatMap(w=>[
      w.back+w.hinge*sideRay[0]+w.tip*tipRay[0],
      w.side*openingSign*(w.guide*guideRay[1]+w.hinge*sideRay[1]),
      w.guide*guideRay[2]+w.hinge*sideRay[2]+w.tip*tipRay[2],
    ]);
    return registerDiagramPositions(positions,wanted,animation.fixedVertices,'内翻折的材料基准与操作前纸面不一致。');
  }
  if(pose(0,1).some((n,i)=>Math.abs(n-animation.initialPositions[i])>2e-7))return;
  const trial=pose(closed ? insideReverseContactProgress/2 : .5,1);
  const normal=(f:number):V=>{
    const [a,b,c]=prepared.facesVertices[f].map(v=>point(trial,v));
    return unit(cross(sub(b,a),sub(c,a)));
  };
  // A stationary 180° hinge gives no signed side for the opening. Use
  // one of the authored moving side folds, which has the old spine's sign.
  const side=closed?prepared.creaseParams.find(c=>animation.ranges.some(
    r=>r.edge===c.edge&&r.fromAngle===0&&r.toAngle===tip.fromAngle)):stem;
  if(!side)return;
  const [a,b]=edges[side.edge].map(v=>point(trial,v));
  const openingSign=Math.sign(dot(cross(normal(side.face1),unit(sub(b,a))),normal(side.face2)))*Math.sign(tip.fromAngle);
  if(!openingSign)return;
  // The locked branch rotates stacked panels through a full right angle in
  // half a step. Sample it more densely for the player's linear interpolation.
  const intervals=closed?192:96;
  const keyframes=Array.from({length:intervals+1},(_,i)=>{
    const progress=i/intervals;
    return {progress,positions:i===0?[...animation.initialPositions]:pose(progress,openingSign)};
  });
  const recording=validateSimulationStepDynamicMotion(prepared,animation,{version:1,method:'dynamic',keyframes});
  return recording.endAngleError<.01?recording:undefined;
}
