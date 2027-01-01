import {digitTarget,findNumberLayout} from './numberOrigamiSearch';
import {numberDivisionChoices,numberSheetSide} from './numberOrigamiDivisions';
import {generateNumberOrigami} from './numberOrigami';
import {decodeNumberLayout} from './numberOrigamiLayout';
import {assembleNumberOrigami,compactNumberGrid,type NumberOrigamiModel} from './numberOrigamiPaper';
import {generateObliqueNumber} from './numberOblique';
import {unfoldNumberBand} from './numberObliqueBand';
import {withNumberMarking} from './numberOrigamiMarking';
import {improveNumberOrder} from './numberOrigamiPressure';
import data from './numberOrigamiIntegralData.json';
import halves from './numberOrigamiHalves.json';

type Source=['grid',string]|['band',string]|['current']|['pair',number,number];
const recipes=data as unknown as Record<string,Source|undefined>;

/** The middle column is one pleated strip in a single 25 × 25 sheet.
 * Each side has been solved against the same sequence of five bends.
 * Recheck its shared boundary, then solve all four digits together. */
export function joinNumberHalves(left:number,right:number){
  const l=decodeNumberLayout(halves[left]),r=decodeNumberLayout(halves[right]);
  const n=l.side,w=n+1,c=(n-1)/2;
  if(n!==25||r.side!==n)throw Error('数字材料的方纸尺寸不一致。');
  for(let y=0;y<=n;y++){
    const i=w*y+c;
    if(l.vertices[i].join()!==r.vertices[i].join()||l.vertices[i+1].join()!==r.vertices[i+1].join()||
      y<n&&l.centers[n*y+c].join()!==r.centers[n*y+c].join())
      throw Error('两侧数字的中间纸带无法对齐。');
  }
  // The unfolded sheet faces the other way once folded. The leftmost
  // source columns therefore provide the digits at the right of the word.
  const vertices=l.vertices.map((p,i)=>i%w<=c?r.vertices[i]:p);
  const centers=l.centers.map((p,i)=>i%n<=c?r.centers[i]:p);
  return {side:n,vertices,centers,peak:0};
}

/** A local bisection is an instruction on the original grid. Neither the
 * material nor the target changes scale. Never round or move a crease. */
export function markNumberGrid(input:NumberOrigamiModel,precision:number):NumberOrigamiModel{
  return withNumberMarking(compactNumberGrid(input),precision);
}

export function generateIntegralNumber(raw:string,precision?:number):NumberOrigamiModel{
  const {text,rows}=digitTarget(raw);
  const choices=numberDivisionChoices(text,true);
  const key=precision??choices.recommended;
  if(!choices.verified.includes(key))throw Error('该数字在所选等分中没有已验证的整格点或局部对半方案。');
  const side=numberSheetSide(key),rec=recipes[text+'-'+key];
  let m:NumberOrigamiModel|undefined;
  if(rec?.[0]==='grid'||rec?.[0]==='pair'){
    const grid=rec[0]==='grid'?decodeNumberLayout(rec[1]):joinNumberHalves(rec[1],rec[2]);
    const layout=findNumberLayout(rows,grid);
    if(layout&&!layout.mesh.missing&&layout.mesh.regions.length===300)m=assembleNumberOrigami(text,layout);
  }else if(rec?.[0]==='band'){
    m=generateObliqueNumber(text,unfoldNumberBand(rec[1]));
  }else if(rec?.[0]==='current'||(!rec&&key===side*2)){
    m=generateNumberOrigami(text,undefined,undefined,side);
  }
  if(!m||m.divisions!==side||m.text!==text||m.maxDepth>20||m.maxDepth!==choices.depths[key])
    throw Error('整格点方案未通过等分、显色或纸层复核。');
  return markNumberGrid(rec&&rec[0]!=='current'?improveNumberOrder(m):m,key);
}
