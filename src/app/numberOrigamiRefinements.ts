import type {NumberOrigamiModel} from './numberOrigamiPaper';
import {assembleNumberOrigami} from './numberOrigamiPaper';
import {decodeNumberLayout} from './numberOrigamiLayout';
import {findNumberLayout} from './numberOrigamiSearch';
import {chooseObliqueNumber} from './numberObliqueChoice';
import {generateObliqueNumber} from './numberOblique';
import {type NumberJunction,unfoldNumberBand} from './numberObliqueBand';
import {checkNet,type NumberNet} from './numberObliqueNet';
import {radicalValue} from './numberObliqueRadical';
import {applyFanToNet,fanBase,type NumberFan} from './numberOrigamiFan';
import {reflowNet,remapNumberFan} from './numberReflow';
import data from './numberOrigamiRefinements.json';

// The book stores material geometry only. A uniform grid may be refined
// locally, a band may use another interior with the same boundary, and a
// free-edge fan carries exact surd coefficients for non-grid vertices.
export type NumberRefinement =
  | ['grid'|'patch',string]
  | ['band',string,number]
  | ['fan',NumberFan]
  | ['net',string,string,NumberNet['turns']?];

const book=data as unknown as {junctions:NumberJunction[];layouts:Record<string,NumberRefinement>};
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_~';

function unpackNet(side:number,points:string,edges:string,turns?:NumberNet['turns']):NumberNet{
  // Four half-grid units per vertex, two six-bit digits per index. The
  // final character represents coordinate 32, and is never an index digit.
  checkNet(points.length%4===0&&edges.length%4===0);
  const net:NumberNet={side,points:[],edges:[]};
  const digit=(s:string,i:number,max=64)=>{
    const v=alphabet.indexOf(s[i]);
    checkNet(v>=0&&v<=max);
    return v;
  };
  for(let i=0;i<points.length;i+=4){
    net.points.push([digit(points,i)/2,digit(points,i+1)/2,digit(points,i+2)/2,digit(points,i+3)/2]);
  }
  const index=(i:number)=>digit(edges,i,63)*64+digit(edges,i+1,63);
  for(let i=0;i<edges.length;i+=4)net.edges.push([index(i),index(i+2)]);
  if(turns){
    net.turns=structuredClone(turns);
    for(const [i,p] of net.turns){
      checkNet(net.points[i]);
      net.points[i]=p.map(radicalValue) as NumberNet['points'][number];
    }
  }
  return net;
}

export function solveNumberRefinement(text:string,rows:string[],side:number,peak:number,ordinary?:()=>NumberOrigamiModel,reflow?:string):NumberOrigamiModel{
  const record=book.layouts[text+'-'+side+(ordinary?'-angle':'')];
  let model:NumberOrigamiModel|undefined;
  checkNet(record);
  if(record[0]==='fan'){
    checkNet(ordinary);
    // A changed junction can renumber the entire mesh. Resolve all old
    // material and image coordinates before using the fan edge indices.
    const old=fanBase(ordinary()),net=reflow?reflowNet(old,reflow):old;
    const fan=reflow?remapNumberFan(old,net,record[1]):record[1];
    model=generateObliqueNumber(text,applyFanToNet(net,fan));
  }else if(record[0]==='band'){
    const junction=book.junctions[record[2]];
    checkNet(junction);
    model=generateObliqueNumber(text,unfoldNumberBand(record[1],junction));
  }else if(record[0]==='net'){
    model=generateObliqueNumber(text,unpackNet(side,record[1],record[2],record[3]));
  }else{
    const grid=decodeNumberLayout(record[1]);
    const layout=findNumberLayout(rows,grid);
    if(layout&&!layout.mesh.missing&&layout.mesh.regions.length===300){
      model=record[0]==='patch'?chooseObliqueNumber(text,side,layout):assembleNumberOrigami(text,layout);
    }
  }
  if(!model||model.divisions!==side||model.maxDepth!==peak||peak>20||model.rows.join()!==rows.join())
    throw Error(text+' 的 '+side+' 等分方案未通过整纸层序、显色或厚度复核。');
  return model;
}
