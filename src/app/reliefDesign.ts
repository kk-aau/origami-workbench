import {emptyReliefGrid,readReliefGrid,reliefSample,reliefStats,type ReliefGrid} from './reliefGrid';
import type {ReliefView} from './reliefProjection';
import type {Construction,VoxelMethod} from './voxelPlan';

export interface ReliefDesign {
  grid:ReliefGrid;
  paperWidth:number;
  forceTerrain:boolean;
  strategy?:VoxelMethod;
  extended:boolean;
  tint:boolean;
  color:string;
}
export const reliefView=():ReliefView=>({yaw:36,pitch:35});
export const methodNames={naive:'逐块凸出',pleat:'共用褶带',side:'共用侧面'} as const;
export const constructionNames={...methodNames,block:'整块凸出',supported:'回折纸墙支撑'} as const;
export function newRelief(blank=false):ReliefDesign{
  return {grid:blank?emptyReliefGrid():reliefSample('stair'),paperWidth:300,forceTerrain:false,
    extended:false,tint:true,color:'#7ddac3'};
}
export function reliefTitle(grid:ReliefGrid,strategy?:Construction){
  const method=strategy??(grid.gaps?'side':undefined);
  return '立方体凸出-'+grid.width+'×'+grid.height+'-'+reliefStats(grid).max+'层'+(method?'-'+constructionNames[method]:'');
}

export function reliefDesignFile(design:ReliefDesign,view:ReliefView){
  // Keep the file independent of the order in which the author chose
  // a strategy, a colour and the view. Opening and saving is byte-stable.
  const {grid,paperWidth,forceTerrain,extended,tint,color,strategy}=design;
  return JSON.stringify({format:'origami-relief',version:grid.gaps||strategy?2:1,
    cells:grid.cells,gaps:grid.gaps,paperWidth,forceTerrain,extended,tint,color,strategy,
    view:{yaw:view.yaw,pitch:view.pitch}},null,2);
}
export function readReliefDesign(text:string):{design:ReliefDesign;view:ReliefView}{
  let src;
  try{src=JSON.parse(text.replace(/^\uFEFF/,''));}
  catch{throw Error('设计文件不是有效的 JSON。');}
  if(src?.format!=='origami-relief'||![1,2].includes(src.version))throw Error('请选择受支持的立方体凸出设计（.relief.json）。');
  const grid=readReliefGrid(src.cells,src.gaps);
  const {paperWidth,forceTerrain,strategy,extended,tint,color,view}=src;
  if((src.version===1&&(src.gaps!==undefined||strategy!==undefined))||
    (src.version===2&&(!grid.gaps&&!strategy||forceTerrain))||
    (strategy!==undefined&&!['naive','pleat','side'].includes(strategy)))
    throw Error('设计版本、层数据和折法不匹配。');
  if(!Number.isFinite(paperWidth)||paperWidth<1||paperWidth>5000)throw Error('纸宽应在 1 到 5000 毫米之间。');
  if([forceTerrain,extended,tint].some(v=>typeof v!=='boolean')||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))
    throw Error('折法或配色设置无效。');
  if(!Number.isFinite(view?.pitch)||Math.abs(view.pitch)>90||!Number.isFinite(view?.yaw)||Math.abs(view.yaw)>360)
    throw Error('观察角度无效。');
  return {design:{grid,paperWidth,forceTerrain,...(strategy?{strategy}:{}),extended,tint,color},view:{yaw:view.yaw,pitch:view.pitch}};
}
