import type {Point,Segment} from '../core/types';
import type {NumberOrigamiModel} from './numberOrigamiPaper';
import type {NumberNet} from './numberObliqueNet';
import {radicalValue,type TurnCoord} from './numberObliqueRadical';
import {markedCoordinate} from './numberOrigamiDisplay';

type Guide=[number,number,number,number];
export type NumberMark={
  id:string;
  point:Point;
  kind:'center'|'half'|'bisector'|'other';
  straight?:boolean;
  formula:string;
  how:string;
  guides:Guide[];
};

type Exact=[TurnCoord,TurnCoord];
type Neighbor={point:Point;segment:Segment};
type Pin={point:Point;neighbors:Map<string,Neighbor>;exact?:Exact};
type Instruction=Pick<NumberMark,'kind'|'how'|'guides'|'straight'>;
const label=(point:Point)=>'('+point.join()+')';
const integral=(point:Point)=>point.every(Number.isInteger);
const line=(a:Point,b:Point):Guide=>[...a,...b];
const axes=(vertical:number,u:number,v:number):Point=>vertical?[v,u]:[u,v];

// Inspect the unfolded CP, including the ends of subdivided paper edges.
// Neither mesh vertices nor the folded (u,v) coordinates are marking points.
function* offGrid({doc,divisions}:NumberOrigamiModel,side=divisions){
  const unit=doc.paper.width/side;
  const grid=([x,y]:Point):Point=>[x/unit,y/unit];
  for(const segment of doc.segments){
    if(segment.assignment==='A')continue;
    const p=grid(segment.a),q=grid(segment.b);
    if(!integral(p))yield {point:p,neighbor:q,segment};
    if(!integral(q))yield {point:q,neighbor:p,segment};
  }
}

export function allNumberPointsIntegral(model:NumberOrigamiModel):boolean{
  // Only the eligibility check uses the finer pitch. Labels and local
  // subdivision lines always refer to the original numbered grid.
  return !!offGrid(model,model.markingDivisions).next().done;
}

/** Keep the numbered sheet independent of its optional positioning aid.
 * Revalidate after a change to the crease assignments or the layer order. */
export function withNumberMarking(model:NumberOrigamiModel,precision:number):NumberOrigamiModel{
  const side=model.divisions;
  if(precision!==side&&precision!==2*side)throw Error('定位精度与方纸等分不符。');
  const doc={...model.doc,metadata:{...model.doc.metadata,numberMarking:{version:1,precision}}};
  const result={...model,doc,markingDivisions:precision};
  if(!allNumberPointsIntegral(result))throw Error('存在无法按所选网格定位的折点。');
  return result;
}

function pins(model:NumberOrigamiModel){
  const byPoint=new Map<string,Pin>();
  for(const {point,neighbor,segment} of offGrid(model)){
    const key=point.join(),pin=byPoint.get(key)??{point,neighbors:new Map<string,Neighbor>()};
    pin.neighbors.set(neighbor.join(),{point:neighbor,segment});
    byPoint.set(key,pin);
  }
  const data=model.doc.metadata?.numberOrigami as (NumberNet&{version:number})|undefined;
  if(data?.version===3)for(const [,[x,y]] of data.turns??[]){
    // Match the original coefficients to a live endpoint, without rounding
    // nearby points or treating a turn of the folded surface as a CP pin.
    if(!x[1]&&!y[1])continue;
    const pin=byPoint.get([radicalValue(x),radicalValue(y)].join());
    if(pin)pin.exact=[x,y];
  }
  return [...byPoint.values()].sort((a,b)=>a.point[1]-b.point[1]||a.point[0]-b.point[0])
    .map(pin=>({...pin,straight:straightSplit(pin),kind:gridKind(pin.point)}));
}

function gridKind([x,y]:Point){
  if(!Number.isInteger(x*2)||!Number.isInteger(y*2))return 'other';
  return Number.isInteger(x)||Number.isInteger(y)?'half':'center';
}

