import {Position,type XYPosition as Point} from '@xyflow/react';
import type {Port,Wire} from '../../tutorial/author/graph';

interface Box extends Point {width:number;height:number}
export interface RoutingNode extends Box {id:string;ports:Port[]}
export interface Dock extends Box {
  id:string;type:'source'|'target';position:Position;port:Port;wire?:Wire;
}
export interface Route {
  source:Dock;target:Dock;path:string;label:Box & {lines:string[]};
}
const {Left,Right,Top,Bottom}=Position;
const normal={
  [Left]:{x:-1,y:0},[Right]:{x:1,y:0},[Top]:{x:0,y:-1},[Bottom]:{x:0,y:1},
};
const horizontal=(side:Position)=>side===Left||side===Right;
const center=(box:Box)=>({x:box.x+box.width/2,y:box.y+box.height/2});
const push=(p:Point,side:Position,d:number)=>({x:p.x+d*normal[side].x,y:p.y+d*normal[side].y});
const size=13;

// Coordinates of a handle's bounding box, relative to its node. React Flow uses
// the same boxes for its connection preview, hit testing and endpoint lookup.
function dock(node:RoutingNode,port:Port,position:Position,id:string,wire?:Wire):Dock{
  const {width,height}=node,side=normal[position];
  return {port,id,wire,position,type:port.direction==='in'?'target':'source',width:size,height:size,
    x:((1+side.x)*width-size)/2,y:((1+side.y)*height-size)/2};
}
function tip(n:RoutingNode,d:Dock){
  const p=push(center(d),d.position,size/2);
  return {x:n.x+p.x,y:n.y+p.y};
}

type Curve=[Point,Point,Point,Point];
type Shape=[source:Position,target:Position,bend:number,endBend?:number];
function curve(a:Point,b:Point,[source,target,bend,endBend=bend]:Shape):Curve{
  const reach=(side:Position,factor:number)=>source===target?factor:
    Math.max(5,Math.abs(horizontal(side)?a.x-b.x:a.y-b.y)*factor);
  return [a,push(a,source,reach(source,bend)),push(b,target,reach(target,endBend)),b];
}
function at([a,b,c,d]:Curve,t:number){
  const s=1-t,p=s*s*s,q=3*s*s*t,r=3*s*t*t,u=t*t*t;
  return {x:p*a.x+q*b.x+r*c.x+u*d.x,y:p*a.y+q*b.y+r*c.y+u*d.y};
}
function path([a,b,c,d]:Curve){
  return 'M'+a.x+' '+a.y+' C'+b.x+' '+b.y+' '+c.x+' '+c.y+' '+d.x+' '+d.y;
}

function bounds([a,b,c,d]:Curve):Box{
  const x=Math.min(a.x,b.x,c.x,d.x),y=Math.min(a.y,b.y,c.y,d.y);
  return {x,y,width:Math.max(a.x,b.x,c.x,d.x)-x,height:Math.max(a.y,b.y,c.y,d.y)-y};
}

// Large diagrams are usually long in one direction. Group obstacles along
// that axis so a local drag does not test each curve against every card.
function obstacles<T>(wide:boolean){
  const all:T[]=[],long:T[]=[],bands=new Map<number,T[]>();
  const first=(r:Box)=>Math.floor(((wide?r.x:r.y)-10)/256);
  const last=(r:Box)=>Math.floor(((wide?r.x+r.width:r.y+r.height)+10)/256);
  function add(item:T,r:Box){
    all.push(item);
    const start=first(r),span=last(r)-start;
    if(!(span<64)){long.push(item);return;}
    for(let i=0;i<=span;i++){
      const band=bands.get(start+i)??[];
      band.push(item);bands.set(start+i,band);
    }
  }
  function some(r:Box,check:(item:T)=>boolean){
    const start=first(r),span=last(r)-start;
    if(!(span<64))return all.some(check);
    if(long.some(check))return true;
    for(let i=0;i<=span;i++)if(bands.get(start+i)?.some(check))return true;
    return false;
  }
  return {add,some};
}
type Obstacles<T>=ReturnType<typeof obstacles<T>>;

