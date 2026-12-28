import {hasMaterialTopology} from '../core/materialTopology';
import {defaultAngle,validateDoc,type Doc,type Point,type Segment} from '../core/types';

// A 26-cell crop sits at the top right of a 48-cell square. A half cell
// represents diagonal crossings exactly. Index points in (x,y) order.
const paper=300,size=96,crop=52,offset=size-crop,step=paper/size,stride=size+1;
const gridRoundoff=32*Number.EPSILON*crop;
const index=(x:number,y:number)=>x*stride+y;
const x=(p:number)=>Math.floor(p/stride),y=(p:number)=>p%stride;
const point=(p:number):Point=>[x(p)*step,y(p)*step];
const rotate=(p:number)=>index(size-y(p),x(p));
const unrotate=(p:number)=>index(y(p),size-x(p));
const key=(a:number,b:number)=>Math.min(a,b)*stride*stride+Math.max(a,b);
type Edge={a:number;b:number;ink:'M'|'V'|'B';shared?:boolean};
type Grid=Map<number,Edge>;

function basis(doc:Doc):Grid {
  validateDoc(doc);
  if(hasMaterialTopology(doc))throw Error('角花不支持独立材料拓扑。');
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const s of doc.segments)if(s.assignment==='B')for(const [u,v] of [s.a,s.b]){
    left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
  }
  const scale=crop/(right-left);
  if(!(scale>0&&Number.isFinite(scale))||Math.abs((bottom-top)*scale-crop)>gridRoundoff)
    throw Error('角花需要完整的正方形纸边。');
  function coord(n:number){
    const k=Math.round(n);
    if(k<0||k>crop||Math.abs(k-n)>gridRoundoff)throw Error('角花折线须在 26 格纸内的半格点上。');
    return k;
  }
  const grid=new Map<number,Edge>(),border=new Set<number>();
  for(const {a,b,assignment:ink,angle} of doc.segments){
    if(ink==='A')continue;
    if(ink!=='B'&&ink!=='M'&&ink!=='V')throw Error('角花只支持山线、谷线和纸边。');
    if(ink!=='B'&&angle!==defaultAngle(ink))throw Error('角花山谷须使用对应的 180° 平折角。');
    const u=coord((a[0]-left)*scale),v=coord((a[1]-top)*scale);
    const du=coord((b[0]-left)*scale)-u,dv=coord((b[1]-top)*scale)-v;
    const length=Math.max(Math.abs(du),Math.abs(dv));
    if(!length||du&&dv&&(Math.abs(du)!==Math.abs(dv)||(u+v)%2!==0))
      throw Error('角花须使用横线、竖线或整格的 45° 斜线。');
    const onEdge=!du&&(u===0||u===crop)||!dv&&(v===0||v===crop);
    if(onEdge!==(ink==='B'))throw Error('角花有内部纸边或折线与纸边重合。');
    const delta=index(du/length,dv/length);
    let p=index(offset+u,v);
    for(let j=0;j<length;j++){
      const q=p+delta,id=key(p,q);
      if(border.has(id)||grid.has(id))throw Error('单元内存在重复或冲突的线段。');
      if(ink==='B')border.add(id);
      else grid.set(id,{a:p,b:q,ink});
      p=q;
    }
  }
  if(border.size!==4*crop)throw Error('角花纸边不完整。');
  // A line exactly on the neighbouring crop boundary has only one owner.
  // Every edge strictly inside a strip must coincide with the rotated copy.
  let leftJoin=false,bottomJoin=false;
  for(const {a,b,ink} of grid.values()){
    if(x(a)+x(b)<2*crop){
      if(grid.get(key(rotate(a),rotate(b)))?.ink!==ink)throw Error('左侧搭接带的折线或山谷不一致。');
      leftJoin=true;
    }
    if(y(a)+y(b)>2*offset){
      if(grid.get(key(unrotate(a),unrotate(b)))?.ink!==ink)throw Error('下侧搭接带的折线或山谷不一致。');
      bottomJoin=true;
    }
  }
  if(!leftJoin||!bottomJoin)throw Error('角花缺少四格搭接带。');
  return grid;
}

