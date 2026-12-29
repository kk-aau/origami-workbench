import {validateDoc,type Doc,type Point} from '../core/types';
import {cubeStage,type CubeLanes} from './cubeExtrusion';
import type {ReliefGrid,ReliefTop} from './reliefGrid';
import {transposeLayout,voxelPlan,type Construction,type VoxelStep,type VoxelLayout} from './voxelPlan';
import {supportStage} from './voxelSupport';
import {foldTransfer,transferTops} from './voxelPleatTransfer';

// Each pleat folds a half strip back over its neighbour. A diagonal with
// slope 1/2 or 2 can hit the midpoint at a quarter. The quarter lattice is
// closed under all translations/reflections used by the arctan(1/2) gadget.
const DX=[0,1,1,1,1,1,2,2],DY=[1,-2,-1,0,1,2,-1,1];
type Sheet={stride:number;hinges:Map<number,number>};
type Roof={x:number;y:number;z:number;i:number;j:number};
function stamp({stride,hinges}:Sheet,x:number,y:number,dx:number,dy:number,angle:number){
  if(dx<0||dx===0&&dy<0){x+=dx;y+=dy;dx=-dx;dy=-dy;}
  const key=(y*stride+x)*8+(dx===0?0:dx===1?3+dy:dy<0?6:7);
  // An old hinge can become the foot of a newly extruded wall. Compose
  // rotations around that same hinge. A cancelled fold must disappear.
  const total=(hinges.get(key)??0)+angle;
  const value=total>180?total-360:total< -180?total+360:total;
  if(Math.abs(value)<1e-9)hinges.delete(key);else hinges.set(key,value);
}

type Transfer={p:number;d:number;flip:number}[];
function inverse(centers:number[],before:Set<number>,after:Set<number>){
  const cache:Transfer[]=[];
  return (p:number,d:number):Transfer=>{
    const key=5*p+2+d;
    if(cache[key])return cache[key];
    const tile=Math.floor((2*p+d)/8),local=p-4*tile;
    const start=4*centers[tile];
    // Exactly on a seam the two old patches meet outside their inserts.
    if(d===0&&local===0)return cache[key]=[{p:start-(before.has(tile)?4:0),d,flip:1}];
    const copies=[{p:start+local,d,flip:1}];
    const middle=2*local+d;
    if(middle<4&&before.has(tile)){
      copies.push({p:start-local,d:-d,flip:-1},{p:start-4+local,d,flip:1});
    }else if(middle>4&&after.has(tile+1)){
      copies.push({p:start+8-local,d:-d,flip:-1},{p:start+4+local,d,flip:1});
    }
    return cache[key]=copies;
  };
}

function extend(old:Sheet,step:VoxelStep,roofs:Roof[],grid:ReliefGrid,custom?:CubeLanes):Sheet{
  const {width,height,rects,cubes}=step;
  if(step.supports?.length&&old.hinges.size)throw Error('回折纸墙须从底板起折。');
  const stage=step.supports?.length?supportStage(step):cubeStage(width,height,rects,custom);
  const next:Sheet={stride:4*stage.cols+1,hinges:new Map()};
  const X=inverse(stage.x,new Set(custom?.starts??rects.map(r=>r.left)),new Set(custom?.ends??rects.map(r=>r.right)));
  const Y=inverse(stage.y,new Set(rects.map(r=>r.top)),new Set(rects.map(r=>r.bottom)));
  for(const [key,angle] of old.hinges){
    const a=Math.floor(key/8),k=key%8;
    const xs=X(a%old.stride,DX[k]),ys=Y(Math.floor(a/old.stride),DY[k]);
    for(const x of xs)for(const y of ys)stamp(next,x.p,y.p,x.d,y.d,angle*x.flip*y.flip);
  }
  for(const {a,b,angle} of stage.doc.segments){
    if(!angle)continue;
    const dx=(b[0]-a[0])*4,dy=(b[1]-a[1])*4;
    const steps=dx&&dy?Math.min(Math.abs(dx),Math.abs(dy)):Math.abs(dx||dy);
    for(let k=0;k<steps;k++)stamp(next,4*a[0]+k*dx/steps,4*a[1]+k*dy/steps,dx/steps,dy/steps,angle);
  }
  for(const r of roofs){r.i=stage.x[r.i];r.j=stage.y[r.j];}
  for(const {x,y,z,i,j,u,v,n} of cubes){
    if(z!==grid.cells[y][x]-1)continue;
    if(n===-3)throw Error('朝下凸出的方块不能用承载面作为顶面。');
    roofs.push({x,y,z,i:stage.x[i]+(Math.abs(u)===3?Math.sign(u):0),
      j:stage.y[j]+(Math.abs(v)===3?Math.sign(v):0)});
  }
  return next;
}