// A cubic stays within its control polygon. Discard distant boxes first,
// then subdivide only the pieces close to an obstacle.
function hits(c:Curve,n:Box,pad=9,depth=0):boolean{
  if(c.every(p=>p.x<n.x-pad)||c.every(p=>p.x>n.x+n.width+pad)||
     c.every(p=>p.y<n.y-pad)||c.every(p=>p.y>n.y+n.height+pad))return false;
  if(depth===6)return true;
  const half=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const ab=half(c[0],c[1]),bc=half(c[1],c[2]),cd=half(c[2],c[3]);
  const l=half(ab,bc),r=half(bc,cd),m=half(l,r);
  return hits([c[0],ab,l,m],n,pad,depth+1)||hits([m,r,cd,c[3]],n,pad,depth+1);
}

function chooseSides(a:RoutingNode,b:RoutingNode,nodes:Obstacles<RoutingNode>){
  const from=center(a),to=center(b),dx=to.x-from.x,dy=to.y-from.y;
  const gapX=Math.abs(dx)-(a.width+b.width)/2,gapY=Math.abs(dy)-(a.height+b.height)/2;
  const h=dx>0?Right:Left,v=dy>0?Bottom:Top,oppositeH=dx>0?Left:Right,oppositeV=dy>0?Top:Bottom;
  const options:Shape[]=[];
  // Prefer facing sides along the longer axis. A short gap cannot fit two
  // handles, an arrow and a label, so also try a bow outside both cards.
  if(gapX>=50)options.push([h,oppositeH,.46]);
  if(gapY>=32){
    const vertical:Shape=[v,oppositeV,.46];
    if(Math.abs(dy)>Math.abs(dx))options.unshift(vertical);else options.push(vertical);
  }
  if(gapX>0&&gapY>0){
    options.push([v,oppositeH,.56],[h,oppositeV,.56]);
    // An obstacle next to just one end often leaves a clear corridor along
    // the other axis. Bend closer to that end before detouring outside.
    for(const [s,t] of options.slice())options.push([s,t,.9,.16],[s,t,.16,.9],[s,t,.25]);
  }
  const sides=Math.abs(dx)>Math.abs(dy)?[Top,Bottom]:[Left,Right];
  for(const reach of [84,160,320,560])for(const side of sides)options.push([side,side,reach]);
  for(const option of options){
    const [s,t]=option;
    const start=push(from,s,((horizontal(s)?a.width:a.height)+size)/2);
    const end=push(to,t,((horizontal(t)?b.width:b.height)+size)/2);
    const candidate=curve(start,end,option);
    if(!nodes.some(bounds(candidate),n=>n!==a&&n!==b&&hits(candidate,n)))return option;
  }
  return options[0];
}

function distribute(node:RoutingNode,ports:Dock[],boxes:Map<string,RoutingNode>){
  for(const side of [Left,Right,Top,Bottom]){
    const group=ports.filter(p=>p.position===side);
    if(group.length<2)continue;
    const across=horizontal(side)?'y':'x';
    const order=(p:Dock)=>{
      if(!p.wire)return Infinity;
      return center(boxes.get((p.type==='source'?p.wire.to:p.wire.from).node)!)[across];
    };
    // Sort both ends identically for parallel and reverse edges. A shared
    // semantic port may own several draggable handles on different sides.
    const connected=group.filter(p=>p.wire).sort((p,q)=>order(p)-order(q)||p.wire!.id.localeCompare(q.wire!.id));
    // Keep empty handles in the same relative order as the port list.
    const rank=new Map(node.ports.map((p,i)=>[p,i]));
    group.sort((p,q)=>rank.get(p.port)!-rank.get(q.port)!);
    const span=horizontal(side)?node.height:node.width;
    const spacing=Math.min(48,(span-30)/(group.length-1));
    let next=0;
    group.forEach((original,i)=>{
      const p=original.wire?connected[next++]:original;
      p[across]+=spacing*(i-(group.length-1)/2);
    });
  }
}

