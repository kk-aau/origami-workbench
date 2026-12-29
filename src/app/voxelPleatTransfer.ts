import {validateDoc,type Doc,type Point} from '../core/types';
import type {CubeLanes} from './cubeExtrusion';
import type {ReliefTop} from './reliefGrid';
import type {VoxelLayout,VoxelStep} from './voxelPlan';

type Rect=VoxelStep['rects'][number];
export interface Transfer {
  cols:number;rows:number; margin:VoxelLayout['margin'];
  outer:CubeLanes;inner:CubeLanes;
  reverse:boolean;
  centers:number[];
  top:number;bottom:number;
}

// A full-depth plateau above two equal rectangular lifts. Two opposing pairs
// of single side projections share the first lift's walls. One pair starts
// at a plateau edge, the other immediately beyond the opposite edge. The
// ordinary shared lanes run through the plateau and create a three-ply seam.
export function pleatTransfer(plan:VoxelLayout):Transfer|undefined{
  if(plan.steps.length!==3||plan.steps.some(s=>s.supports?.length))return;
  const [first,second,last]=plan.steps;
  if(first.rects.length!==1||second.rects.length!==1||last.rects.length!==5)return;
  const base=first.rects[0],mid=second.rects[0];
  const aligned=(r:Rect,a:Rect)=>r.left===a.left+1&&r.right===a.right+1&&
    r.top===a.top+1&&r.bottom===a.bottom+1;
  if(!aligned(mid,base)||second.width!==first.width+2||second.height!==first.height+2||
    last.width!==second.width+2||last.height!==second.height+2)return;
  const roof=last.rects.find(r=>r.right-r.left>=2&&r.bottom-r.top>=2);
  if(!roof||roof.top!==mid.top+1||roof.bottom!==mid.bottom+1)return;
  const {width,height}=last;
  const wings=last.rects.filter(r=>r!==roof);
  if(wings.some(r=>r.right!==r.left+1||r.bottom!==r.top+1))return;
  const above=roof.top-2,below=roof.bottom+1;
  const pair=(i:number)=>[above,below].every(j=>wings.some(r=>r.left===i&&r.top===j));
  const reverse=pair(roof.left-1)&&pair(roof.right-1);
  if(!reverse&&!(pair(roof.left)&&pair(roof.right)))return;
  // Every transfer square must lie on a straight part of the wall. Do not
  // transfer a corner tuck, an overhang or a wall from a different level.
  if(wings.some(r=>r.left<mid.left+2||r.right>mid.right))return;
  for(const [z,s] of plan.steps.entries())for(const c of s.cubes){
    if(z===2&&c.z===0){
      if(!wings.some(r=>r.left===c.i&&r.top===c.j)||c.u!==1||
        c.n!==(c.j===above?-2:2)||c.v!==(c.j===above?3:-3))return;
    }else if(c.z!==z||c.u!==1||c.v!==2||c.n!==3)return;
  }
  if(last.cubes.filter(c=>c.z===0).length!==wings.length)return;
  const cols=width+4,rows=height+7;
  if(cols*rows>plan.cols*plan.rows)return;
  const l=reverse?width-roof.right:roof.left,r=reverse?width-roof.left:roof.right;
  const band=(starts:number[],ends:number[],active:Rect[]):CubeLanes=>reverse?
    {starts:ends.map(i=>width-i),ends:starts.map(i=>width-i),active}:{starts,ends,active};
  const margin={left:reverse?first.width-base.right:base.left,right:reverse?base.left:first.width-base.right,
    top:base.top,bottom:first.height-base.bottom};
  return {cols,rows,margin,reverse,centers:[l+.5,l+2,r+2.5],top:roof.top+1,bottom:roof.bottom+6,
    outer:band([l,r],[l+1,r+1],wings),inner:band([l],[l,r,r+1],[roof])};
}