function straightSplit({point:[x,y],neighbors}:Pin){
  if(neighbors.size!==2)return false;
  const [{point:[a,b],segment:s},{point:[u,v],segment:t}]=neighbors.values();
  return s.assignment===t.assignment&&s.angle===t.angle&&
    (a-x)*(v-y)===(b-y)*(u-x)&&(a-x)*(u-x)+(b-y)*(v-y)<0;
}

// Each midpoint needs only one of its two adjoining cells. Reuse an
// existing centre cross first, then share lines between adjacent midpoints.
function midpointLine([x,y]:Point,side:number,drawn?:Map<string,Guide>):Guide{
  const vertical=Number(!Number.isInteger(x)),along=vertical?y:x,fixed=vertical?x:y;
  const at=(t:number)=>axes(vertical,t,fixed);
  const previous=line(at(along-1),at(along));
  if(along===side||drawn?.has(previous.join()))return previous;
  return line(at(along),at(along+1));
}

function centerCross([x,y]:Point):Guide[]{
  return [[x-.5,y,x+.5,y],[x,y-.5,x,y+.5]];
}

function localLines(entries:ReturnType<typeof pins>,side:number){
  const lines=new Map<string,Guide>(),midpoints:Point[]=[];
  const add=(g:Guide)=>lines.set(g.join(),g);
  for(const pin of entries){
    if(pin.straight)continue;
    if(pin.kind==='half')midpoints.push(pin.point);
    if(pin.kind==='center')centerCross(pin.point).forEach(add);
  }
  for(const point of midpoints)add(midpointLine(point,side,lines));
  return lines;
}

export function numberSubdivisionGuides(model:NumberOrigamiModel):Guide[]{
  return [...localLines(pins(model),model.divisions).values()];
}

export type NumberMarkCell={x:number;y:number;horizontal:boolean;vertical:boolean;ids:string[]};
function markingCells(local:Map<string,Guide>|undefined,points:NumberMark[]){
  const cells=new Map<string,NumberMarkCell>();
  if(!local?.size)return [];
  const byLine=new Map<string,NumberMarkCell>();
  for(const [key,[a,b,u,v]]of local){
    const x=Math.floor(Math.min(a,u)),y=Math.floor(Math.min(b,v)),name=x+','+y;
    const cell: NumberMarkCell=cells.get(name)??{x,y,horizontal:false,vertical:false,ids:[]};
    if(a===u)cell.vertical=true;
    if(b===v)cell.horizontal=true;
    cells.set(name,cell);
    byLine.set(key,cell);
  }
  // Several points on cell edges may share a construction with the centre.
  for(const p of points)for(const g of p.guides){
    const cell=byLine.get(g.join());
    if(cell&&!cell.ids.includes(p.id))cell.ids.push(p.id);
  }
  return [...cells.values()].sort((a,b)=>a.y-b.y||a.x-b.x);
}

function gridInstruction([x,y]:Point,side:number,local?:Map<string,Guide>):Instruction{
  const a=Math.floor(x),b=Math.floor(y);
  if(x!==a&&y!==b&&local)return {
    kind:'center',how:'将左上角为 '+label([a,b])+' 的方格横竖各对半，取两条中线的交点。',
    guides:centerCross([x,y]),
  };
  if(x!==a&&y!==b)return {
    kind:'center',how:'在左上角为 '+label([a,b])+' 的方格内，取两条对角线的交点。',
    guides:[[a,b,a+1,b+1],[a+1,b,a,b+1]],
  };
  const end:Point=[Math.ceil(x),Math.ceil(y)];
  return {kind:'half',how:'将 '+label([a,b])+' 与 '+label(end)+' 对折重合，取中点。',
    guides:[line([a,b],end),midpointLine([x,y],side,local)]};
}

