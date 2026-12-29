import {hasVoxel,reliefStats,type ReliefGrid} from './reliefGrid';
import {floatingRoots,supportBase,supportConflicts} from './voxelSupport';
import {pleatTransfer,type Transfer} from './voxelPleatTransfer';

export type VoxelMethod='naive'|'pleat'|'side';
export type Construction=VoxelMethod|'block'|'supported';
export interface VoxelLayout {
  margin:{left:number;right:number;top:number;bottom:number};
  steps:VoxelStep[];cols:number;rows:number;
  transfer?:Transfer;transposed?:boolean;
}
interface Rect {left:number;right:number;top:number;bottom:number}
interface Cube {x:number;y:number;z:number;i:number;j:number;u:number;v:number;n:number}
export interface VoxelStep {
  width:number;height:number;rects:Rect[];cubes:Cube[];
  supports?:{i:number;z:number}[];supportAxis?:'x'|'y';
}

// Signed world axes for the paper's increasing column, increasing row and
// front normal. This basis travels with the material, including on undersides.
interface Face extends Cube {parentN:number}
const dx=(d:number)=>Math.abs(d)===1?Math.sign(d):0;
const dy=(d:number)=>Math.abs(d)===2?Math.sign(d):0;
const dz=(d:number)=>Math.abs(d)===3?Math.sign(d):0;
function follows(a:Face,b:Face|undefined,d:number){
  return b&&a.parentN===b.parentN&&a.u===b.u&&a.v===b.v&&a.n===b.n&&
    a.x+dx(d)===b.x&&a.y+dy(d)===b.y&&a.z+dz(d)===b.z;
}
const square=(i:number,j:number):Rect=>({left:i,right:i+1,top:j,bottom:j+1});

// Compare the paper's down-right partition with large coplanar roofs first.
// A suffix table bounds candidate width without scanning the empty sheet.
function merge(faces:Face[],width:number,largeFirst:boolean){
  const pending=new Map(faces.map(f=>[f.j*width+f.i,f]));
  const result:Rect[]=[];
  if(largeFirst){
    const ends=new Map<number,number>(),candidates:Rect[]=[];
    for(let k=faces.length-1;k>=0;k--){
      const f=faces[k],key=f.j*width+f.i;
      let right=f.i+1;
      if(right<width&&follows(f,pending.get(key+1),f.u))right=ends.get(key+1)!;
      ends.set(key,right);
      let best=square(f.i,f.j),area=1;
      for(let id=key,bottom=f.j+1;;id+=width,bottom++){
        right=Math.min(right,ends.get(id)!);
        const size=(bottom-f.j)*(right-f.i);
        if(size>area){best={left:f.i,right,top:f.j,bottom};area=size;}
        if(!follows(pending.get(id)!,pending.get(id+width),f.v))break;
      }
      if(area>1)candidates.push(best);
    }
    const size=(r:Rect)=>(r.right-r.left)*(r.bottom-r.top);
    candidates.sort((a,b)=>size(b)-size(a)||a.top-b.top||a.left-b.left);
    take:for(const r of candidates){
      for(let j=r.top;j<r.bottom;j++)for(let i=r.left;i<r.right;i++)if(!pending.has(j*width+i))continue take;
      for(let j=r.top;j<r.bottom;j++)for(let i=r.left;i<r.right;i++)pending.delete(j*width+i);
      result.push(r);
    }
  }
  for(const f of faces){
    const {i,j}=f;
    if(!pending.has(j*width+i))continue;
    let bottom=j+1,right=i+1;
    while(follows(pending.get((bottom-1)*width+i)!,pending.get(bottom*width+i),f.v))bottom++;
    columns:while(right<width){
      for(let row=j;row<bottom;row++){
        const key=row*width+right;
        if(!follows(pending.get(key-1)!,pending.get(key),f.u))break columns;
      }
      right++;
    }
    for(let row=j;row<bottom;row++)for(let col=i;col<right;col++)pending.delete(row*width+col);
    result.push({left:i,right,top:j,bottom});
  }
  return result;
}

