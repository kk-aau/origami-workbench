import assert from 'node:assert/strict';
import {fanBase,type NumberFan} from '../../src/app/numberOrigamiFan';
import type {NumberOrigamiModel} from '../../src/app/numberOrigamiPaper';
import type {NumberNet} from '../../src/app/numberObliqueNet';
import type {TurnPoint} from '../../src/app/numberObliqueRadical';

/** Encode a local turn as a change of material edges. Match in both
 * coordinate systems, so a point with a changed projection is replaced. */
export function fanRecipe(model:NumberOrigamiModel,next:NumberNet):NumberFan{
  const base=fanBase(model);
  assert.equal(base.side,next.side);
  const turns=new Map(next.turns);
  assert.ok(turns.size);
  const ref=new Map(base.points.map((p,i)=>[p.join(),i]));
  const pins:TurnPoint[]=[];
  const ids=next.points.map((p,i)=>{
    const prev=ref.get(p.join()),radical=turns.get(i);
    if(!radical&&prev!==undefined)return prev;
    pins.push(radical??p.map(v=>[2*v,0]) as TurnPoint);
    return base.points.length+pins.length-1;
  });
  const edgeKey=(a:number,b:number)=>[Math.min(a,b),Math.max(a,b)].join();
  const old=new Map(base.edges.map(([a,b],i)=>[edgeKey(a,b),i]));
  const add:NumberNet['edges']=[];
  for(const [i,j] of next.edges){
    const a=ids[i],b=ids[j];
    if(!old.delete(edgeKey(a,b)))add.push([a,b]);
  }
  return [[...old.values()],pins,add];
}