// A constant grid coordinate or a diagonal fixes the second line. Compare
// the √2 coefficients exactly, including for the two diagonal directions.
function crossing(point:Point,[[cx,dx],[cy,dy]]:Exact,side:number){
  const [x,y]=point;
  if(!dx||!dy){
    const horizontal=Number(!dy),v=horizontal?y:x,u=Math.floor(horizontal?x:y);
    const name=v===0?(horizontal?'上纸边':'左纸边'):v===side?(horizontal?'下纸边':'右纸边'):
      (horizontal?'横线 y=':'竖线 x=')+v;
    const guide:Guide=horizontal?[u,v,u+1,v]:[v,u,v,u+1];
    return {name,guide};
  }
  if(Math.abs(dx)!==Math.abs(dy))return;
  const sign=dx===dy?1:-1,step=(cx-cy)%2 ? .5 : 1;
  const u=Math.floor(x/step)*step,v=(cy-sign*cx)/2+sign*u;
  const a:Point=[u,v],b:Point=[u+step,v+sign*step];
  return {name:label(a)+' 到 '+label(b)+' 的对角线',guide:line(a,b)};
}

type Anchor={point:Point;exact:Exact;id:string};
function bisect({point,neighbors,exact}:Pin,side:number,known:Anchor[]):Instruction|undefined{
  if(!exact)return;
  const cross=crossing(point,exact,side);
  if(!cross)return;
  const candidates:{origin:Point;name:string;vertical:number;distance:number;priority:number}[]=[];
  for(const vertical of [0,1]){
    const [[c,d],[e,f]]=[exact[vertical],exact[1-vertical]];
    const add=(origin:Point,name:string)=>{
      if(origin.some(v=>v<0||v>side))return;
      const distance=Math.hypot(point[0]-origin[0],point[1]-origin[1]);
      const priority=(neighbors.has(origin.join())?0:2)+(integral(origin)?0:1);
      candidates.push({origin,name,vertical,distance,priority});
    };
    // In major/minor coordinates, solve v−b = ±(√2−1)(u−a)
    // for a half-grid origin (a,b) by equating both coefficients.
    for(const s of [-1,1]){
      const origin=axes(vertical,(c-d-s*f)/2,(e+f-s*d)/2);
      add(origin,label(origin));
    }
    // Near a paper corner both grid origins can fall outside the sheet.
    // A previously marked endpoint on the adjacent edge may be the apex.
    for(const {point:origin,exact:q,id} of known){
      if(!neighbors.has(origin.join()))continue;
      const a=c-q[vertical][0],b=d-q[vertical][1];
      const h=e-q[1-vertical][0],k=f-q[1-vertical][1];
      if([-1,1].some(s=>h===s*(2*b-a)&&k===s*(a-b)))add(origin,id);
    }
  }
  const first=candidates.sort((a,b)=>a.priority-b.priority||a.distance-b.distance)[0];
  if(!first)return;
  const {origin,name,vertical}=first,[x,y]=origin;
  const sx=Math.sign(point[0]-x),sy=Math.sign(point[1]-y);
  const left=sx<0?'左':'右',up=sy<0?'上':'下',axis=vertical?up:left;
  const length=Math.min(1,sx<0?x:side-x,sy<0?y:side-y);
  return {
    kind:'bisector',
    how:'从 '+name+' 平分向'+axis+'与'+left+up+'的 45° 角，交'+cross.name+'。',
    guides:[
      [x,y,x+(vertical?0:sx*length),y+(vertical?sy*length:0)],
      [x,y,x+sx*length,y+sy*length],line(origin,point),cross.guide,
    ],
  };
}

