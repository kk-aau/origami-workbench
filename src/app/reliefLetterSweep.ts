import {polygonArea} from '../core/polygonArea';
import type {Point} from '../core/types';

interface Boundary {a:Point;b:Point;layers:number;target:number;owner?:number}
interface Line {y:number;end:number;slope:number;metric:number;layers:number;target:number;sample:number;owners?:number[]}

// Anchor each cluster at its first coordinate, without transitive merging.
// Adjacent strips must share an integration boundary. Skipping each narrow
// strip would also lose material from unrelated panels across the whole plane.
function distinct(values:number[],eps:number){
  values.sort((a,b)=>a-b);
  let count=0;
  for(const x of values)if(!count||x-values[count-1]>eps)values[count++]=x;
  values.length=count;
  return values;
}

function linesFor(active:Set<Boundary>,left:number,right:number,eps:number){
  const lines:Line[]=[];
  const width=right-left;
  for(const {a,b,layers,target,owner} of active){
    const slope=(b[1]-a[1])/(b[0]-a[0]);
    const y=a[1]+(left-a[0])*slope,end=a[1]+(right-a[0])*slope;
    lines.push({y,end,slope,metric:Math.hypot(1,slope),layers,target,sample:y+width*slope/2,owners:owner===undefined?undefined:[owner]});
  }
  lines.sort((a,b)=>a.sample-b.sample);
  // Two boundaries are coincident throughout this endpoint interval only
  // when they agree at *both* ends. Keep target and material jumps separate.
  let count=0;
  for(const line of lines){
    const prev=lines[count-1];
    if(prev&&Math.max(Math.abs(line.y-prev.y),Math.abs(line.end-prev.end))
        <=eps*Math.min(line.metric,prev.metric)){
      prev.layers+=line.layers;
      prev.target+=line.target;
      if(line.owners)(prev.owners??=[]).push(...line.owners);
    }else lines[count++]=line;
  }
  lines.length=count;
  return lines;
}

function cutsFor(lines:Line[],width:number,eps:number){
  const cuts=[0];
  for(let i=0;i<lines.length;i++){
    const a=lines[i];
    for(let j=i+1;j<lines.length;j++){
      const b=lines[j];
      if((a.y<b.y)===(a.end<b.end)||a.slope===b.slope)continue;
      const x=(b.y-a.y)/(a.slope-b.slope);
      if(x>eps&&x<width-eps)cuts.push(x);
    }
  }
  distinct(cuts,eps);
  cuts.push(width);
  return cuts;
}

/** Every interval between two sweep events is bounded by linear functions.
 * Count coincident material separately from a reference silhouette. */
export function scanPanels(panels:Point[][],targets:Point[][],eps:number,
  visit:(area:number,layers:number,target:number,x:number,y:number)=>void,
  onStack?:(owners:ReadonlySet<number>)=>void){
  const edges:Boundary[]=[],points:Point[]=[];
  let perimeter=0;
  function add(polygon:Point[],target:boolean,owner?:number){
    const winding=Math.sign(polygonArea(polygon));
    if(!winding)throw Error('字形投影含退化区域。');
    // Local copies only. Align repeated endpoint events before computing
    // slopes so vertical seams remain vertical after rigid transport.
    const row=polygon.map(([x,y]):Point=>[x,y]);
    for(let i=0;i<row.length;i++){
      const a=row[i],b=row[(i+1)%row.length];
      points.push(a);
      perimeter+=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(a[0]===b[0])continue;
      const forward=a[0]<b[0],jump=forward?winding:-winding;
      edges.push({a:forward?a:b,b:forward?b:a,layers:target?0:jump,target:target?jump:0,owner});
    }
  }
  panels.forEach((p,i)=>add(p,false,onStack?i:undefined));
  for(const p of targets)add(p,true);
  const endpoints:number[]=[];
  points.sort((a,b)=>a[0]-b[0]);
  for(const p of points){
    if(!endpoints.length||p[0]-endpoints[endpoints.length-1]>eps)endpoints.push(p[0]);
    else p[0]=endpoints[endpoints.length-1];
  }
  edges.sort((a,b)=>a.a[0]-b.a[0]);
  let next=0;
  const active=new Set<Boundary>();
  for(let i=1;i<endpoints.length;i++){
    const left=endpoints[i-1],right=endpoints[i];
    while(next<edges.length&&edges[next].a[0]<=left)active.add(edges[next++]);
    for(const edge of active)if(edge.b[0]<=left)active.delete(edge);
    const lines=linesFor(active,left,right,eps);
    const cuts=cutsFor(lines,right-left,eps);
    for(let j=1;j<cuts.length;j++){
      const width=cuts[j]-cuts[j-1],x=cuts[j-1]+width/2;
      // Between consecutive intersections the ordering changes only locally.
      // Reuse the previous order instead of allocating and sorting a fresh row.
      for(let k=0;k<lines.length;k++){
        const line=lines[k];
        line.sample=line.y+x*line.slope;
        let m=k;
        while(m&&lines[m-1].sample>line.sample){
          lines[m]=lines[m-1];
          m--;
        }
        lines[m]=line;
      }
      let depth=0,expected=0;
      const members=onStack?new Set<number>():undefined;
      for(let k=0;k<lines.length;k++){
        const line=lines[k];
        if(members&&line.owners)for(const id of line.owners){
          if(!members.delete(id))members.add(id);
        }
        depth+=line.layers;
        expected+=line.target;
        if(k+1===lines.length)break;
        const upper=lines[k+1],height=upper.sample-line.sample;
        if(height<=eps*Math.min(line.metric,upper.metric))continue;
        if(depth<0||expected<0)throw Error('字形截线层数异常。');
        if(!depth&&!expected)continue;
        // Midpoint integration is exact for this affine trapezoid.
        visit(height*width,depth,expected,left+x,line.sample+height/2);
        if(members&&members.size>=3)onStack!(members);
      }
      if(depth!==0||expected!==0)throw Error('字形截线边界未闭合。');
    }
  }
  return perimeter;
}
