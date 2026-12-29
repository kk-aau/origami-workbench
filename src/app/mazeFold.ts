import type {Doc, Point, Segment} from '../core/types';
import {readMazeGrid,type MazeGrid} from './mazeGrid';

function validate({width:w,height:h,rows}: MazeGrid,channel:number,paperWidth:number) {
  const parsed=readMazeGrid(rows);
  if(parsed.width!==w||parsed.height!==h) throw new Error('迷宫网格尺寸与编码不一致');
  if (!Number.isFinite(channel)||channel<1) throw new Error('通道宽度与墙高之比至少为 1');
  if (!Number.isFinite(paperWidth)||paperWidth<=0) throw new Error('纸宽必须为正数');
}

// Clockwise from north. Each bit indicates a raised ridge into the neighbouring tile.
function junctionMask(rows:string[],x:number,y:number) {
  return (rows[2*y-1]?.[x]==='|' ? 1:0) | (rows[2*y][x]==='-' ? 2:0)
    | (rows[2*y+1]?.[x]==='|' ? 4:0) | (rows[2*y][x-1]==='-' ? 8:0);
}

// Demaine, Demaine & Ku, Folding Any Orthogonal Maze, fig. 2.
// Coordinates use half a wall height. ±4 denotes the variable edge of a tile.
// The central 4x4 square and the diagonal tips at ±3 do not stretch.
type Line = [angle:number,x:number,y:number,u:number,v:number];
function tile(mask:number,lock:boolean,lecture:boolean):Line[] {
  const lines:Line[]=[];
  let turns=0;
  while (![0,2,10,12,13,15].includes(mask)) {
    mask=(mask>>1)|((mask&1)<<3);
    turns++;
  }
  function path(angle:number,...coords:number[]) {
    for(let i=0;i<coords.length;i+=2){
      for(let j=0;j<turns;j++) [coords[i],coords[i+1]]=[-coords[i+1],coords[i]];
      if(i) lines.push([angle,coords[i-2],coords[i-1],coords[i],coords[i+1]]);
    }
  }
  const M=-180,V=180,m=-90,v=90;
  for(const s of [-1,1]){
    const a=2*s,b=4*s;
    switch(mask){
      case 0:
        for(const t of [-1,1]){
          path(M,b,2*t,a,2*t);
          if(lock){
            path(V,b,t,s,t,s,4*t);
            path(M,3*s,t,a,0);
            path(M,a,2*t,s,t);
            path(V,3*s,t,a,2*t);
          }else{
            path(V,a,2*t,s,2*t);
            path(V,b,t,a,t);
            path(M,a,t,s,t);
          }
        }
        if(lock){
          path(M,a,-4,a,-1);
          path(V,a,-1,a,0);
          path(M,a,2,a,4);
          path(V,a,-2,s,-2);
          path(V,s,-1,-s,1);
        }else{
          path(M,-1,a,1,a);
          path(V,-1,s,1,s);
          path(M,a,-4,a,4);
          path(V,s,-4,s,4);
        }
        break;
      case 2: // east endpoint
        path(M,-4,a,-2,a,-2,b);
        path(M,-2,a,0,0);
        path(V,-2,a,-1,3*s);
        path(M,-1,3*s,1,s);
        path(V,1,s,2,0);
        path(V,-4,s,1,s,1,b);
        path(m,0,s,0,a);
        path(v,0,a,1,a);
        path(m,1,a,2,a);
        path(v,2,a,4,a);
        break;
      case 10: // east-west
        path(M,a,-4,a,4);
        path(V,s,-4,s,4);
        path(v,-4,a,-2,a);
        path(m,-2,a,-1,a);
        path(v,-1,a,1,a);
        path(m,1,a,2,a);
        path(v,2,a,4,a);
        path(M,b,0,a,0);
        path(V,a,0,s,0);
        break;
      case 13: // T opening to the east
        // MIT Lecture 05, pp. 9–10: a pair of crossing valleys inside
        // the T, with the continuous mountain spine one unit to the east.
        if(lecture){
          path(V,1,s,4,s);
          path(V,-1,s,1,-s);
          path(V,-1,s,0,a,1,s);
        }else{
          path(V,-1,s,4,s);
        }
        path(M,-2,a,4,a);
        path(v,-4,a,-2,a,-2,b);
        path(M,-2,0,-1,s);
        path(V,-2,a,-1,s);
        path(lecture ? M : V,0,s,0,a);
        path(M,0,a,0,b);
        path(m,2,s,2,a);
        path(v,2,a,2,b);
        break;
      case 15:
        path(v,-4,a,0,a);
        path(m,0,a,2,a);
        path(v,2,a,4,a);
        path(v,a,-4,a,-2);
        path(v,a,4,a,2);
        path(V,-2,a,2,-a);
        break;
    }
  }
  switch(mask){
    case 0:
      if(lock){
        path(M,-1,-2,1,-2);
        path(M,-2,0,2,0);
      }
      break;
    case 2:
      path(V,-1,-4,-1,4);
      path(v,0,-1,0,1);
      path(M,2,-4,2,4);
      path(M,0,0,4,0);
      break;
    case 10:
      path(M,-1,0,1,0);
      break;
    case 12: // south-west elbow
      path(M,-2,-4,-2,2);
      path(v,-2,2,-2,4);
      path(V,-1,-4,-1,-1,0,-1,1,-2,2,-1,1,0,0,-1);
      path(V,1,-4,1,-2);
      path(V,2,-1,4,-1);
      path(V,1,-3,3,-1);
      path(V,1,0,1,1,4,1);
      path(M,2,-4,2,-1);
      path(M,1,-2,4,-2);
      path(v,-4,-2,-2,-2);
      path(m,-2,-2,-1,-2);
      path(v,-1,-2,0,-2);
      path(m,0,-2,0,2);
      path(M,0,2,0,4);
      path(M,-4,0,0,0);
      path(m,0,0,2,0);
      path(v,2,0,2,1);
      path(m,2,1,2,2);
      path(v,2,2,2,4);
      path(v,-4,2,0,2);
      path(M,0,2,4,2);
      path(V,-2,2,0,0);
      path(V,-1,-1,-2,0,-1,1);
      path(M,-1,1,0,2);
      path(V,0,2,1,1);
      path(M,1,1,3,-1);
      path(M,-1,-1,1,-3);
      break;
    case 13:
      path(v,-2,-2,-2,2);
      if(lecture) path(M,1,-1,1,1); else path(V,-1,-1,-1,1);
      path(M,0,-1,0,1);
      path(v,2,-1,2,1);
      path(M,-4,0,-2,0);
      break;
    case 15:
      path(M,-2,-2,-2,2);
      path(M,0,-4,0,4);
      path(M,-4,0,-2,0);
      path(V,-2,0,0,0);
      path(M,0,0,4,0);
      break;
  }
  return split(lines);
}

