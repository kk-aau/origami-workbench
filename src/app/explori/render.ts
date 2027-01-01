import type {Crease22,Line22,Point22,Sketch22} from './protocol';

export const foldNames22=['U','B','M','V','F'] as const;
type Stroke=typeof foldNames22[number]|'tile'|'branch';
export type PreviewLine22={stroke:Stroke;line:Line22};
export const square22={x:.5,y:.5,w:1,h:1};
export const fit22={x:0,y:0,zoom:1};

export function creaseLines22(creases:Crease22[]):PreviewLine22[]{
  return creases.map(([type,...line])=>({stroke:foldNames22[type],line}));
}

const border=(a:number,b:number)=>[0,1].some(edge=>Math.max(Math.abs(a-edge),Math.abs(b-edge))<=1e-12);
export function tileLines22(tiles:Line22[]):PreviewLine22[]{
  return tiles.map(line=>{
    const [x,y,u,v]=line;
    return {stroke:border(x,u)||border(y,v)?'B':'tile',line};
  });
}

export function treeShape22(tree:Sketch22){
  const vertices=new Map(tree.nodes.map(n=>[n.id,{...n,degree:0}]));
  const lines=tree.edges.map(({u,v}):PreviewLine22=>{
    const a=vertices.get(u)!,b=vertices.get(v)!;
    a.degree++;b.degree++;
    return {stroke:'branch',line:[a.x,a.y,b.x,b.y]};
  });
  return {lines,nodes:Array.from(vertices.values()),bounds:bounds22(tree.nodes.map(({x,y})=>[x,y]))};
}

export const segment22=([x,y,u,v]:Line22)=>'M'+x+' '+y+'L'+u+' '+v;

// One path per line style, including in result lists with many small previews.
export function paths22(lines:PreviewLine22[]){
  const paths=new Map<Stroke,string>();
  for(const {stroke,line} of lines)paths.set(stroke,(paths.get(stroke)??'')+segment22(line));
  return paths;
}

export function bounds22(points:Point22[]){
  if(!points.length)return square22;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const [x,y] of points){
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  return {x:left/2+right/2,y:top/2+bottom/2,w:right-left,h:bottom-top};
}

/** Offsets are in screen pixels. The base scale follows the panel on resize. */
export function frame22(bounds:typeof square22,width:number,height:number,camera:typeof fit22){
  const base=Math.min(Math.max(1,width-32)/(bounds.w||1e-9),Math.max(1,height-32)/(bounds.h||1e-9));
  const scale=base*camera.zoom;
  return {scale,x:width/2+camera.x-bounds.x*scale,y:height/2+camera.y-bounds.y*scale};
}

export function zoom22(camera:typeof fit22,factor:number,x=0,y=0){
  const zoom=Math.max(.25,Math.min(64,camera.zoom*factor));
  const ratio=zoom/camera.zoom;
  return {zoom,x:x+(camera.x-x)*ratio,y:y+(camera.y-y)*ratio};
}

export function pick22(lines:PreviewLine22[],x:number,y:number,radius:number){
  let hit=-1;
  for(const [i,{line:[a,b,c,d]}] of lines.entries()){
    const dx=c-a,dy=d-b;
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
    const distance=Math.hypot(x-a-dx*t,y-b-dy*t);
    if(distance<radius){hit=i;radius=distance;}
  }
  return hit;
}