function drawing({hinges,stride}:Sheet,cols:number,rows:number,paperWidth:number):Doc{
  const scale=paperWidth/cols/4;
  const doc:Doc={schemaVersion:2,name:'立体方块',paper:{width:paperWidth,height:4*rows*scale},segments:[]};
  function add(a:Point,b:Point,angle:number){
    doc.segments.push({a,b,angle,assignment:angle<0?'M':angle>0?'V':'B',id:'voxel-'+doc.segments.length});
  }
  const w=doc.paper.width,h=doc.paper.height;
  add([0,0],[w,0],0);add([w,0],[w,h],0);add([w,h],[0,h],0);add([0,h],[0,0],0);
  const point=(n:number):Point=>[n%stride*scale,Math.floor(n/stride)*scale];
  // Join equal-angle adjacent fragments. The shared CP topology pass will
  // split the final lines at all true junctions, including T connections.
  for(const [key,angle] of hinges){
    const k=key%8,delta=(DY[k]*stride+DX[k])*8;
    let start=key,end=key;
    while(hinges.get(start-delta)===angle){start-=delta;hinges.delete(start);}
    while(hinges.get(end+delta)===angle){end+=delta;hinges.delete(end);}
    add(point(Math.floor(start/8)),point(Math.floor((end+delta)/8)),angle);
  }
  validateDoc(doc);
  return doc;
}

function compose(grid:ReliefGrid,plan:VoxelLayout,count:number,paperWidth:number,custom?:CubeLanes){
  const {cols,steps}=plan,rows=custom?plan.rows-1:plan.rows;
  const unit=paperWidth/cols,roofs:Roof[]=[];
  let sheet:Sheet={stride:0,hinges:new Map()};
  // The last extrusion is the first physical fold. A partial result uses
  // the same original sheet and only the suffix of the design sequence.
  for(let i=steps.length-count;i<steps.length;i++)
    sheet=extend(sheet,steps[i],roofs,grid,i===steps.length-1?custom:undefined);
  if(count&&sheet.stride!==4*cols+1)throw Error('展开尺寸与折褶分配不一致。');
  const doc=drawing(sheet,cols,rows,paperWidth);
  const tops:ReliefTop[]=roofs.map(({x,y,z,i,j})=>({
    x,y,z,points:[[i*unit,j*unit],[(i+1)*unit,j*unit],[(i+1)*unit,(j+1)*unit],[i*unit,(j+1)*unit]],
  }));
  return {doc,tops,unit,plan};
}

export function voxelFold(grid:ReliefGrid,method:Construction,paperWidth=300,completed?:number,plan=voxelPlan(grid,method)){
  const count=completed??plan.steps.length;
  if(!Number.isInteger(count)||count<0||count>plan.steps.length)throw Error('指定的折叠批数无效。');
  if(!plan.transfer||!count)return compose(grid,plan,count,paperWidth);
  const unit=paperWidth/plan.cols,t=plan.transfer;
  const pattern=plan.transposed?transposeLayout(plan):plan;
  const base=plan.transposed?{width:grid.height,height:grid.width,
    cells:Array.from({length:grid.width},(_,x)=>grid.cells.map(row=>row[x]))}:grid;
  const outer=compose(base,pattern,count,pattern.cols,t.outer);
  const inner=compose(base,pattern,count,pattern.cols,t.inner);
  const doc=foldTransfer(t,outer.doc,inner.doc,pattern.cols*unit,count);
  const tops=transferTops(t,outer.tops,inner.tops,unit);
  if(plan.transposed){
    doc.paper={width:paperWidth,height:plan.rows*unit};
    for(const s of doc.segments){s.a=[s.a[1],s.a[0]];s.b=[s.b[1],s.b[0]];}
    for(const roof of tops){
      [roof.x,roof.y]=[roof.y,roof.x];
      roof.points=[0,3,2,1].map(i=>[roof.points[i][1],roof.points[i][0]]);
    }
  }
  return {doc,tops,unit,plan};
}