// Each coordinate has a position just before its own step, plus a final
// center and two potential walls after the entire breadth has been inserted.
interface Slot {before:number;center:number;span:number}
function shared(coords:number[],starts:number[],ends:number[]){
  const lines=[...new Set(starts),...new Set(ends)].sort((a,b)=>a-b);
  const slots=coords.map(before=>{
    let lo=0,hi=lines.length;
    while(lo<hi){
      const k=(lo+hi)>>>1;
      if(lines[k]<=before)lo=k+1;else hi=k;
    }
    return {before,center:before+lo,span:1};
  });
  return {slots,added:lines.length};
}

// Each independent extrusion inserts on BOTH sides of one old cell.
// A Fenwick tree counts earlier insertions to its left without traversing
// the growing sheet. Repeated insertions push older walls farther out.
function separate(coords:number[]){
  const sorted=[...new Set(coords)].sort((a,b)=>a-b);
  const index=new Map(sorted.map((n,k)=>[n,k+1]));
  const counts=new Int32Array(sorted.length+1),tree=counts.slice();
  function shift(k:number){
    let total=counts[k];
    for(let i=k-1;i;i-=i&-i)total+=2*tree[i];
    return total;
  }
  const slots=coords.map(n=>{
    const k=index.get(n)!,before=n+shift(k),span=counts[k]++;
    for(let i=k;i<tree.length;i+=i&-i)tree[i]++;
    return {before,center:0,span};
  });
  slots.forEach((s,i)=>{
    const k=index.get(coords[i])!;
    s.center=coords[i]+shift(k);
    s.span=counts[k]-s.span;
  });
  return {slots,added:2*coords.length};
}

function plan(grid:ReliefGrid,method:VoxelMethod,largeFirst:boolean,freeEdges=false,roots?:ReturnType<typeof floatingRoots>):VoxelLayout{
  const {width,height}=grid;
  const margin={left:0,right:0,top:0,bottom:0};
  const steps:VoxelStep[]=[];
  let faces:Face[]=[];
  const seen=new Set<number>();
  const key=(x:number,y:number,z:number)=>(z*height+y)*width+x;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(hasVoxel(grid,x,y,0)){
    if(!freeEdges){
      if(x===0)margin.left=1;
      if(x===width-1)margin.right=1;
      if(y===0)margin.top=1;
      if(y===height-1)margin.bottom=1;
    }
    seen.add(key(x,y,0));
    faces.push({x,y,z:0,i:x,j:y,u:1,v:2,n:3,parentN:3});
  }
  let cols=width+margin.left+margin.right,rows=height+margin.top+margin.bottom;
  if(roots?.length){
    const base=supportBase(grid,roots,margin);
    cols=base.width;rows=base.height;
    steps.push(...base.steps);
    for(const f of faces){f.i=base.xs[f.x];f.j=base.ys[f.y];}
    for(const f of base.anchors){seen.add(key(f.x,f.y,f.z));faces.push(f);}
  }else for(const f of faces){f.i+=margin.left;f.j+=margin.top;}
  while(faces.length){
    faces.sort((a,b)=>a.j-b.j||a.i-b.i);
    if(faces.some((f,k)=>k>0&&faces[k-1].i===f.i&&faces[k-1].j===f.j))
      throw Error('不同体素占用了同一承载面。');
    const rects=method==='side'?merge(faces,cols,largeFirst):faces.map(f=>square(f.i,f.j));
    const xs=faces.map(f=>f.i),ys=faces.map(f=>f.j);
    const X=method==='naive'?separate(xs):shared(xs,rects.map(r=>r.left),rects.map(r=>r.right));
    const Y=method==='naive'?separate(ys):shared(ys,rects.map(r=>r.top),rects.map(r=>r.bottom));
    const cubes=faces.map(({x,y,z,u,v,n},k)=>({x,y,z,u,v,n,i:X.slots[k].before,j:Y.slots[k].before}));
    if(method==='naive'){
      cubes.forEach((c,k)=>steps.push({width:cols+2*k,height:rows+2*k,rects:[square(c.i,c.j)],cubes:[c]}));
    }else steps.push({width:cols,height:rows,rects,cubes});
    cols+=X.added;rows+=Y.added;

    // Claim upward neighbors before any horizontal edges at the same depth.
    // A shared interior wall can never host a child: its neighbor is seen.
    const next:Face[]=[];
    for(const d of [3,1,-1,2,-2,-3])for(let k=0;k<faces.length;k++){
      const f=faces[k],x=f.x+dx(d),y=f.y+dy(d),z=f.z+dz(d);
      if(!hasVoxel(grid,x,y,z)||seen.has(key(x,y,z)))continue;
      const a=X.slots[k],b=Y.slots[k];
      let i=a.center,j=b.center,u=f.u,v=f.v;
      if(d===u||d===-u){
        const sign=d===u?1:-1;
        i+=sign*a.span;u=-sign*f.n;
      }else if(d===v||d===-v){
        const sign=d===v?1:-1;
        j+=sign*b.span;v=-sign*f.n;
      }else if(d!==f.n)throw Error('无法从承载面背面凸出。');
      seen.add(key(x,y,z));
      next.push({x,y,z,i,j,u,v,n:d,parentN:f.n});
    }
    faces=next;
  }
  if(seen.size!==reliefStats(grid).count)throw Error('存在悬空体素。每个方块须经相邻面连接到底板。');
  return {margin,steps,cols,rows};
}

