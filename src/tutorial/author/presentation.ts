// Only explicitly placed nodes are stored. Missing positions use the deterministic grid.
export interface Placement {x:number;y:number;collapsed?:boolean}
export interface CanvasLayout {nodes:Record<string,Placement>;viewport?:{x:number;y:number;zoom:number}}
export interface Presentation {version:1;main:CanvasLayout;steps:Record<string,CanvasLayout>}
export const emptyPresentation=():Presentation=>({version:1,main:{nodes:{}},steps:{}});
export const defaultPlacement=(ordinal:number):Placement=>({x:64+(ordinal%4)*272,y:64+Math.floor(ordinal/4)*152});
const reserved=new Set(['__proto__','prototype','constructor']);
function record(v:unknown):v is Record<string,unknown>{
  return !!v&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
}
function fields(v:unknown,keys:string[],path:string):asserts v is Record<string,unknown>{
  if(!record(v)||Object.keys(v).some(k=>!keys.includes(k)))throw Error('布局字段无效 '+path);
}
function xy(v:Record<string,unknown>,path:string){
  if(!Number.isFinite(v.x)||!Number.isFinite(v.y))throw Error('布局坐标无效 '+path);
}
export function validatePresentation(v:unknown):asserts v is Presentation{
  fields(v,['version','main','steps'],'presentation');
  if(v.version!==1||!record(v.steps)||Object.keys(v.steps).length>500)throw Error('未知或超限的画布布局');
  let count=0;
  function canvas(c:unknown,path:string){
    fields(c,['nodes','viewport'],path);
    if(!record(c.nodes))throw Error('布局缺少节点表 '+path);
    for(const [key,p] of Object.entries(c.nodes)){
      if(!key||reserved.has(key)||++count>10000)throw Error('布局节点无效或超限');
      fields(p,['x','y','collapsed'],path);xy(p,path);
      if(p.collapsed!==undefined&&typeof p.collapsed!=='boolean')throw Error('折叠状态无效');
    }
    if(c.viewport!==undefined){
      fields(c.viewport,['x','y','zoom'],path);xy(c.viewport,path);
      if(typeof c.viewport.zoom!=='number'||!Number.isFinite(c.viewport.zoom)||c.viewport.zoom<=0)throw Error('画布缩放无效');
    }
  }
  canvas(v.main,'main');
  for(const [step,c] of Object.entries(v.steps)){if(!step||reserved.has(step))throw Error('布局步骤 ID 无效');canvas(c,step);}
}
export function isAutomatic(p:Presentation){return !p.main.viewport&&!Object.keys(p.main.nodes).length&&!Object.keys(p.steps).length;}