export function isCornerBasis(cp:Doc):boolean {
  try{basis(cp);return true;}catch{return false;}
}

// Include the first step entering each strip, so matching only the interior
// of the overlap cannot hide a missing or reversed incident ray.
function seam(grid:Grid):Grid {
  return new Map([...grid].filter(([,s])=>Math.min(x(s.a),x(s.b))<=crop||Math.max(y(s.a),y(s.b))>=offset));
}

/** Walk chains of collinear degree-two vertices. Keep all true crossings. */
function segments(grid:Grid,prefix:string):Segment[]{
  const nodes=new Map<number,number[]>();
  function link(a:number,b:number){
    const row=nodes.get(a);
    if(row)row.push(b);else nodes.set(a,[b]);
  }
  for(const {a,b} of grid.values()){link(a,b);link(b,a);}
  function through(p:number){
    const row=nodes.get(p)!;
    return row.length===2&&row[0]+row[1]===2*p&&grid.get(key(p,row[0]))!.ink===grid.get(key(p,row[1]))!.ink;
  }
  const result:Segment[]=[];
  for(const a of [...nodes.keys()].sort((a,b)=>a-b)){
    if(through(a))continue;
    for(const next of nodes.get(a)!.sort((a,b)=>a-b)){
      if(next<a)continue;
      const {ink}=grid.get(key(a,next))!;
      let b=next;
      while(through(b))b+=next-a;
      result.push({id:prefix+result.length,a:point(a),b:point(b),assignment:ink,angle:defaultAngle(ink)});
    }
  }
  return result;
}

export function assembleCorners(cells:Doc[][]):{cp:Doc;centers:Point[][];shared:Segment[]} {
  if(!Array.isArray(cells)||cells.length!==2||!cells.every(row=>Array.isArray(row)&&row.length===2))
    throw Error('角花需要 2 × 2 四个单元。');
  const grid:Grid=new Map(),cache=new Map<Doc,Grid>();
  let first:Grid|undefined;
  for(const [turn,[r,c]] of [[0,1],[1,1],[1,0],[0,0]].entries()){
    const doc=cells[r]?.[c];
    if(!doc)throw Error('角花缺少单元。');
    let source=cache.get(doc);
    if(!source){source=basis(doc);cache.set(doc,source);}
    const band=seam(source);
    const reference=first??=band;
    if(reference.size!==band.size||[...band].some(([id,s])=>reference.get(id)?.ink!==s.ink))
      throw Error('第 '+(r+1)+' 行第 '+(c+1)+' 列角花的搭接带或入线与右上角不一致。');
    for(let {a,b,ink} of source.values()){
      for(let i=0;i<turn;i++){a=rotate(a);b=rotate(b);}
      const id=key(a,b),prior=grid.get(id);
      if(!prior)grid.set(id,{a,b,ink});
      else if(prior.ink!==ink)throw Error('角花搭接处山谷冲突。');
      else prior.shared=true;
    }
  }
  for(let i=0;i<size;i++){
    let a=index(0,i),b=index(0,i+1);
    for(let k=0;k<4;k++){
      grid.set(key(a,b),{a,b,ink:'B'});
      a=rotate(a);b=rotate(b);
    }
  }
  const lines=segments(grid,'c');
  const cp={name:'四角花',paper:{width:paper,height:paper},segments:lines.filter(s=>s.assignment==='B').concat(lines.filter(s=>s.assignment!=='B'))};
  const axes=[crop*step/2,paper-crop*step/2];
  const centers=axes.map(v=>axes.map((u):Point=>[u,v]));
  return {cp,centers,shared:segments(new Map([...grid].filter(([,s])=>s.shared)),'shared')};
}
