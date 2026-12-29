import {RELIEF_HEIGHT,setVoxel,setReliefHeight,type ReliefGrid} from './reliefGrid';

export type ReliefBrush='set'|'add'|'remove'|'erase';
export interface ReliefPoint {x:number;y:number}

export function paintReliefCell(grid:ReliefGrid,x:number,y:number,brush:ReliefBrush,level:number,layer?:number){
  const current=grid.cells[y]?.[x];
  if(current===undefined)return grid;
  if(layer!==undefined)return setVoxel(grid,x,y,layer-1,brush==='add'||brush==='set');
  if(brush==='add')return current===RELIEF_HEIGHT?grid:setVoxel(grid,x,y,current,true);
  if(brush==='remove')return current===0?grid:setVoxel(grid,x,y,current-1,false);
  const value=brush==='erase'?0:level;
  return setReliefHeight(grid,x,y,Math.max(0,Math.min(RELIEF_HEIGHT,value)));
}

/** Paint each crossed cell once. Only consider grid lines on the board,
 * even while the captured pointer is far outside the viewport. */
export function reliefStroke(base:ReliefGrid,brush:ReliefBrush,level:number,start:ReliefPoint,layer?:number){
  const seen=new Set<number>();
  let grid=base,last=start;
  function touch(x:number,y:number){
    x=Math.floor(x);
    y=Math.floor(y);
    if(x<0||y<0||x>=grid.width||y>=grid.height)return;
    const key=y*grid.width+x;
    if(seen.has(key))return;
    seen.add(key);
    grid=paintReliefCell(grid,x,y,brush,level,layer);
  }
  function move(to:ReliefPoint){
    const dx=to.x-last.x,dy=to.y-last.y;
    const cuts=[0,1];
    function split(origin:number,delta:number,size:number){
      if(!delta)return;
      for(let i=0;i<=size;i++){
        const t=(i-origin)/delta;
        if(t>0&&t<1)cuts.push(t);
      }
    }
    split(last.x,dx,grid.width);
    split(last.y,dy,grid.height);
    cuts.sort((a,b)=>a-b);
    for(let i=1;i<cuts.length;i++){
      if(cuts[i]-cuts[i-1]<1e-12)continue;
      const t=(cuts[i]+cuts[i-1])/2;
      touch(last.x+dx*t,last.y+dy*t);
    }
    touch(to.x,to.y);
    last=to;
    return grid;
  }
  touch(start.x,start.y);
  return {base,layer,move,get grid(){return grid}};
}