function measure(point:Point,exact:Exact,side:number):Instruction{
  const guides:Guide[]=[],steps:string[]=[];
  const both=!!exact[0][1]&&!!exact[1][1];
  for(const axis of [0,1]){
    const [c,d]=exact[axis];
    if(!d)continue;
    const fixed=both?0:point[1-axis],base=c/2,start=Math.max(0,Math.min(side,base));
    const at=(v:number)=>axes(axis,v,fixed);
    const size=Math.abs(d)/2,sign=Math.sign(d),to=point[axis]+(start-base);
    const dir=(s:number)=>axis?(s>0?'下':'上'):(s>0?'右':'左');
    const back=base===start?'':'，再向'+dir(base-start)+'回量 '+Math.abs(base-start)+' 格';
    steps.push('从 '+label(at(start))+' 向'+dir(sign)+'量 '+size+'×'+size+' 格对角线长'+back);
    const offset=fixed+size<=side?size:-size;
    const fits=to>=0&&to<=side&&fixed+offset>=0;
    if(fits){
      guides.push(line(at(start),axes(axis,start+sign*size,fixed+offset)),line(at(start),at(to)));
    }
    if(base!==start||!fits)guides.push(line(at(fits?to:start),at(point[axis])));
    if(both)guides.push(line(at(point[axis]),point));
  }
  return {kind:'other',how:steps.join('，')+(both?'，过两点分别作竖线和横线取交点。':'。'),guides};
}

function fractional([x,y]:Point):Instruction{
  const a=Math.floor(x),b=Math.floor(y);
  const part=(v:number)=>{
    for(let n=2;n<=100;n++){
      const k=Math.round(v*n);
      if(k/n===v)return (k%n)+'/'+n;
    }
    return String(v-Math.floor(v));
  };
  const steps:string[]=[],guides:Guide[]=[];
  if(x!==a){steps.push('向右取 '+part(x)+' 格');guides.push([a,b,x,b]);}
  if(y!==b){steps.push('向下取 '+part(y)+' 格');guides.push([x,b,x,y]);}
  return {kind:'other',how:'从 '+label([a,b])+' 起，'+steps.join('，再')+'。',guides};
}

function markId(index:number){
  let id='';
  for(let n=index+1;n>0;n=Math.floor((n-1)/26))id=String.fromCharCode(65+(n-1)%26)+id;
  return id;
}

export function numberMarkingGuide(model:NumberOrigamiModel){
  const side=model.divisions,points:NumberMark[]=[],known:Anchor[]=[];
  const add=({point,exact}:Pin,instruction:Instruction)=>{
    const id=markId(points.length),formula=exact?'('+exact.map(markedCoordinate).join()+')':label(point);
    points.push({id,point,formula,...instruction});
    if(exact)known.push({point,exact,id});
  };
  const entries=pins(model),local=(model.markingDivisions??side)>side?localLines(entries,side):undefined;
  const half:Pin[]=[],centers:Pin[]=[],other:Pin[]=[],straight:Pin[]=[];
  for(const pin of entries){
    if(pin.straight){straight.push(pin);continue;}
    const instruction=bisect(pin,side,[]);
    if(instruction)add(pin,instruction);
    else if(pin.kind==='other')other.push(pin);
    else (pin.kind==='center'?centers:half).push(pin);
  }
  for(const pin of other){
    add(pin,pin.exact?bisect(pin,side,known)??measure(pin.point,pin.exact,side):fractional(pin.point));
  }
  for(const pin of [...half,...centers])add(pin,gridInstruction(pin.point,side,local));
  const names={bisector:'角平分线',other:'其他',half:'半格',center:'格心'};
  const counts=new Map<NumberMark['kind'],number>();
  for(const {kind} of points)counts.set(kind,(counts.get(kind)??0)+1);
  for(const pin of straight){
    add(pin,{kind:gridKind(pin.point),straight:true,how:'直线中途的分段点，连通两端即可，无需单独取点。',guides:[]});
  }
  const integer=!points.length;
  const detail=[...counts].map(([kind,n])=>names[kind]+' '+n);
  if(straight.length)detail.push('直线中途 '+straight.length+' 个免取');
  const needed=points.length-straight.length;
  const origin=!needed?'连续打线即可，无需对半':local?.size&&entries.every(pin=>pin.kind!=='other')?
    '局部对半':'需取 '+needed+' 个非整格点';
  const summary=integer?'全部端点均在整格点':[origin,...detail].join(' · ');
  // Count physical cells, not endpoints or strokes. Two centre lines and
  // the half-points at their ends can all be marked in the same cell.
  const cells=markingCells(local,points);
  return {integer,points,summary,cells,subdividedCells:cells.length};
}
