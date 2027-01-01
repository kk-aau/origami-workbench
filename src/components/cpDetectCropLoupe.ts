/** Geometry for the crop editor's magnifier (ported from ori-studio's cpDetectCropLoupe). */

export type Point={x:number;y:number};
export type Quad={top_left:Point;top_right:Point;bottom_right:Point;bottom_left:Point};

export const LOUPE_SIZE_PX = 148;
export const LOUPE_GAP_PX = 22;

export interface LoupeWindow { x:number; y:number; span:number; scale:number; }

export function loupeSpan(imageWidth:number, imageHeight:number):number {
  const longest=Math.max(imageWidth,imageHeight,1);
  return Math.min(96,Math.max(32,longest/24));
}
export function loupeWindow(center:Point,imageWidth:number,imageHeight:number):LoupeWindow {
  const span=loupeSpan(imageWidth,imageHeight);
  return {x:center.x-span/2,y:center.y-span/2,span,scale:LOUPE_SIZE_PX/span};
}
export function projectToLoupe(point:Point,window_:LoupeWindow):Point {
  return {x:(point.x-window_.x)*window_.scale,y:(point.y-window_.y)*window_.scale};
}
export function loupeImageRect(window_:LoupeWindow,imageWidth:number,imageHeight:number){
  const sx=Math.max(window_.x,0), sy=Math.max(window_.y,0);
  const ex=Math.min(window_.x+window_.span,imageWidth), ey=Math.min(window_.y+window_.span,imageHeight);
  if(ex<=sx||ey<=sy)return null;
  return {sx,sy,sw:ex-sx,sh:ey-sy,dx:(sx-window_.x)*window_.scale,dy:(sy-window_.y)*window_.scale,dw:(ex-sx)*window_.scale,dh:(ey-sy)*window_.scale};
}
function placeAlong(at:number,extent:number,size:number,preferred:number,gap:number):number {
  const other=preferred>0?-gap-size:gap;
  for(const offset of [preferred,other]) if(at+offset>=0&&at+offset+size<=extent)return offset;
  const lowest=-at, highest=extent-size-at;
  if(highest<lowest)return lowest;
  return Math.min(Math.max(preferred,lowest),highest);
}
export function loupeOffset(handle:Point,pane:{width:number;height:number},size=LOUPE_SIZE_PX,gap=LOUPE_GAP_PX){
  return{ x:placeAlong(handle.x,pane.width,size,gap,gap), y:placeAlong(handle.y,pane.height,size,-gap-size,gap) };
}
export function quadEdges(quad:Quad):[Point,Point][] {
  const corners=[quad.top_left,quad.top_right,quad.bottom_right,quad.bottom_left];
  return corners.map((corner,index)=>[corner,corners[(index+1)%corners.length]]);
}
