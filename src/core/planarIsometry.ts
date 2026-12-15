import type {Point} from './types';

/** A rigid 2D registration through all named corners. Keep the origin local
 * when applying it: large translations should not reintroduce shear or scale.
 * Callers must separately check material identity and the fit residual. */
export function fitPlanarIsometry(source:Point[],target:Point[],indices:number[],parity:number):((p:Point)=>Point)|null {
  if(!indices.length||Math.abs(parity)!==1)return null;
  let u=0,v=0,x=0,y=0;
  for(const i of indices){u+=source[i][0];v+=source[i][1];x+=target[i][0];y+=target[i][1];}
  u/=indices.length;v/=indices.length;x/=indices.length;y/=indices.length;
  let dot=0,cross=0;
  for(const i of indices){
    const a=source[i][0]-u,b=parity*(source[i][1]-v),c=target[i][0]-x,d=target[i][1]-y;
    dot+=a*c+b*d;cross+=a*d-b*c;
  }
  const norm=Math.hypot(dot,cross);
  if(!(norm>0)||!Number.isFinite(norm))return null;
  const cosine=dot/norm,sine=cross/norm;
  return ([a,b])=>[x+(a-u)*cosine-parity*(b-v)*sine,y+(a-u)*sine+parity*(b-v)*cosine];
}

/** A view translation cannot enlarge the uncertainty of a source CP. */
export function materialArithmeticBudget(cp:Point[],epsilon:number){
  let scale=1;
  for(const [x,y] of cp)scale=Math.max(scale,Math.abs(x),Math.abs(y));
  const unit=Number.EPSILON*scale;
  // fitFlatContacts reserves 128 such units for its prediction envelopes.
  return {unit,limit:Math.min(epsilon/1000,32*128*unit)};
}
