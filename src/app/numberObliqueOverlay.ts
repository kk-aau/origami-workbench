import type {Point} from '../core/types';
import {modelExactArrangement,type ExactModelArrangement} from './modelExactArrangement';
import {checkNet,numberStep,type PreparedNumberNet} from './numberObliqueNet';
import {radicalScale} from './numberObliqueRadical';

const corners:Point[]=[[0,0],[1,0],[1,1],[0,1]];
function overlay(net:PreparedNumberNet){
  // Append a virtual colour mask for the overlay only. Its edges are never
  // material creases and these faces never enter the layer solver.
  const vertices=net.uv.slice(),faces=net.faces.slice();
  for(let y=0;y<5;y++)for(let x=0;x<15;x++){
    const start=vertices.length;
    for(const [u,v] of corners)vertices.push([(x+u)*numberStep,(y+v)*numberStep]);
    vertices.push([(x+.5)*numberStep,(y+.5)*numberStep]);
    for(let d=0;d<4;d++)faces.push([start+d,start+(d+1)%4,start+4]);
  }
  return modelExactArrangement({geometry:{status:'ready',message:'',vertices,faces},layers:{status:'unknown',message:''},warnings:[]});
}

// Each projected fold covers a whole number of atomic edges. An edge's
// supporting line alone is insufficient when creases are collinear but
// disjoint. Test both endpoints with the exact homogeneous coordinates.
function projectedFolds({uv,folds,faces,radical}:PreparedNumberNet,map:ExactModelArrangement){
  const scale=radical?radicalScale:1;
  const bits=BigInt(map.binaryExponent+Math.log2(scale));
  const integer=(x:number)=>BigInt(x*scale);
  const points=map.exactVertices.map(([x,y,w])=>bits>=0n?[x<<bits,y<<bits,w]:[x,y,w<<(-bits)]);
  const incident=Array.from({length:faces.length},()=>[] as number[]);
  const covers=folds.map(({a,b,left,right},i)=>{
    incident[left].push(i);
    const [x,y]=uv[a].map(integer),[u,v]=uv[b].map(integer);
    const dx=u-x,dy=v-y,squared=dx*dx+dy*dy;
    return (id:number)=>{
      const [px,py,w]=points[id],r=px-x*w,t=py-y*w;
      if(dx*t!==dy*r)return false;
      const dot=r*dx+t*dy;
      return dot>=0n&&dot<=w*squared;
    };
  });
  return {incident,covers};
}

export interface NumberContact {
  cell:number;
  flaps:number[];
  through:number[];
  /** One net.folds index per flap pair, on this atomic projected edge. */
  indices?:number[];
  vertices?:[number,number];
}

export function numberOverlay(net:PreparedNumberNet,traceFolds=false){
  const map=overlay(net),count=net.faces.length;
  const regions=map.cells.map(({faces})=>{
    const target=faces[faces.length-1]-count,stack=faces.slice(0,-1);
    // Every positive-area region, including all slivers, must be covered by
    // exactly one mask triangle and at least one real sheet, on both colours.
    checkNet(target>=0&&target<300&&stack.length>0&&stack.length<=20&&stack[stack.length-1]<count);
    return {x:(target>>2)%15,y:Math.floor(target/60),target,stack};
  });
  const {incident,covers}=projectedFolds(net,map);
  const contacts:NumberContact[]=[],covered=new Uint8Array(net.folds.length);
  for(const {a,b,leftCell,rightCell,ringOwners} of map.edges){
    const sides=[leftCell,rightCell];
    const ending:number[][]=[[],[]];
    const indices:number[][]|undefined=traceFolds?[[],[]]:undefined;
    for(const ring of ringOwners){
      const face=map.rings[ring].face;
      if(face>=count)continue;
      for(const i of incident[face]){
        if(!covers[i](a)||!covers[i](b))continue;
        const {left,right}=net.folds[i];
        const side=regions[leftCell]?.stack.includes(left)?0:1;
        const pile=regions[sides[side]]?.stack;
        checkNet(pile?.includes(left)&&pile.includes(right));
        ending[side].push(left,right);
        indices?.[side].push(i);
        covered[i]=1;
      }
    }
    if(!ending[0].length&&!ending[1].length)continue;
    const through=leftCell<0||rightCell<0?[]:regions[leftCell].stack.filter(f=>regions[rightCell].stack.includes(f));
    for(const side of [0,1])if(ending[side].length){
      const contact:NumberContact={cell:sides[side],flaps:ending[side],through};
      if(indices){contact.indices=indices[side];contact.vertices=[a,b];}
      contacts.push(contact);
    }
  }
  checkNet(!covered.includes(0));
  return {map,regions,contacts};
}
export type NumberOverlay=ReturnType<typeof numberOverlay>;
