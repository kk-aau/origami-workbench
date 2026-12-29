import type {Doc,Point} from '../core/types';
import {hasVoxel,RELIEF_HEIGHT,type ReliefGrid} from './reliefGrid';
import type {VoxelStep} from './voxelPlan';

type Root={x:number;y:number;z:number;side:1|-1};
const seam=({x,side}:Root)=>side===1?x:x+1;

// Prefix counts along Z give the number of occupied pairs divided by a
// vertical plane through a grid seam, up to and including each layer.
function crossingCounts(grid:ReliefGrid){
  const {width,height}=grid;
  const counts=Array.from({length:width+1},()=>new Uint32Array(RELIEF_HEIGHT));
  for(let i=1;i<width;i++)for(let z=0;z<RELIEF_HEIGHT;z++){
    if(z)counts[i][z]=counts[i][z-1];
    for(let y=0;y<height;y++)if(hasVoxel(grid,i-1,y,z)&&hasVoxel(grid,i,y,z))counts[i][z]++;
  }
  return counts;
}

function walls(roots:Root[]){
  const heights=new Map<number,number>();
  for(const root of roots){
    const i=seam(root);
    heights.set(i,Math.max(root.z,heights.get(i)??0));
  }
  return Array.from(heights,([i,z])=>({i,z})).sort((a,b)=>a.i-b.i);
}

export function supportConflicts(grid:ReliefGrid,roots:Root[]){
  const counts=crossingCounts(grid);
  return walls(roots).reduce((sum,{i,z})=>sum+counts[i][z],0);
}

// A component touching the base anywhere needs no extra sheet. For each
// other component prefer low exposed +/- X faces. A higher overhang can
// provide an unobstructed seam even when the bottom layer is boxed in.
export function floatingRoots(grid:ReliefGrid):Root[]{
  if(!grid.gaps)return [];
  const {width,height}=grid;
  const id=(x:number,y:number,z:number)=>(z*height+y)*width+x;
  const visited=new Uint8Array(width*height*RELIEF_HEIGHT);
  const groups:Root[][]=[];
  const demand=new Uint32Array(width+1);
  for(let z=0;z<RELIEF_HEIGHT;z++)for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(!hasVoxel(grid,x,y,z)||visited[id(x,y,z)])continue;
    const queue=[{x,y,z}],options:Root[]=[];
    visited[id(x,y,z)]=1;
    function visit(a:number,b:number,c:number){
      if(!hasVoxel(grid,a,b,c))return;
      const k=id(a,b,c);
      if(visited[k])return;
      visited[k]=1;
      queue.push({x:a,y:b,z:c});
    }
    for(const p of queue){
      const {x:a,y:b,z:c}=p;
      visit(a-1,b,c);visit(a+1,b,c);visit(a,b-1,c);visit(a,b+1,c);visit(a,b,c-1);visit(a,b,c+1);
      if(z)for(const side of [1,-1] as const){
        if(!hasVoxel(grid,a-side,b,c))options.push({...p,side});
      }
    }
    if(options.length){
      groups.push(options);
      for(const i of new Set(options.map(seam)))demand[i]++;
    }
  }
  if(!groups.length)return [];
  // A wall extends along the entire sheet. Prefer a seam that does not
  // divide a run of occupied cells, then reuse it across rows and heights.
  const crossings=crossingCounts(grid);
  const used=new Set<number>();
  return groups.map(options=>{
    const root=options.reduce((a,b)=>{
      const i=seam(a),j=seam(b);
      const diff=crossings[i][a.z]-crossings[j][b.z]||a.z-b.z||
        Number(used.has(j))-Number(used.has(i))||demand[j]-demand[i];
      return diff>0?b:a;
    });
    used.add(seam(root));
    return root;
  });
}