// Split once per orientation, before scaling. Only the local template needs
// pairwise checks, so the total cost remains linear in grid size.
function split(lines:Line[]):Line[]{
  const result:Line[]=[];
  for(const [angle,x,y,u,v] of lines){
    const dx=u-x,dy=v-y;
    const cuts=new Set([0,1]);
    for(const [,a,b,c,d] of lines){
      const det=dx*(d-b)-dy*(c-a);
      if(!det) continue;
      const t=((a-x)*(d-b)-(b-y)*(c-a))/det;
      const s=((a-x)*dy-(b-y)*dx)/det;
      if(t>0&&t<1&&s>=0&&s<=1) cuts.add(t);
    }
    let start=0;
    for(const end of [...cuts].sort((a,b)=>a-b)){
      if(end>start) result.push([angle,x+dx*start,y+dy*start,x+dx*end,y+dy*end]);
      start=end;
    }
  }
  return result;
}

export function mazeFold(grid:MazeGrid,channel:number,lock0:boolean,paperWidth=300,lecture=false):Doc{
  validate(grid,channel,paperWidth);
  const {width,height,rows}=grid;
  const radius=2+channel;
  const unit=paperWidth/(width+1)/2/radius;
  const paper={width:paperWidth,height:paperWidth*(height+1)/(width+1)};
  if(!Number.isFinite(paper.height)||unit<=Number.EPSILON*Math.max(paper.width,paper.height)) throw new Error('纸张尺寸或通道比例超出数值范围');
  const segments:Segment[]=[];
  const cache=new Map<number,Line[]>();
  function add(angle:number,a:Point,b:Point){
    if(a[0]===b[0]&&a[1]===b[1]) return; // At channel 1 the diagonal tips reach the tile boundary.
    segments.push({id:'maze-'+segments.length,a,b,assignment:angle<0?'M':angle>0?'V':'B',angle:angle||null});
  }
  function axis(i:number,offset:number,count:number,length:number){
    if(Math.abs(offset)===4 || (channel===1&&Math.abs(offset)===3)){
      const edge=i+(offset>0?1:0);
      return edge===count ? length : edge*length/count;
    }
    return ((2*i+1)*radius+offset)*unit;
  }
  for(let y=0;y<=height;y++) for(let x=0;x<=width;x++){
    const point=(a:number,b:number):Point=>[
      axis(x,a,width+1,paper.width),axis(y,b,height+1,paper.height)
    ];
    const mask=junctionMask(rows,x,y);
    if(!cache.has(mask)) cache.set(mask,tile(mask,lock0,lecture));
    for(const [angle,a,b,c,d] of cache.get(mask)!) add(angle,point(a,b),point(c,d));
    // Exterior sides always meet floor pleats at ±1 and ±2.
    let prev=-4;
    for(const next of [-2,-1,1,2,4]){
      if(!x) add(0,point(-4,prev),point(-4,next));
      if(x===width) add(0,point(4,prev),point(4,next));
      if(!y) add(0,point(prev,-4),point(next,-4));
      if(y===height) add(0,point(prev,4),point(next,4));
      prev=next;
    }
  }
  return {schemaVersion:2,name:'迷宫折纸',paper,segments};
}
