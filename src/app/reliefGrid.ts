import type {Point} from '../core/types';

/** Cells hold the upper envelope. In a hollow column each set bit of gaps
 * is an absent voxel below that envelope. The topmost bit is never missing. */
export interface ReliefGrid {width:number;height:number;cells:number[][];gaps?:number[][]}
export interface ReliefTop {x:number;y:number;points:Point[];z?:number}
export const RELIEF_SIZE=64;
export const RELIEF_HEIGHT=32;

function dimensions(width:number,height:number){
  if (![width,height].every(n=>Number.isInteger(n)&&n>=1&&n<=RELIEF_SIZE))
    throw new Error(`底板的行数和列数都应在 1 至 ${RELIEF_SIZE} 之间。`);
}

export function hasVoxel(grid:ReliefGrid,x:number,y:number,z:number):boolean{
  return Number.isInteger(z)&&z>=0&&z<(grid.cells[y]?.[x]??0)&&!((grid.gaps?.[y]?.[x]??0)&(1<<z));
}
export function readReliefGrid(cells:unknown,gaps?:unknown):ReliefGrid{
  if (!Array.isArray(cells)||!Array.isArray(cells[0])) throw new Error('缺少高度矩阵。');
  const width=cells[0].length,height=cells.length;
  dimensions(width,height);
  const rows=Array.from(cells,(row,y)=>{
    if (!Array.isArray(row)||row.length!==width) throw new Error(`第 ${y+1} 行与底板宽度不符。`);
    return Array.from(row,(n,x)=>{
      if (!Number.isInteger(n)||n<0||n>RELIEF_HEIGHT) throw new Error(`第 ${y+1} 行第 ${x+1} 列应填写 0 至 ${RELIEF_HEIGHT} 的整数层高。`);
      return n as number;
    });
  });
  if(gaps==null)return {width,height,cells:rows};
  if(!Array.isArray(gaps)||gaps.length!==height)throw Error('缺层数据与底板高度不一致。');
  const missing=Array.from(gaps,(row,y)=>{
    if(!Array.isArray(row)||row.length!==width)throw Error('缺层数据与底板宽度不一致。');
    return Array.from(row,(bits,x)=>{
      if(!Number.isInteger(bits)||bits<0||bits>=2**Math.max(0,rows[y][x]-1))throw Error('存在超出该列高度的缺层数据。');
      return bits as number;
    });
  });
  return missing.some(row=>row.some(Boolean))?{width,height,cells:rows,gaps:missing}:{width,height,cells:rows};
}

export function resizeReliefGrid(grid:ReliefGrid|undefined,width:number,height:number):ReliefGrid{
  dimensions(width,height);
  const cells=Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>grid?.cells[y]?.[x]??0));
  if(!grid?.gaps)return {width,height,cells};
  return readReliefGrid(cells,cells.map((row,y)=>row.map((_,x)=>grid.gaps?.[y]?.[x]??0)));
}
export function emptyReliefGrid(width=6,height=6){return resizeReliefGrid(undefined,width,height)}

export function setReliefHeight(grid:ReliefGrid,x:number,y:number,value:number):ReliefGrid{
  if (!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=grid.width||y>=grid.height) return grid;
  if (!Number.isInteger(value)||value<0||value>RELIEF_HEIGHT) throw new Error(`每格高度应在 0 至 ${RELIEF_HEIGHT} 层之间。`);
  if (grid.cells[y][x]===value&&!grid.gaps?.[y][x]) return grid;
  const cells=grid.cells.slice();
  cells[y]=cells[y].slice();
  cells[y][x]=value;
  if(grid.gaps?.[y][x]){
    const gaps=grid.gaps.slice();
    gaps[y]=gaps[y].slice();gaps[y][x]=0;
    return gaps.some(row=>row.some(Boolean))?{...grid,cells,gaps}:{width:grid.width,height:grid.height,cells};
  }
  return {...grid,cells};
}

/** Single-voxel edits never force material into the cells underneath. */
export function setVoxel(grid:ReliefGrid,x:number,y:number,z:number,occupy:boolean):ReliefGrid{
  if(![x,y,z].every(Number.isInteger)||x<0||x>=grid.width||y<0||y>=grid.height||z<0||z>=RELIEF_HEIGHT)
    throw Error('该位置超出底板或可用层数。');
  if(hasVoxel(grid,x,y,z)===occupy)return grid;
  const full=(2**grid.cells[y][x]-1)>>>0;
  const mask=(full&~(grid.gaps?.[y][x]??0))^(1<<z);
  const height=32-Math.clz32(mask);
  const absent=(2**height-1)-(mask>>>0);
  const changed=setReliefHeight(grid,x,y,height);
  if(!absent)return changed;
  const gaps=changed.gaps?.slice()??Array.from({length:grid.height},()=>Array<number>(grid.width).fill(0));
  gaps[y]=gaps[y].slice();gaps[y][x]=absent;
  return {...changed,gaps};
}

export function reliefStats(grid:ReliefGrid){
  let max=0,count=0,filled=0;
  for (const row of grid.cells) for (const n of row) {
    max=Math.max(n,max);
    count+=n;
    if(n>0) filled++;
  }
  if(grid.gaps)for(const row of grid.gaps)for(const mask of row){
    for(let bits=mask;bits;bits&=bits-1)count--;
  }
  return {max,count,filled};
}

export function reliefSample(id:'stair'|'pyramid'|'ring'|'single'|'overhang'|'car'|'pair'){
  if(id==='overhang')return setVoxel(readReliefGrid([[0,0,0],[0,2,0],[0,0,0]]),2,1,1,true);
  if(id==='car')return readReliefGrid(['00000000','00100100','02333220','02333220','02333220','00100100','00000000'].map(s=>s.split('').map(Number)));
  if(id==='pair')return readReliefGrid([[0,0,0,0,0],[0,0,0,0,0],[0,0,1,1,0],[0,0,0,0,0]]);
  if(id==='stair') return readReliefGrid([[0,0,0,0,0],[0,1,2,3,0],[0,1,2,3,0],[0,0,0,0,0]]);
  if(id==='single') return readReliefGrid([[0,0,0,0,0],[0,0,1,0,0],[0,1,1,1,0],[0,0,1,0,0],[0,0,0,0,0]]);
  return readReliefGrid(Array.from({length:5},(_,y)=>Array.from({length:5},(_,x)=>{
    const d=Math.max(Math.abs(2-x),Math.abs(2-y));
    return id==='pyramid'?3-d:d===2?2:0;
  })));
}