function placeLabel(text:string,c:Curve,nodes:Obstacles<RoutingNode>,occupied:Obstacles<Box>,curves:Obstacles<Curve>){
  const layouts=[[text]];
  if(text.includes(' · '))layouts.push(text.split(' · '));
  let best:Route['label']|undefined,penalty=Infinity;
  // Labels are centered on the curve, and long branch/debug captions can
  // stack at their semantic separators in the narrow gap between cards.
  for(const lines of layouts){
    const width=10+Math.max(...lines.map(line=>line.replace(/[^\x00-\xff]/g,'xx').length*5.65));
    const height=lines.length*15+5;
    // In a tight fan, the line can pass through the side of its own caption.
    for(const offset of [0,.45,-.45]){
      for(const t of [.5,.45,.55,.4,.6,.3,.7,.2,.8]){
        const point=at(c,t);
        point.x+=width*offset;
        const box={...point,width,height,lines},rect={x:point.x-width/2,y:point.y-height/2,width,height};
        const overlaps=(b:Box)=>Math.abs(point.x-b.x-b.width/2)<(width+b.width)/2+3&&Math.abs(point.y-b.y-b.height/2)<(height+b.height)/2+3;
        const cost=(nodes.some(rect,overlaps)?100:0)+(occupied.some(rect,overlaps)?30:0)+
          (curves.some(rect,other=>other!==c&&hits(other,rect,3))?10:0);
        if(cost<penalty){best=box;penalty=cost;}
        if(!cost)break;
      }
      if(!penalty)break;
    }
    if(!penalty)break;
  }
  const label=best!;
  const rect={...label,x:label.x-label.width/2,y:label.y-label.height/2};
  occupied.add(rect,rect);
  return label;
}

export function routeGraph(nodes:RoutingNode[],wires:Wire[]){
  const boxes=new Map(nodes.map(n=>[n.id,n])),handles=new Map<string,Dock[]>(),routes=new Map<string,Route>();
  const left=Math.min(...nodes.map(n=>n.x)),right=Math.max(...nodes.map(n=>n.x+n.width));
  const top=Math.min(...nodes.map(n=>n.y)),bottom=Math.max(...nodes.map(n=>n.y+n.height));
  const wide=right-left>bottom-top;
  const cards=obstacles<RoutingNode>(wide),curves=obstacles<Curve>(wide),occupied=obstacles<Box>(wide);
  const attached=new Map<Port,number>();
  function attach(n:RoutingNode,p:Port,position:Position,w?:Wire){
    const count=attached.get(p)??0;
    const d=dock(n,p,position,count?p.id+'#'+count:p.id,w);
    handles.get(n.id)!.push(d);
    attached.set(p,count+1);
    return d;
  }
  for(const n of nodes){handles.set(n.id,[]);cards.add(n,n);}
  const placed=wires.flatMap(w=>{
    const a=boxes.get(w.from.node),b=boxes.get(w.to.node);
    const output=a?.ports.find(p=>p.id===w.from.port),input=b?.ports.find(p=>p.id===w.to.port);
    if(!a||!b||!output||!input)return [];
    const shape=chooseSides(a,b,cards);
    const source=attach(a,output,shape[0],w),target=attach(b,input,shape[1],w);
    return [{w,a,b,source,target,shape}];
  });
  for(const n of nodes){
    for(const p of n.ports)if(!attached.has(p))attach(n,p,p.direction==='in'?Left:Right);
    distribute(n,handles.get(n.id)!,boxes);
  }
  const paths=placed.map(({a,b,source,target,shape})=>{
    const c=curve(tip(a,source),tip(b,target),shape);
    curves.add(c,bounds(c));
    return c;
  });
  // React Flow fits the node rectangles only. Reserve the space used by
  // outer curves and their captions for both fit-to-view controls.
  let extraX=0,extraY=0;
  function include(p:Point,rx=0,ry=0){
    extraX=Math.max(extraX,left-p.x+rx,p.x+rx-right);
    extraY=Math.max(extraY,top-p.y+ry,p.y+ry-bottom);
  }
  placed.forEach(({w,source,target},i)=>{
    const c=paths[i];
    const label=placeLabel(w.label??'',c,cards,occupied,curves);
    for(const p of c)include(p);
    include(label,label.width/2,label.height/2);
    routes.set(w.id,{source,target,path:path(c),label});
  });
  const padding={x:Math.max(.14,2*(extraX+16)/(right-left)),y:Math.max(.14,2*(extraY+16)/(bottom-top))};
  return {handles,routes,padding};
}
