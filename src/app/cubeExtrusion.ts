import type {Doc, Point, Segment} from '../core/types';
import type {ReliefGrid} from './reliefGrid';

interface Rect {left:number;right:number;top:number;bottom:number}
/** One longitudinal band of a staged extrusion. The complete set of
 * rectangles still determines the transverse pleats shared by all bands. */
export interface CubeLanes {starts:number[];ends:number[];active:Rect[]}

// Ovadya, Origami Transformers (MIT, https://erikdemaine.org/theses/aovadya.pdf)
// Fig. 1-2 and §3.3. Convex corners only, so share sides within disjoint rectangles.
function rectangles(grid:ReliefGrid){
  const remaining=grid.cells.map(row=>row.slice()), result:Rect[]=[];
  for(let top=0;top<grid.height;top++)for(let left=0;left<grid.width;left++){
    if(!remaining[top][left])continue;
    let bottom=top+1,right=left+1;
    while(bottom<grid.height&&remaining[bottom][left])bottom++;
    while(right<grid.width&&remaining.slice(top,bottom).every(row=>row[right]))right++;
    for(let i=top;i<bottom;i++)remaining[i].fill(0,left,right);
    result.push({left,right,top,bottom});
  }
  return result;
}

// Insert one unit of paper per distinct directed wall. Work on an integer
// half-unit lattice throughout; neighboring walls may share a bottom crease.
function axis(length:number,starts:Set<number>,ends:Set<number>,margin:number){
  let size=2*margin;
  const low:number[]=[],high:number[]=[],lanes:{at:number;out:number}[]=[];
  for(let i=0;i<length;i++){
    if(starts.has(i)){size+=2;lanes.push({at:size,out:-1});}
    low[i]=size;
    size+=2;
    high[i+1]=size;
    if(ends.has(i+1)){lanes.push({at:size,out:1});size+=2;}
  }
  return {size:size+2*margin,low,high,lanes};
}

function layout(grid:ReliefGrid,paperWidth:number){
  const {width,height,cells}=grid;
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||
    height!==cells.length||cells.some(row=>row.length!==width||row.some(n=>n!==0&&n!==1)))
    throw Error('单层凸起需要完整的 0/1 方格。');
  if(!Number.isFinite(paperWidth)||paperWidth<=0)throw Error('纸宽须为正数。');
  const plan=allocate(width,height,rectangles(grid),1);
  return {...plan,unit:2*paperWidth/plan.x.size};
}

function allocate(width:number,height:number,blocks:Rect[],margin:number){
  const values=(key:keyof Rect)=>new Set(blocks.map(b=>b[key]));
  const x=axis(width,values('left'),values('right'),margin),y=axis(height,values('top'),values('bottom'),margin);
  return {blocks,x,y,width,height,margin};
}

/** One inverse extrusion step in unit squares. No implicit base margin.
 * Use a cell center (x[i]+.5,y[j]+.5) as reference, not a paper corner.
 * A raised reference has target elevation 1 even when every cell rises. */
export function cubeStage(width:number,height:number,rects:Rect[],custom?:CubeLanes){
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1)
    throw Error('凸起底纸宽高必须为正整数。');
  const rowsUsed=new Map<number,Rect[]>();
  for(const rect of rects){
    const {left,right,top,bottom}=rect;
    if(![left,right,top,bottom].every(Number.isSafeInteger)||
      left<0||top<0||left>=right||top>=bottom||right>width||bottom>height)
      throw Error('凸起矩形须在底纸内且覆盖完整方格。');
    for(let j=top;j<bottom;j++){
      if(!rowsUsed.has(j))rowsUsed.set(j,[]);
      rowsUsed.get(j)!.push(rect);
    }
  }
  for(const row of rowsUsed.values()){
    row.sort((a,b)=>a.left-b.left);
    if(row.some((rect,i)=>i>0&&row[i-1].right>rect.left))throw Error('同一步的凸起矩形不能重叠。');
  }
  const plan=allocate(width,height,rects,0);
  if(custom){
    const starts=new Set(custom.starts),ends=new Set(custom.ends);
    if(custom.starts.some(n=>!Number.isInteger(n)||n<0||n>=width)||
      custom.ends.some(n=>!Number.isInteger(n)||n<=0||n>width)||
      custom.active.some(r=>!starts.has(r.left)||!ends.has(r.right)||!rects.some(b=>
        r.left===b.left&&r.right===b.right&&r.top===b.top&&r.bottom===b.bottom)))
      throw Error('凸起分带的侧壁与承载面不匹配。');
    plan.x=axis(width,starts,ends,0);
    plan.blocks=custom.active;
  }
  const cols=plan.x.size/2,rows=plan.y.size/2;
  const doc=draw(plan,1,cols);
  return {doc,x:plan.x.low.map(n=>n/2),y:plan.y.low.map(n=>n/2),cols,rows};
}

