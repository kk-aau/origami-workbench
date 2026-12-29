import type {MazeGrid,MazeEdge} from './mazeGrid';
import {setMazeWall} from './mazeGrid';

export interface MazePoint {x:number;y:number}

// Leave a small neutral zone at junctions so jitter doesn't paint side branches.
export function mazeHit({width,height}:MazeGrid,{x,y}:MazePoint):MazeEdge|null {
  const i=Math.round(x),j=Math.round(y);
  const dx=Math.abs(x-i),dy=Math.abs(y-j);
  if(Math.min(dx,dy)>.22||Math.max(dx,dy)<.23)return null;
  if(dx>dy)return x>=0&&x<width&&j>=0&&j<=height?{row:j*2,column:Math.floor(x)}:null;
  return y>=0&&y<height&&i>=0&&i<=width?{row:Math.floor(y)*2+1,column:i}:null;
}

export interface MazeStroke {
  grid:MazeGrid;
  wall:boolean|undefined;
  last:MazePoint;
}

export function extendMazeStroke(stroke:MazeStroke,to:MazePoint) {
  const {last}=stroke,dx=to.x-last.x,dy=to.y-last.y;
  // Restrict sampling to the board even when capture takes us far off screen.
  let start=0,end=1;
  stroke.last=to;
  for(const [p,d,size] of [[last.x,dx,stroke.grid.width],[last.y,dy,stroke.grid.height]]){
    if(!d){
      if(p<-.5||p>size+.5)return;
      continue;
    }
    const a=(-.5-p)/d,b=(size+.5-p)/d;
    start=Math.max(start,Math.min(a,b));
    end=Math.min(end,Math.max(a,b));
  }
  if(start>end)return;
  const count=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))*(end-start)*6));
  for(let n=0;n<=count;n++){
    const t=start+(end-start)*n/count;
    const edge=mazeHit(stroke.grid,{x:last.x+dx*t,y:last.y+dy*t});
    if(!edge)continue;
    stroke.wall??=stroke.grid.rows[edge.row][edge.column]==='x';
    stroke.grid=setMazeWall(stroke.grid,edge,stroke.wall);
  }
}