// Insert a pair of vertical plies on the same world plane. Their common
// crest reverses the sheet, so no horizontal paper fills the gap below a
// floating block. A foot on a free boundary has no hinge to draw.
export function supportStage(step:VoxelStep){
  if(step.supportAxis!=='y')return columnStage(step);
  const {cols,rows,x,y,doc}=columnStage({...step,width:step.height,height:step.width});
  const swap=([i,j]:Point):Point=>[j,i];
  return {cols:rows,rows:cols,x:y,y:x,doc:{...doc,paper:{width:rows,height:cols},
    segments:doc.segments.map(s=>({...s,a:swap(s.a),b:swap(s.b)}))}};
}

function columnStage({width,height,supports}:VoxelStep){
  const x:number[]=[],y=Array.from({length:height},(_,j)=>j);
  const creases:[number,number][]=[];
  let cols=width;
  for(const {i,z} of supports??[]){
    if(!Number.isInteger(i)||i<0||i>width||!Number.isInteger(z)||z<0||z>=RELIEF_HEIGHT)
      throw Error('回折纸墙的位置或高度超出范围。');
    const a=i+cols-width,h=z+1;
    if(creases.length&&a<=creases[creases.length-1][0])throw Error('回折纸墙需按位置递增且不可重复。');
    creases.push([a,90],[a+h,-180],[a+2*h,90]);
    while(x.length<i)x.push(x.length+cols-width);
    cols+=2*h;
  }
  while(x.length<width)x.push(x.length+cols-width);
  const doc:Doc={schemaVersion:2,name:'回折纸墙',paper:{width:cols,height},segments:[]};
  function line(a:Point,b:Point,angle:number){
    doc.segments.push({id:'wall-'+doc.segments.length,a,b,angle,assignment:angle<0?'M':angle>0?'V':'B'});
  }
  line([0,0],[cols,0],0);line([cols,0],[cols,height],0);
  line([cols,height],[0,height],0);line([0,height],[0,0],0);
  for(const [i,angle] of creases)if(i>0&&i<cols)line([i,0],[i,height],angle);
  return {cols,rows:height,x,y,doc};
}

export function supportBase(grid:ReliefGrid,roots:Root[],margin:{left:number;right:number;top:number;bottom:number}){
  const {left,right,top,bottom}=margin;
  const width=grid.width+left+right,height=grid.height+top+bottom;
  const planes=walls(roots);
  const supports=planes.map(({i,z})=>({i:i+left,z}));
  const step:VoxelStep={width,height,rects:[],cubes:[],supports};
  const stage=supportStage(step);
  // If a wall divides a run of blocks, reserve both incident cells before
  // breadth-first growth. Otherwise a child can extrude through the wall.
  // Ground cells already start on the base. Above the crest, growth can
  // cross the seam freely. A cell between two walls needs just one carrier.
  const id=({x,y,z}:Root)=>(z*grid.height+y)*grid.width+x;
  const carriers=new Map(roots.map(root=>[id(root),root]));
  for(const {i,z:highest} of planes)for(let y=0;y<grid.height;y++)for(let z=1;z<=highest;z++){
    if(!hasVoxel(grid,i-1,y,z)||!hasVoxel(grid,i,y,z))continue;
    for(const side of [-1,1] as const){
      const root={x:side===1?i:i-1,y,z,side};
      if(!carriers.has(id(root)))carriers.set(id(root),root);
    }
  }
  const anchors=Array.from(carriers.values(),root=>{
    const {x,y,z,side}=root;
    const at=seam(root)+left;
    // Count upwards from the left foot, downwards from the right one.
    const i=side===1?(stage.x[at]??stage.cols)-1-z:(at?stage.x[at-1]+1:0)+z;
    return {x,y,z,i,j:y+top,u:-3*side,v:2,n:side,parentN:3};
  });
  return {width:stage.cols,height,steps:supports.length?[step]:[],anchors,
    xs:stage.x.slice(left,left+grid.width),ys:stage.y.slice(top,top+grid.height)};
}