// A solid height field also permits a later extrusion of a low roof next
// to an already built column. Schedule rectangles from the top down. Each
// column stores just its next deadline, even for very tall stacks.
function delayed(grid:ReliefGrid,margin:ReturnType<typeof plan>['margin'],levels:number){
  const {width,height,cells}=grid;
  const batches=Array.from({length:levels},()=>[] as (Rect&{z:number})[]);
  const deadlines=new Int32Array(width*height).fill(levels);
  for(let z=levels-1;z>=0;z--){
    const layer:Face[]=[];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(cells[y][x]>z)
      layer.push({x,y,z,i:x,j:y,u:1,v:2,n:3,parentN:3});
    for(const r of merge(layer,width,true)){
      let batch=levels-1;
      for(let y=r.top;y<r.bottom;y++)for(let x=r.left;x<r.right;x++)
        batch=Math.min(batch,deadlines[y*width+x]-1);
      for(let y=r.top;y<r.bottom;y++)deadlines.fill(batch,y*width+r.left,y*width+r.right);
      batches[batch].push({...r,z});
    }
  }
  const steps:VoxelStep[]=[];
  let cols=width+margin.left+margin.right,rows=height+margin.top+margin.bottom;
  let xs=Array.from({length:width},(_,i)=>i+margin.left);
  let ys=Array.from({length:height},(_,j)=>j+margin.top);
  for(const batch of batches){
    const cubes:Cube[]=[],rects:Rect[]=[];
    for(const {left,right,top,bottom,z} of batch){
      for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)
        cubes.push({x,y,z,i:xs[x],j:ys[y],u:1,v:2,n:3});
      // A previous insertion can separate neighboring world cells. Do not
      // extrude a pleat between them as if it were a load-bearing square.
      for(let y=top;y<bottom;){
        let b=y+1;
        while(b<bottom&&ys[b]===ys[b-1]+1)b++;
        for(let x=left;x<right;){
          let r=x+1;
          while(r<right&&xs[r]===xs[r-1]+1)r++;
          rects.push({left:xs[x],right:xs[r-1]+1,top:ys[y],bottom:ys[b-1]+1});
          x=r;
        }
        y=b;
      }
    }
    steps.push({width:cols,height:rows,rects,cubes});
    const X=shared(xs,rects.map(r=>r.left),rects.map(r=>r.right));
    const Y=shared(ys,rects.map(r=>r.top),rects.map(r=>r.bottom));
    xs=X.slots.map(s=>s.center);ys=Y.slots.map(s=>s.center);
    cols+=X.added;rows+=Y.added;
  }
  return {margin,steps,cols,rows};
}

