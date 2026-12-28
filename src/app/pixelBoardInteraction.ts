import type {PixelBoardModel} from './pixelBoard';
import type {PixelBoardAtlas} from './pixelBoardData';

export type BoardView='layout'|'spots'|'trace'|'depth';
export type Point=readonly [number,number];
export type Trace={source:Point;target:Point;paper:Point[];projected:Point[]};

export function boardPattern(style:'motif'|'checker'|'blank'):string[]{
  return Array.from({length:16},(_,j)=>Array.from({length:16},(_,i)=>{
    const x=Math.abs(i-7.5),y=Math.abs(j-7.5),a=Math.min(x,y),b=Math.max(x,y);
    const motif=b===7.5&&a>=4.5||b===6.5&&a===4.5||a+b===6||a+b===5&&a<=1.5||
      a===b&&a<=3.5||b<=1.5&&a===.5||a===.5&&b>=5.5;
    return (style==='checker'?(i+j)%2===0:style==='motif'&&motif)?'1':'0';
  }).join(''));
}
export const boardCell=(i:number)=>String.fromCharCode(65+i%16)+((i>>4)+1);
export const rotations=(i:number)=>{
  const j=i%16*16+15-(i>>4);
  return [i,j,255-i,255-j];
};
export function brushLine(rows:string[],first:number,last:number,ink:boolean,linked:boolean){
  const next=rows.slice(),dx=last%16-first%16,dy=(last>>4)-(first>>4),size=Math.max(1,Math.abs(dx),Math.abs(dy));
  for(let step=0;step<=size;step++){
    const index=16*Math.round((first>>4)+dy*step/size)+Math.round(first%16+dx*step/size);
    for(const cell of linked?rotations(index):[index]){
      const x=cell%16,y=cell>>4;
      next[y]=next[y].slice(0,x)+(ink?'1':'0')+next[y].slice(x+1);
    }
  }
  return next;
}
export function inside(poly:readonly Point[],[x,y]:Point){
  let inFace=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[j],[c,d]=poly[i];
    if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))inFace=!inFace;
  }
  return inFace;
}
export function centroid(poly:readonly Point[]){
  return poly.reduce<Point>((s,p)=>[s[0]+p[0]/poly.length,s[1]+p[1]/poly.length],[0,0]);
}
export const location=([x,y]:Point)=>'('+Math.round(x*100)/100+', '+Math.round(y*100)/100+')';
export const polyPath=(p:readonly Point[])=>'M'+p.map(q=>q[0]+' '+q[1]).join('L')+'Z';
export const rotate=([x,y]:Point,turns:number):Point=>turns===1?[-y,x]:turns===2?[-x,-y]:turns===3?[y,-x]:[x,y];

export function pointIndex(atlas:PixelBoardAtlas){
  return new Map(atlas.verts.map((v,i)=>[key(v[0],v[1]),i]));
}
const key=(x:number,y:number)=>Math.round(x*1e6)+','+Math.round(y*1e6);
export function tracePaper(model:PixelBoardModel,points:Map<string,number>,point:Point):Trace[]{
  const {atlas,vertices}=model;
  const r=atlas.n/2;
  if(Math.max(Math.abs(point[0]),Math.abs(point[1]))>r)return [];
  const px=Math.min(point[0],r-1e-7),py=Math.min(point[1],r-1e-7);
  // A ray test on material faces. Each face maps isometrically to its
  // folded polygon. Moving tips are looked up again after rotating.
  const face=atlas.faces.find(f=>{
    let hit=false;
    for(let i=0,j=f.length-1;i<f.length;j=i++){
      const [a,b]=vertices[f[j]],[c,d]=vertices[f[i]];
      if((b>py)!==(d>py)&&px<a+(c-a)*(py-b)/(d-b))hit=!hit;
    }
    return hit;
  });
  if(!face)return [];
  const [[x0,y0],[x1,y1]]=face.map(i=>vertices[i]);
  for(let k=2;k<face.length;k++){
    const [x2,y2]=vertices[face[k]],det=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);
    if(Math.abs(det)<1e-9)continue;
    const dx=point[0]-x0,dy=point[1]-y0;
    const t=(dx*(y2-y0)-dy*(x2-x0))/det,v=((x1-x0)*dy-(y1-y0)*dx)/det;
    return [0,1,2,3].map(turns=>{
      const paper=face.map(id=>rotate([vertices[id][0],vertices[id][1]],turns));
      const projected=paper.map<Point>(([x,y])=>{
        const [, ,a,b]=vertices[points.get(key(x,y))!];return [a,b];
      });
      const [[a,b],[c,d]]=projected,[e,f]=projected[k];
      return {paper,projected,source:rotate(point,turns),target:[a+t*(c-a)+v*(e-a),b+t*(d-b)+v*(f-b)]};
    });
  }
  return [];
}
export function projectedPosition(svg:SVGSVGElement,clientX:number,clientY:number):Point{
  const inverse=svg.getScreenCTM()?.inverse();
  if(!inverse)return [Infinity,Infinity];
  const q=new DOMPoint(clientX,clientY).matrixTransform(inverse);return [q.x,q.y];
}
