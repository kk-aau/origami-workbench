/** Even rows are horizontal unit edges, odd rows vertical ones.
 * Width/height count the cells, so a 6 by 5 blank has 7 by 6 junctions. */
export interface MazeGrid {width:number;height:number;rows:string[]}
export interface MazeEdge {row:number;column:number}
export const MAZE_MAX_SIDE=128;
export const MAZE_MAX_NODES=4096;

export function checkMazeSize(width:number,height:number){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<0||height<0||width>MAZE_MAX_SIDE||height>MAZE_MAX_SIDE)
    throw Error('迷宫的行列数须为 0 至 '+MAZE_MAX_SIDE+' 的整数。');
  if((width+1)*(height+1)>MAZE_MAX_NODES)throw Error('迷宫超过 '+MAZE_MAX_NODES+' 个交点，请减少行列数或分行输入。');
}

export function emptyMazeGrid(width:number,height:number):MazeGrid{
  checkMazeSize(width,height);
  return {width,height,rows:Array.from({length:2*height+1},(_,i)=>'x'.repeat(width+(i%2)))};
}

export function readMazeGrid(rows:string[]):MazeGrid{
  if(!Array.isArray(rows)||rows.length%2!==1||typeof rows[0]!=='string')throw Error('迷宫应从一行横边开始和结束。');
  const width=rows[0].length,height=(rows.length-1)/2;
  checkMazeSize(width,height);
  for(let i=0;i<rows.length;i++){
    const line=rows[i];
    if(typeof line!=='string'||line.length!==width+i%2||(i%2?/[^x|]/:/[^x-]/).test(line))
      throw Error('迷宫编码第 '+(i+1)+' 行的长度或墙线方向有误。');
  }
  return {width,height,rows:rows.slice()};
}

export function setMazeWall(grid:MazeGrid,{row,column}:MazeEdge,wall:boolean):MazeGrid{
  const line=grid.rows[row];
  if(!line||!Number.isInteger(row)||!Number.isInteger(column)||column<0||column>=line.length)return grid;
  const value=wall?(row%2?'|':'-'):'x';
  if(line[column]===value)return grid;
  const rows=grid.rows.slice();
  rows[row]=line.slice(0,column)+value+line.slice(column+1);
  return {...grid,rows};
}

/** By default, resize from the far end. A shift anchors the opposite corner. */
export function resizeMazeGrid(grid:MazeGrid,width:number,height:number,shiftX=0,shiftY=0):MazeGrid{
  const next=emptyMazeGrid(width,height);
  if(!Number.isInteger(shiftX)||!Number.isInteger(shiftY))throw Error('网格移动量须为整数。');
  next.rows=next.rows.map((line,row)=>{
    const old=grid.rows[row-2*shiftY];
    if(!old)return line;
    const start=Math.max(0,shiftX),end=Math.min(line.length,shiftX+old.length);
    return end>start?line.slice(0,start)+old.slice(start-shiftX,end-shiftX)+line.slice(end):line;
  });
  return next;
}

/** Carve an acyclic spanning tree of the passages and keep the perimeter
 * intact. The result is ordinary editable wall data, never a random recipe. */
export function randomMazeGrid(width:number,height:number,random=Math.random):MazeGrid{
  checkMazeSize(width,height);
  if(!width||!height)throw Error('随机迷宫至少需要 1 行 1 列。');
  const lines=Array.from({length:height*2+1},(_,i)=>
    Array<string>(width+i%2).fill(i%2?'|':'-'));
  const seen=new Uint8Array(width*height),stack=[0];
  seen[0]=1;
  while(stack.length){
    const pos=stack[stack.length-1],x=pos%width,y=Math.floor(pos/width);
    const options:number[]=[];
    if(x>0&&!seen[pos-1])options.push(pos-1);
    if(x+1<width&&!seen[pos+1])options.push(pos+1);
    if(y>0&&!seen[pos-width])options.push(pos-width);
    if(y+1<height&&!seen[pos+width])options.push(pos+width);
    if(!options.length){stack.pop();continue;}
    const other=options[Math.floor(random()*options.length)];
    const xx=other%width,yy=Math.floor(other/width);
    lines[y===yy?2*y+1:2*Math.max(y,yy)][Math.max(x,xx)]='x';
    stack.push(other);seen[other]=1;
  }
  return {width,height,rows:lines.map(r=>r.join(''))};
}
