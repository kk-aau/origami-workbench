/** Geometry for the crop editor's magnifier (ported from ori-studio's cpDetectCropLoupe). */

export type Point={x:number;y:number};
export type Quad={top_left:Point;top_right:Point;bottom_right:Point;bottom_left:Point};
export const QUAD_KEYS=['top_left','top_right','bottom_right','bottom_left'] as const;
type Size={width:number;height:number};

// The rectifier measures pixel centres, including the last pixel at width - 1.
export function frameQuad({width,height}:Size):Quad {
  const x=width-1,y=height-1;
  return {top_left:{x:0,y:0},top_right:{x,y:0},bottom_right:{x,y},bottom_left:{x:0,y}};
}
export function clipCorner({x,y}:Point,{width,height}:Size):Point {
  return {x:Math.max(0,Math.min(x,width-1)),y:Math.max(0,Math.min(y,height-1))};
}
export function validCrop(quad:Quad){
  const corners=QUAD_KEYS.map(key=>quad[key]);
  // Clockwise in screen coordinates. A crossing, concavity or collapsed
  // corner cannot define a finite perspective transform of the whole paper.
  return corners.every((a,i)=>{
    const b=corners[(i+1)%4],c=corners[(i+2)%4];
    return (b.x-a.x)*(c.y-b.y)>(b.y-a.y)*(c.x-b.x);
  });
}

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
  const corners=QUAD_KEYS.map(key=>quad[key]);
  return corners.map((corner,index)=>[corner,corners[(index+1)%corners.length]]);
}

export function drawLoupe(canvas:HTMLCanvasElement,image:HTMLCanvasElement,quad:Quad,center:Point){
  const ratio=window.devicePixelRatio||1;
  canvas.width=LOUPE_SIZE_PX*ratio;canvas.height=LOUPE_SIZE_PX*ratio;
  const context=canvas.getContext('2d');if(!context)return;
  context.setTransform(ratio,0,0,ratio,0,0);
  context.fillStyle='#fff';context.fillRect(0,0,LOUPE_SIZE_PX,LOUPE_SIZE_PX);
  const w=loupeWindow(center,image.width,image.height);
  const rect=loupeImageRect(w,image.width,image.height);
  if(rect){
    context.imageSmoothingEnabled=false;
    context.drawImage(image,rect.sx,rect.sy,rect.sw,rect.sh,rect.dx,rect.dy,rect.dw,rect.dh);
  }
  context.lineWidth=1.5;context.strokeStyle='#2563eb';
  context.beginPath();
  for(const [from,to] of quadEdges(quad)){
    const a=projectToLoupe(from,w),b=projectToLoupe(to,w);
    context.moveTo(a.x,a.y);context.lineTo(b.x,b.y);
  }
  context.stroke();
  const mid=LOUPE_SIZE_PX/2,arm=14,gap=5;
  context.lineWidth=1;context.strokeStyle='rgba(0,0,0,0.75)';
  context.beginPath();
  context.moveTo(mid-arm,mid);context.lineTo(mid-gap,mid);
  context.moveTo(mid+gap,mid);context.lineTo(mid+arm,mid);
  context.moveTo(mid,mid-arm);context.lineTo(mid,mid-gap);
  context.moveTo(mid,mid+gap);context.lineTo(mid,mid+arm);
  context.stroke();
}