// A final, isolated one-cell projection can use the first wall of its
// only higher neighbor. Track that wall through the later pleat insertions.
// Tied sheet areas favor the wall so the original base remains intact.
function attachWings(grid:ReliefGrid,p:ReturnType<typeof delayed>,strips=false){
  const last=p.steps[p.steps.length-1];
  if(!last.cubes.some(c=>c.z===0))return p;
  const {cells,width}=grid;
  const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
  const wings=new Map<number,Cube>();
  for(let k=0;k<p.steps.length-1;k++){
    const {rects,cubes}=p.steps[k];
    const carriers=[...wings.values()];
    const roots=cubes.filter(c=>c.z===0&&cells[c.y][c.x]>1);
    // Track only old walls and new ground-level parents.
    const all=carriers.concat(roots);
    const X=shared(all.map(f=>f.i),rects.map(r=>r.left),rects.map(r=>r.right));
    const Y=shared(all.map(f=>f.j),rects.map(r=>r.top),rects.map(r=>r.bottom));
    carriers.forEach((f,index)=>{f.i=X.slots[index].center;f.j=Y.slots[index].center;});
    roots.forEach((root,index)=>{
      for(const [a,b] of dirs){
        const x=root.x+a,y=root.y+b;
        if(cells[y]?.[x]!==1||dirs.filter(([u,v])=>(cells[y+v]?.[x+u]??0)>(strips?1:0)).length!==1)continue;
        const i=X.slots[carriers.length+index].center+a,j=Y.slots[carriers.length+index].center+b;
        wings.set(y*width+x,{x,y,z:0,i,j,u:a?-3*a:1,v:b?-3*b:2,n:a||2*b});
      }
    });
  }
  if(!wings.size)return p;
  const moved=new Map<number,Cube>();
  const ground=new Map(last.cubes.filter(c=>c.z===0).map(c=>[c.j*last.width+c.i,c]));
  const rects=last.rects.map(r=>{
    const a=r.right-r.left,b=r.bottom-r.top;
    if(a>1&&b>1)return r;
    // A shelf can be carried by the adjacent wall only if the ENTIRE
    // strip is supported by consecutive cells of that same oriented wall.
    const members=new Map<number,Cube>();
    let first:Cube|undefined;
    for(let y=0;y<b;y++)for(let x=0;x<a;x++){
      const id=(r.top+y)*last.width+r.left+x,cell=ground.get(id);
      const wall=cell&&wings.get(cell.y*width+cell.x);
      if(!wall||Math.abs(wall.n)===1&&a!==1||Math.abs(wall.n)===2&&b!==1)return r;
      first??=wall;
      if(wall.n!==first.n||wall.i!==first.i+x||wall.j!==first.j+y)return r;
      members.set(id,wall);
    }
    if(!first)return r;
    members.forEach((c,id)=>moved.set(id,c));
    return {left:first.i,right:first.i+a,top:first.j,bottom:first.j+b};
  });
  if(!moved.size)return p;
  const cubes=last.cubes.map(c=>moved.get(c.j*last.width+c.i)??c);
  const cols=last.width+new Set(rects.map(r=>r.left)).size+new Set(rects.map(r=>r.right)).size;
  const rows=last.height+new Set(rects.map(r=>r.top)).size+new Set(rects.map(r=>r.bottom)).size;
  if(cols*rows>p.cols*p.rows)return p;
  return {...p,cols,rows,steps:[...p.steps.slice(0,-1),{...last,cubes,rects}]};
}

function referencePlan(grid:ReliefGrid,method:VoxelMethod){
  const first=plan(grid,method,false);
  if(method!=='side')return first;
  const second=plan(grid,method,true);
  const best=second.cols*second.rows<first.cols*first.rows?second:first;
  const {max}=reliefStats(grid);
  if(grid.gaps||max<2)return best;
  const {left,right,top,bottom}=best.margin;
  if(best.cols===grid.width+left+right+2*max&&best.rows===grid.height+top+bottom+2*max)return best;
  const third=attachWings(grid,delayed(grid,best.margin,max));
  return third.cols*third.rows<best.cols*best.rows?third:best;
}




