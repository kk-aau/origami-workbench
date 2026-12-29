import type {Point} from '../core/types';
import {generateObliqueNumber} from './numberOblique';
import type {NumberNet} from './numberObliqueNet';
import {obliqueParts} from './numberObliqueParts';
import type {ShortcutRecipe} from './numberOrigamiDivisions';
import {decodeNumberLayout,unpackNumberLayout} from './numberOrigamiLayout';
import {assembleNumberOrigami,type NumberOrigamiModel} from './numberOrigamiPaper';
import {findNumberLayout} from './numberOrigamiSearch';
import geometry from './numberOrigamiShortcutGeometry.json';

type StartingGeometry=string|Pick<NumberNet,'points'|'edges'>;
const individual=geometry as unknown as Record<string,StartingGeometry|undefined>;

// Reflect both the material and its projection. Grid centres are stored
// by the top-left corner of their target cell, hence the one-cell offset.
function reflectGrid(source:Point[],width:number,mask:number,offset:number){
  if(!mask)return source;
  return source.map((_,i):Point=>{
    const x=i%width,y=Math.floor(i/width);
    const [u,v]=source[(mask&1?width-1-x:x)+width*(mask&2?width-1-y:y)];
    return [mask&1?15-offset-u:u,mask&2?5-offset-v:v];
  });
}

export function solveNumberShortcut(text:string,rows:string[],recipe:ShortcutRecipe,depth:number):NumberOrigamiModel{
  const [side,,kind]=recipe;
  const material=kind==='s'?text:String(recipe[3]).padStart(4,'0'),mask=recipe[4]??0;
  const local=kind==='s'?individual[text+'-'+side]:undefined;
  let model:NumberOrigamiModel|undefined;
  if(kind==='g'||typeof local==='string'){
    const grid=typeof local==='string'?decodeNumberLayout(local):unpackNumberLayout(material,side);
    const layout=findNumberLayout(rows,{
      side:grid.side,peak:0,
      vertices:reflectGrid(grid.vertices,side+1,mask,0),
      centers:reflectGrid(grid.centers,side,mask,1),
    });
    if(layout&&!layout.mesh.missing&&layout.mesh.regions.length===300)model=assembleNumberOrigami(text,layout);
  }else{
    // obliqueParts decodes a fresh copy. Never reflect a shared record.
    const net=local?{side,...structuredClone(local)}:kind==='b'?obliqueParts(material,side)[0]:undefined;
    if(net){
      for(const point of net.points){
        if(mask&1){point[0]=side-point[0];point[2]=15-point[2];}
        if(mask&2){point[1]=side-point[1];point[3]=5-point[3];}
      }
      model=generateObliqueNumber(text,net);
    }
  }
  if(!model||model.divisions!==side||model.maxDepth!==depth||model.maxDepth>20||model.surface.triangles.length!==300)
    throw Error(text+' 的 '+side+' 等分优化布局未通过显色或层厚复核。');
  return model;
}