// A shared rectangular roof may contain pleats allocated to other blocks.
// Select the unreversed unit square belonging to the original grid cell.
export function cubeTopFaces(grid:ReliefGrid,paperWidth=300){
  const {x,y,unit}=layout(grid,paperWidth);
  const tops:Array<{x:number;y:number;points:Point[]}>=[];
  grid.cells.forEach((row,j)=>row.forEach((on,i)=>{
    if(!on)return;
    const a=x.low[i]/2*unit,b=y.low[j]/2*unit;
    tops.push({x:i,y:j,points:[[a,b],[a+unit,b],[a+unit,b+unit],[a,b+unit]]});
  }));
  return tops;
}

export function cubeExtrusion(grid:ReliefGrid,paperWidth=300):Doc {
  const plan=layout(grid,paperWidth);
  return draw(plan,plan.unit,paperWidth);
}

function draw(plan:ReturnType<typeof allocate>,unit:number,paperWidth:number):Doc{
  const {width,height,margin,blocks,x,y}=plan;
  const segments:Segment[]=[];
  function line(a:Point,b:Point,angle:number){
    const scale=([i,j]:Point):Point=>[i*unit/2,j*unit/2];
    segments.push({id:'cube-'+segments.length,a:scale(a),b:scale(b),assignment:angle<0?'M':angle>0?'V':'B',angle});
  }
  line([0,0],[x.size,0],0);
  line([x.size,0],[x.size,y.size],0);
  line([x.size,y.size],[0,y.size],0);
  line([0,y.size],[0,0],0);

  const faces=blocks.map(b=>({l:x.low[b.left],r:x.high[b.right],t:y.low[b.top],b:y.high[b.bottom]}));
  // At the corner, the triangle joins the raised apex to two half-unit
  // offsets on the floor. Its unit normal in the local outward frame is
  // (-2,-2,-1)/3. Use actual dihedrals, including the obtuse floor fold.
  const side=Math.acos(-2/3)*180/Math.PI, floor=Math.acos(-1/3)*180/Math.PI;
  for(const f of faces)for(const i of [f.l,f.r])for(const j of [f.t,f.b]){
    const dx=i===f.l?-1:1,dy=j===f.t?-1:1;
    const a:Point=[i+dx*2,j+dy],b:Point=[i+dx,j+dy*2];
    line([i,j],a,side);line([i,j],b,side);line(a,b,floor);
  }
  function sweep(vertical:boolean){
    const [across,along]=vertical?[x,y]:[y,x];
    const reversed=new Set(along.lanes.map(({at,out})=>at+Math.min(out,0)));
    // A transverse pleat crossing a vertical wall is folded into the wall
    // first. Its mountain/valley sign stays constant across that wall.
    const walls=new Map<number,Array<[number,number]>>();
    if(!vertical)for(const {l,r,t,b} of faces)for(const i of [l-1,r]){
      if(!walls.has(i))walls.set(i,[]);
      walls.get(i)!.push([t,b]);
    }
    const runs=new Map<number,Int16Array>();
    for(const {at,out} of across.lanes){
      const lines=[at,at+out,at+2*out].map(pos=>{
        if(!runs.has(pos))runs.set(pos,new Int16Array(along.size));
        return runs.get(pos)!;
      });
      const [inner,middle,outer]=lines;
      for(let j=0;j<along.size;j++){
        // At a flat crossing the second pleat reverses on the turned layer.
        const sign=!vertical&&reversed.has(j)&&!walls.get(j)?.some(([t,b])=>at>t&&at<b)?-1:1;
        inner[j]=-180*sign;middle[j]=180*sign;
      }
      for(const f of faces){
        if(at!==(vertical?(out<0?f.l:f.r):(out<0?f.t:f.b)))continue;
        const start=vertical?f.t:f.l,end=vertical?f.b:f.r;
        middle.fill(0,start-2,end+2);
        for(let j=start-2;j<end+2;j++){
          const delta=Math.max(start-j,j-end+1,0);
          if(delta===2){inner[j]=-180;continue;}
          if(delta===1){inner[j]=-180;outer[j]-=90;continue;}
          const sign=reversed.has(j)?-1:1;
          inner[j]=-90*sign;outer[j]+=90*sign;
        }
      }
    }
    for(const [pos,angles] of runs){
      if(pos===0||pos===across.size)continue; // the wall ends at a free edge
      const point=(j:number):Point=>vertical?[pos,j]:[j,pos];
      for(let j=0;j<angles.length;){
        let end=j+1;
        while(end<angles.length&&angles[end]===angles[j])end++;
        if(angles[j])line(point(j),point(end),angles[j]);
        j=end;
      }
    }
  }
  sweep(true);sweep(false);
  return {schemaVersion:2,name:'方格凸起',paper:{width:paperWidth,height:y.size*unit/2},segments,
    metadata:{cubeExtrusion:{unit,width,height,margin}}};
}


