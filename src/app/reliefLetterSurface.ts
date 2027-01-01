import {setPrecision,union} from 'polyclip-ts';
import type {Point} from '../core/types';
import {scanPanels} from './reliefLetterSweep';

type V=[number,number,number];
const rectangle=(w:number,h:number):Point[]=>[[0,0],[w,0],[w,h],[0,h]];

/** Require coverage of the actual footprint, not just the four extreme points.
 * Intersecting strokes share one top face at the crossing, so only the
 * boundary of their union is required to have a vertical wall. */
export function verifyLetterSurface(vertices:V[],faces:number[][],outline:Point[][],
  base:{width:number;height:number},wall:number){
  const eps=1e-7;
  const roof:number[][]=[],ground:Point[][]=[],sides:V[][]=[];
  const project=(f:number[])=>f.map((i):Point=>[vertices[i][0],vertices[i][1]]);
  for(const f of faces){
    if(f.every(i=>Math.abs(vertices[i][2]-wall)<=eps))roof.push(f);
    else if(f.every(i=>Math.abs(vertices[i][2])<=eps))ground.push(project(f));
    else sides.push(f.map(i=>vertices[i]));
  }
  function compare(actual:Point[][],target:Point[][],label:string,exact=true){
    let missing=0,excess=0,covered=0;
    scanPanels(actual,target,eps,(area,p,q)=>{
      if(!p&&q)missing+=area;
      if(p&&!q)excess+=area;
      if(p&&q)covered+=area;
    });
    if(!covered||missing>0||(exact&&excess>0))throw Error('浮雕字'+label+'没有完整覆盖目标。');
    return covered;
  }
  const high=roof.map(project);
  const roofArea=compare(high,outline,'顶面');
  compare([...ground,...high],[rectangle(base.width,base.height)],'底板');
  let contour;
  setPrecision(1e-10);
  try{contour=union([outline[0]],...outline.slice(1).map(p=>[p]));}
  finally{setPrecision();}
  let walls=0;
  for(const polygon of contour)for(const ring of polygon)for(let i=1;i<ring.length;i++){
    const [x,y]=ring[i-1],[u,v]=ring[i];
    const length=Math.hypot(u-x,v-y);
    if(length<eps)continue;
    const dx=(u-x)/length,dy=(v-y)/length;
    const panels=sides.filter(p=>p.every(([a,b])=>Math.abs((a-x)*dy-(b-y)*dx)<eps));
    const local=panels.map(p=>p.map(([a,b,z]):Point=>[(a-x)*dx+(b-y)*dy,z]));
    compare(local,[rectangle(length,wall)],'侧壁',false);
    walls++;
  }
  if(!walls)throw Error('浮雕字缺少侧壁。');
  return {roof,roofArea,walls};
}