// A 1 x 3/2 patch changes the direction of a longitudinal return pleat.
// For the right half in patch coordinates, P,Q,O stay put, R moves to
// (1/2,1/2), S to (1,1) and T to (3/4,1). These preserve the lengths
// of the edges of every facet. The junction O is the intersection of the
// transverse crease y=3/4 and the bisector between S and its folded image.
// Reflecting PT across PO gives the ray (3,4)/5; preserving TS then
// fixes PT at 5/4. Mirror the left half onto the same footprint.
// The signs are in edge order PT, TS, then PO, QO, RO, TO, RS on each side.
// The two transverse creases reverse between the second and third patches.
const assignments=[
  [1,1, 1,1,-1,1,1, -1,1,-1,-1,-1],
  [1,-1, -1,1,-1,-1,-1, -1,-1,1,-1,1],
  [1,-1, -1,-1,1,-1,1, -1,1,-1,-1,-1],
];

/** Both input patterns are drawn in unit coordinates, on an equal sheet.
 * Two 1/2-unit transverse inserts provide the material for the changeover. */
export function foldTransfer(t:Transfer,outer:Doc,inner:Doc,paperWidth:number,completed=3):Doc{
  const {cols,rows,centers,top,bottom,reverse}=t,unit=paperWidth/cols;
  const doc:Doc={schemaVersion:2,name:'立体方块',paper:{width:paperWidth,height:rows*unit},segments:[]};
  const mm=([x,y]:Point):Point=>[(reverse?cols-x:x)*unit,y*unit];
  function line(a:Point,b:Point,angle:number){
    doc.segments.push({a:mm(a),b:mm(b),angle,assignment:angle>0?'V':angle<0?'M':'B',id:'transfer-'+doc.segments.length});
  }
  line([0,0],[cols,0],0);line([cols,0],[cols,rows],0);
  line([cols,rows],[0,rows],0);line([0,rows],[0,0],0);

  const emit=completed===3?cornerTurns(t,line):line;
  // Clip each old hinge to each of the five isometric strips. In a returned
  // strip the sign changes. Only the three local patch interiors are replaced.
  function strip(source:Doc,low:number,high:number,offset:number,sign:number){
    for(const {a,b,angle} of source.segments){
      if(!angle)continue;
      const x=reverse?cols-a[0]:a[0],dx=(b[0]-a[0])*(reverse?-1:1);
      const y=sign*a[1]+offset,dy=sign*(b[1]-a[1]);
      // A crease exactly on the return is replaced by the transverse
      // hinge below. Both neighboring copies came from the same side.
      if(!dy&&(y<=low||y>=high))continue;
      const start=dy?Math.max(0,((dy>0?low:high)-y)/dy):0;
      const end=dy?Math.min(1,((dy>0?high:low)-y)/dy):1;
      if(end<=start)continue;
      const cuts=dy?[top,top+1.5,bottom-1.5,bottom].map(q=>(q-y)/dy)
        .filter(q=>q>start&&q<end).sort((a,b)=>a-b):[];
      let from=start;
      for(const to of [...cuts,end]){
        const mid=(from+to)/2,v=y+dy*mid;
        if(!((v>top&&v<top+1.5||v>bottom-1.5&&v<bottom)&&centers.some(c=>Math.abs(x+dx*mid-c)<.5)))
          emit([x+dx*from,y+dy*from],[x+dx*to,y+dy*to],angle*sign);
        from=to;
      }
    }
  }
  strip(outer,0,top+.75,0,1);
  strip(outer,top+.75,top+1,2*top+1.5,-1);
  strip(inner,top+1,bottom-1,.5,1);
  strip(outer,bottom-1,bottom-.75,2*bottom-2.5,-1);
  strip(outer,bottom-.75,rows,1,1);
  for(const y of [top,bottom]){
    const d=y===top?1:-1;
    for(const h of [.75,1]){
      const at=y+d*h,angle=h===.75?180:-180;
      let left=0;
      for(const [k,c] of [...centers,cols+.5].entries()){
        line([left,at],[c-.5,at],k===2?-angle:angle);
        left=c+.5;
      }
    }
    for(const [k,x] of centers.entries()){
      const P:Point=[x,y],S:Point=[x,y+1.5*d],T:Point=[x,y+1.25*d];
      let i=0;
      const hinge=(a:Point,b:Point)=>line(a,b,180*assignments[k][i++]);
      hinge(P,T);hinge(T,S);
      for(const side of [-1,1]){
        const Q:Point=[x+.5*side,y+.75*d],R:Point=[x+.5*side,y+d],O:Point=[x+.25*side,y+.75*d];
        hinge(P,O);hinge(Q,O);hinge(R,O);hinge(T,O);hinge(R,S);
      }
    }
  }
  validateDoc(doc);
  return doc;
}