// Compare candidates at a common finished unit size, not at a fixed paper
// width. A cut passing through a rectangle creates a real accordion there.
function layoutScore(p:VoxelLayout){
  let seams=0,rectangles=0,walls=0;
  for(const {rects,cubes} of p.steps){
    rectangles+=rects.length;
    walls+=cubes.filter(c=>Math.abs(c.n)!==3).length;
    if(rects.length<2)continue;
    const cuts=(axis:'left'|'right'|'top'|'bottom')=>[...new Set(rects.map(r=>r[axis]))].sort((a,b)=>a-b);
    const x=[...cuts('left'),...cuts('right')].sort((a,b)=>a-b);
    const y=[...cuts('top'),...cuts('bottom')].sort((a,b)=>a-b);
    function below(values:number[],v:number){
      let a=0,b=values.length;
      while(a<b){const k=(a+b)>>>1;if(values[k]<v)a=k+1;else b=k;}
      return a;
    }
    for(const r of rects){
      seams+=(below(x,r.right)-below(x,r.left+1))*(r.bottom-r.top);
      seams+=(below(y,r.bottom)-below(y,r.top+1))*(r.right-r.left);
    }
  }
  return [p.cols*p.rows,seams,rectangles,-walls];
}

function prefer(a:VoxelLayout,b:VoxelLayout){
  if(a.cols*a.rows!==b.cols*b.rows)return a.cols*a.rows<b.cols*b.rows?a:b;
  const x=layoutScore(a),y=layoutScore(b);
  const i=x.findIndex((n,i)=>n!==y[i]);
  return i<0||x[i]<y[i]?a:b;
}

function compact(grid:ReliefGrid,levels:number){
  const first=plan(grid,'side',false,true);
  if(!first.steps.length||first.cols===grid.width+2*levels&&first.rows===grid.height+2*levels)return first;
  const second=plan(grid,'side',true,true);
  const best=prefer(first,second);
  if(levels<2)return best;
  const late=delayed(grid,best.margin,levels);
  return prefer(best,prefer(late,attachWings(grid,late,true)));
}

export function transposeLayout(p:VoxelLayout):VoxelLayout{
  const swap=(d:number)=>Math.sign(d)*(Math.abs(d)===1?2:Math.abs(d)===2?1:3);
  const {left,right,top,bottom}=p.margin;
  return {margin:{left:top,right:bottom,top:left,bottom:right},cols:p.rows,rows:p.cols,
    ...(p.transfer?{transfer:p.transfer,transposed:!p.transposed}:{}),
    steps:p.steps.map(s=>({
      width:s.height,height:s.width,
      ...(s.supports?{supports:s.supports,supportAxis:s.supportAxis==='y'?'x' as const:'y' as const}:{}),
      rects:s.rects.map(r=>({left:r.top,top:r.left,right:r.bottom,bottom:r.right})),
      cubes:s.cubes.map(c=>({x:c.y,y:c.x,z:c.z,i:c.j,j:c.i,u:swap(c.v),v:swap(c.u),n:swap(c.n)})),
    }))};
}

function movePleats(p:VoxelLayout):VoxelLayout{
  const transfer=pleatTransfer(p);
  return transfer?{...p,cols:transfer.cols,rows:transfer.rows,transfer}:p;
}

export function voxelPlan(grid:ReliefGrid,method:Construction):VoxelLayout{
  if(method==='supported'){
    const roots=floatingRoots(grid);
    if(!roots.length)throw Error('无需额外支撑。');
    const across=(values:number[][])=>Array.from({length:grid.width},(_,x)=>values.map(row=>row[x]));
    const rotated:ReliefGrid={width:grid.height,height:grid.width,cells:across(grid.cells),gaps:across(grid.gaps!)};
    const other=floatingRoots(rotated);
    const conflicts=supportConflicts(grid,roots)-supportConflicts(rotated,other);
    const supported=(g:ReliefGrid,r:typeof roots)=>prefer(plan(g,'side',true,true,r),plan(g,'side',false,true,r));
    if(conflicts<0)return supported(grid,roots);
    const y=transposeLayout(supported(rotated,other));
    return conflicts>0?y:prefer(supported(grid,roots),y);
  }
  if(method!=='block')return referencePlan(grid,method);
  if(grid.gaps)throw Error('含缺层的设计使用侧面连接。');
  const {width,height,cells}=grid,{max}=reliefStats(grid);
  const initial=movePleats(compact(grid,max));
  if(!max||initial.cols===width+2*max&&initial.rows===height+2*max)return initial;
  const transposed={width:height,height:width,cells:Array.from({length:width},(_,x)=>cells.map(row=>row[x]))};
  return prefer(initial,transposeLayout(movePleats(compact(transposed,max))));
}
