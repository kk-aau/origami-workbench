import type {DiagramPDFRect} from './diagramPDFLayout';
import {projectDiagramSpatialPoint} from './diagramSpatialCamera';
import type {DiagramSpatialPose} from './diagramSpatialPose';
import {validateSimulationView,type SimulationPose} from '../engine/simPose';

export type DiagramGalleryPlace='cover'|'result';
/** Position and width as fractions of the whole page. Height follows the artwork. */
export interface DiagramGalleryPlacement {x:number;y:number;width:number}
export interface DiagramGalleryBox {index:number;place:DiagramGalleryPlace;box:DiagramPDFRect;captionHeight?:number}
export interface DiagramGalleryView {
  stepId:string;
  angle?:GalleryAngle;
  caption:string;
  cover:boolean;
  result:boolean;
  layout?:Partial<Record<DiagramGalleryPlace,DiagramGalleryPlacement>>;
  side:'front'|'back';
  rotation:number;
  drawingRotation:number;
  mirrorX?:boolean;
  mirrorY?:boolean;
  camera?:DiagramSpatialPose['camera'];
  simulationView?:SimulationPose['view'];
}
export const galleryAngles={saved:'当前视角',opposite:'背面',left:'左斜视',right:'右斜视',custom:'自选视角'} as const;
export type GalleryAngle=keyof typeof galleryAngles;

export function validateGalleryViews(value:unknown):void {
  if(value===undefined)return;
  if(!Array.isArray(value))throw Error('成品图列表无效。');
  for(const item of value){
    if(!item||typeof item.stepId!=='string'||!item.stepId||typeof item.caption!=='string'||item.caption.length>100||
       typeof item.cover!=='boolean'||typeof item.result!=='boolean'||item.angle!==undefined&&!Object.hasOwn(galleryAngles,item.angle)||!['front','back'].includes(item.side)||
       ![item.rotation,item.drawingRotation].every(a=>Number.isFinite(a)&&a>=0&&a<360))throw Error('成品图来源、视角或图注无效。');
    if(item.camera!==undefined)projectDiagramSpatialPoint([0,0,0],item.camera);
    if(item.simulationView!==undefined)validateSimulationView(item.simulationView);
    if([item.mirrorX,item.mirrorY].some(value=>value!==undefined&&typeof value!=='boolean'))throw Error('成品图的镜像设置无效。');
    if(item.angle==='custom'&&(item.camera===undefined)===(item.simulationView===undefined))throw Error('自选视角需要一份空间或曲面相机数据。');
    if(item.layout!==undefined){
      if(!item.layout||typeof item.layout!=='object'||Array.isArray(item.layout))throw Error('成品图布局无效。');
      for(const [place,value] of Object.entries(item.layout)){
        if(place!=='cover'&&place!=='result'||!value||typeof value!=='object')throw Error('成品图布局无效。');
        const {x,y,width}=value as DiagramGalleryPlacement;
        if(![x,y,width].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||width<=0)throw Error('成品图位置或大小超出页面范围。');
      }
    }
  }
}