export function transferTops(t:Transfer,outer:ReliefTop[],inner:ReliefTop[],unit:number):ReliefTop[]{
  return outer.map((roof,k)=>{
    const y=roof.points[0][1];
    const shift=y<t.top?0:y>=t.bottom-1?1:.5;
    const source=shift===.5?inner[k]:roof;
    return {...source,points:source.points.map(([u,v]):Point=>[u*unit,(v+shift)*unit])};
  });
}

// The last lift opens out the two lowest return folds at each base corner.
// Redirect one return onto the floor, the other one cell along the wall.
// The outer corners of the material sheet and the lifted tops stay fixed.
function cornerTurns(t:Transfer,add:(a:Point,b:Point,angle:number)=>void){
  const {cols,rows,margin:{left,right,top,bottom}}=t;
  const xs=[.5,1.5,2.5].flatMap(n=>[left+n,cols-right-n]);
  const ys=[0,1,2,2.5].flatMap(n=>[top+n,rows-bottom-n]);
  for(const dx of [1,-1])for(const dy of [1,-1]){
    const l=dx===1?left:right,r=dy===1?top:bottom;
    const p=(x:number,y:number):Point=>[dx===1?l+x:cols-l-x,dy===1?r+y:rows-r-y];
    // Split the original oblique tuck into two flat triangular pairs.
    add(p(-l,0),p(.5,0),-180);
    for(const x of [0,1]){
      add(p(x,.5),p(.5,0),-180);add(p(x,.5),p(.5,1),180);
    }
    add(p(.5,0),p(.5,.5),90);add(p(.5,.5),p(.5,1),-90);
    // The second return changes direction in a one-cell diamond.
    add(p(2.5,-r),p(2.5,.5),180);add(p(2.5,.5),p(2.5,1),-180);
    add(p(2.5,1),p(2.5,2),180);add(p(2.5,2),p(2.5,2.5),-180);
    for(const x of [1.5,2.5]){
      add(p(2,2),p(x,2.5),180);
      add(p(2,3),p(x,2.5),x===1.5?-180:180);
    }
  }
  return (a:Point,b:Point,angle:number)=>{
    const [x,y]=a,dx=b[0]-x,dy=b[1]-y;
    const cuts=dx&&dy?[]:(dx?xs:ys).map(n=>dx?(n-x)/dx:(n-y)/dy)
      .filter(k=>k>0&&k<1).sort((l,r)=>l-r);
    let start=0,from=0,last=0;
    for(const end of [...cuts,1]){
      const mid=(start+end)/2,i=x+dx*mid,j=y+dy*mid;
      const u=Math.min(i-left,cols-right-i),v=Math.min(j-top,rows-bottom-j);
      let value=angle;
      if(dx&&dy){
        if(u>0&&u<1&&v>0&&v<1)value=0;
      }else if(dx){
        if(v===1&&u<.5)value=0;
        if(u>1.5&&u<2.5){
          if(v===0)value=-angle;
          if(v===2.5)value=0;
        }
      }else{
        if(u===1.5&&v<2.5)value=0;
        if(u===2&&v>2&&v<2.5)value=-180;
      }
      if(value!==last){
        if(last)add([x+dx*from,y+dy*from],[x+dx*start,y+dy*start],last);
        from=start;
        last=value;
      }
      start=end;
    }
    if(last)add([x+dx*from,y+dy*from],b,last);
  };
}
