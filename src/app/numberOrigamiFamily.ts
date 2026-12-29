import type {Doc} from '../core/types';
import {generateObliqueNumberFromRanks} from './numberOblique';
import type {NumberNet} from './numberObliqueNet';
import {unpackNumberLayout} from './numberOrigamiLayout';
import {digitMesh} from './numberOrigamiLayers';
import {assembleNumberOrigami,type NumberOrigamiModel} from './numberOrigamiPaper';
import {openNumberDesign} from './numberOrigamiWorkspace';
import families from './numberOrigamiFamilyIndex.json';
import data from './numberOrigamiFamilyData.json';

type Family=typeof families[number];
type RecordData={ranks:string;deltas:number[][]}&Partial<Omit<NumberNet,'side'>>;
const records=data as unknown as Record<string,RecordData>;

function check(value:unknown):asserts value{
  if(!value)throw Error('同图异序的层序证书与原设计不符。');
}

// 每组共用一张原纸。方格沿用首个字形的已收录布局，斜折只存一份精确网格。
// A 表示顶层。其他状态只记录相对首份证书变化的材料序号及新层号。
function restore(family:Family,index:number):NumberOrigamiModel{
  const {id,side,states}=family,text=states[index];
  const {ranks,deltas,points,edges,turns}=records[id];
  const codes=Array.from(ranks,c=>c.charCodeAt(0)-65);
  check(deltas.length===states.length-1);
  if(index){
    const delta=deltas[index-1];
    check(delta.length>0&&delta.length%2===0);
    for(let i=0;i<delta.length;i+=2){
      const k=delta[i],value=delta[i+1];
      check(Number.isInteger(k)&&k>=0&&k<codes.length&&(!i||k>delta[i-2]));
      codes[k]=value;
    }
  }
  check(codes.every(rank=>Number.isInteger(rank)&&rank>=0&&rank<family.peak));
  if(points&&edges){
    const net=structuredClone({side,points,edges,turns});
    const model=generateObliqueNumberFromRanks(text,net,codes.map(v=>String.fromCharCode(65+v)).join(''));
    check(model&&model.maxDepth===family.peak);
    return model;
  }
  const lattice=unpackNumberLayout(states[0],side),mesh=digitMesh(lattice);
  check(mesh&&!mesh.missing&&mesh.regions.length===300&&mesh.peak===family.peak&&codes.length===4*side*side);
  const orders=mesh.regions.map(({stack})=>stack.slice().sort((a,b)=>codes[a]-codes[b]));
  check(orders.every(stack=>stack.every((t,i)=>codes[t]===i)));
  return assembleNumberOrigami(text,{lattice,mesh,orders});
}

export function generateNumberFamily(id:string,text:string):NumberOrigamiModel{
  const family=families.find(f=>f.id===id);
  if(!family||!family.states.includes(text))throw Error('这组同图异序设计不包含所选数字。');
  const index=family.states.indexOf(text);
  const model=restore(family,index);
  if(index){
    const original=restore(family,0).doc;
    check(JSON.stringify(original.segments)===JSON.stringify(model.doc.segments)&&
      JSON.stringify(original.flatFold)===JSON.stringify(model.doc.flatFold));
  }
  return model;
}

// 先按工作区规则验折线、显色与起始面，再比较完整材料映射和层号。
// 同一个数字可能属于不同组，单凭字形、等分或工程名都不能认定来源。
export function identifyNumberFamily(doc:Doc):string|undefined{
  let model:NumberOrigamiModel;
  try{model=openNumberDesign(doc);}catch{return;}
  const actual=doc.metadata?.numberOrigami as Record<string,unknown>;
  for(const family of families){
    if(family.side!==model.divisions||!family.states.includes(model.text))continue;
    const expected=generateNumberFamily(family.id,model.text).doc.metadata!.numberOrigami as Record<string,unknown>;
    if(Object.keys(expected).every(k=>JSON.stringify(expected[k])===JSON.stringify(actual[k])))return family.id;
  }
}
