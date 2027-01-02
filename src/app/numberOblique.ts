import {validateDoc,type Doc,type Point} from '../core/types';
import {orderNumberFaces} from './numberOrigamiLayers';
import {digitTarget} from './numberOrigamiSearch';
import type {NumberOrigamiModel} from './numberOrigamiPaper';
import {numberPaperMetadata} from './numberOrigamiPaperGuide';
import {checkNet,numberStep,prepareNumberNet,type NumberNet,type PreparedNumberNet} from './numberObliqueNet';
import {numberOverlay,type NumberOverlay} from './numberObliqueOverlay';
import {obliqueShortcutGuide} from './numberOrigamiShortcutGuide';
import {numberBackSurface} from './numberOrigamiBack';

interface RecordData extends NumberNet {
  version:3;
  text:string;
  /** A..T in ascending material-face order within each overlay cell. */
  ranks:string;
}

export interface ObliqueCertificate {
  xy:Point[];
  uv:Point[];
  faces:number[][];
  front:Uint8Array;
  above:Set<number>;
}

// Independently check the selected (or deserialized) layer order. A face
// pair keeps its order across disconnected overlaps. At each projected
// edge, folds must be nested and no straight sheet can run through a bend.
function verifyLayers({faces,front,folds}:PreparedNumberNet,{regions,contacts}:NumberOverlay,
  orders:number[][],rows:string[]){
  const count=faces.length,above=new Set<number>(),visible=new Set<number>();
  let ranks='';
  checkNet(orders.length===regions.length);
  for(const [i,{stack,x,y}] of regions.entries()){
    const pile=orders[i];
    checkNet(pile.length===stack.length&&new Set(pile).size===pile.length);
    for(const face of stack){
      const index=pile.indexOf(face);
      checkNet(index>=0);
      ranks+=String.fromCharCode(65+index);
    }
    const top=pile[0];
    checkNet(!!front[top]===(rows[y][x]==='#'));
    visible.add(top);
    for(let j=1;j<pile.length;j++)for(let k=0;k<j;k++){
      const a=pile[k],b=pile[j];
      checkNet(!above.has(b*count+a));
      above.add(a*count+b);
    }
  }
  for(const {cell,flaps,through} of contacts){
    const partner=new Map<number,number>(),nest:number[]=[];
    for(let i=0;i<flaps.length;i+=2){
      const a=flaps[i],b=flaps[i+1];
      checkNet(!partner.has(a)&&!partner.has(b));
      partner.set(a,b);partner.set(b,a);
    }
    for(const face of orders[cell]){
      const other=partner.get(face);
      if(other===undefined){
        if(through.includes(face))checkNet(!nest.length);
      }else if(above.has(face*count+other))nest.push(other);
      else checkNet(nest.pop()===face);
    }
    checkNet(!nest.length);
  }
  for(const {left,right,segment} of folds){
    const higher=above.has(left*count+right);
    checkNet(higher||above.has(right*count+left));
    const mountain=front[higher?left:right];
    segment.assignment=mountain?'M':'V';
    segment.angle=mountain?-180:180;
  }
  return {above,ranks,visibleFaces:visible.size};
}

function readOrders({regions}:NumberOverlay,ranks:string){
  let offset=0;
  const orders=regions.map(({stack})=>{
    const order:number[]=[];
    for(const face of stack){
      const rank=ranks.charCodeAt(offset++)-65;
      checkNet(rank>=0&&rank<stack.length&&order[rank]===undefined);
      order[rank]=face;
    }
    return order;
  });
  checkNet(offset===ranks.length);
  return orders;
}

const unscale=([x,y]:Point):Point=>[x/numberStep,y/numberStep];

function assemble(raw:string,net:NumberNet,saved?:string){
  const {text,rows}=digitTarget(raw);
  const prepared=prepareNumberNet(net,text),overlay=numberOverlay(prepared);
  const {doc,faces,front,xy,uv,count}=prepared,{regions,map,contacts}=overlay;
  const orders=saved===undefined?
    orderNumberFaces(Int32Array.from(faces,(_,i)=>i),faces.length,front,regions,rows,
      visit=>contacts.every(({flaps,through})=>visit(flaps,through))):
    readOrders(overlay,saved);
  if(typeof orders==='string')return;
  const {above,ranks,visibleFaces}=verifyLayers(prepared,overlay,orders,rows);
  const {side,points,edges}=net;
  const record:RecordData={version:3,text,side,points,edges,ranks,...(net.turns?{turns:net.turns}:{})};
  doc.metadata=numberPaperMetadata(record);
  validateDoc(doc);
  const triangles=Array.from({length:300},(_,i)=>{
    const x=(i>>2)%15,y=Math.floor(i/60);
    return {x,y,d:i%4,depth:0,dark:rows[y][x]==='#'};
  });
  let maxDepth=0;
  const pieces=map.cells.map(({polygon,holes,area},i)=>{
    const {target,stack}=regions[i],depth=stack.length,dark=!!front[orders[i][0]];
    const units=area/(numberStep*numberStep);
    // A sector may contain several depths. Keep its area-weighted mean
    // for legacy consumers and preserve the exact subdivisions for display.
    triangles[target].depth+=4*units*depth;
    maxDepth=Math.max(maxDepth,depth);
    return {polygon:polygon.map(unscale),holes:holes.map(ring=>ring.map(unscale)),depth,dark,area:units};
  });
  const seams:NumberOrigamiModel['surface']['seams']=[];
  for(const {a,b,leftCell:l,rightCell:r} of map.edges){
    if(l>=0&&r>=0&&orders[l][0]!==orders[r][0])seams.push([...unscale(map.vertices[a]),...unscale(map.vertices[b])]);
  }
  const model:NumberOrigamiModel={text,rows,divisions:side,doc,maxDepth,over20:0,visibleFaces,
    back:numberBackSurface(orders,front,undefined,pieces),
    shortcutGuide:obliqueShortcutGuide(prepared,overlay,orders),
    surface:{width:15,height:5,triangles,seams},oblique:{count,regions:pieces}};
  const oblique:ObliqueCertificate={xy,uv,faces,front,above};
  return {model,oblique,layout:undefined};
}

export function generateObliqueNumber(text:string,net:NumberNet){
  return assemble(text,net)?.model;
}

/** Same material and projected vertices, with a particular layer order.
 * Recompute every fold and check the supplied ranks, contacts and colours. */
export function generateObliqueNumberFromRanks(text:string,net:NumberNet,ranks:string){
  checkNet(typeof ranks==='string');
  return assemble(text,net,ranks)?.model;
}

export function readObliqueDesign(doc:Doc){
  const data=doc.metadata?.numberOrigami as RecordData|undefined;
  if(data?.version!==3||typeof data.text!=='string'||!/^[0-9]{4}$/.test(data.text)||typeof data.ranks!=='string'||
    !Number.isInteger(data.side)||!Array.isArray(data.edges)||data.edges.length!==doc.segments.length||data.side*numberStep!==doc.paper.width||
    doc.paper.width!==doc.paper.height)return;
  // Imported metadata can be incomplete, stale or malformed. Fall back to
  // the editor's ordinary solver without reusing an invalid certificate.
  try{return assemble(data.text,data,data.ranks);}catch{return;}
}
