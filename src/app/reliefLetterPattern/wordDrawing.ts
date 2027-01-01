import type {Doc,Point} from '../../core/types';
import {latinGlyph} from '../reliefAlphabet';
import {closeLetterBase,orientLetter} from '../reliefLetterBase';
import {reconstruct} from '../reliefVerification';
import {rectilinear} from './rectilinear';
import {bevelDrawing} from './bevelDrawing';
import {notch} from './notchDrawing';
import {add,sub,dot,cross,dot3,sub3,rect,clip,box,type Line,type Limit,type Vec3} from './geometry';

const eps=1e-7,side=168,advance=120,trim=24,blank=72;
const inner=(doc:Doc):Line[]=>doc.segments.filter(s=>s.assignment!=='B').map(({a,b,angle})=>({a,b,angle:angle!}));
const shift=(polys:Point[][],x:number)=>polys.map(p=>p.map(q=>add(q,[x,0])));
const mm=([x,y]:Point):Point=>[(x+1)*12,(y+1)*12];
const passthrough=(p:Point)=>p;
const offset=(p:Point)=>(q:Point)=>add(p,q);

function documentFor(lines:Line[],l:number,t:number,r:number,b:number):Doc{
  const rim=rect(0,0,r-l,b-t);
  const out=rim.map((a,i):Line=>({a,b:rim[(i+1)%4],angle:0}));
  const sheet={limits:box(l,t,r,b),lift:offset([-l,-t]),sign:1};
  for(const s of lines){
    const q=clip(s,sheet);
    if(q&&Math.hypot(...sub(q.b,q.a))>eps)out.push(q);
  }
  return {schemaVersion:2,name:'单纸字母',paper:{width:r-l,height:b-t},segments:out.map((s,i)=>({
    ...s,id:'word-'+i,assignment:s.angle===0?'B':s.angle>0?'V':'M',
  }))};
}

// 一列横褶以压平后的基准线定位。队列中的正负号指示半宽反折朝哪边。
// 切角 O 的最外两列已经平移，必须从纸边反查，不能直接套用字形顶点。
interface Lane {y:number;span:number;direction:number}
function lanes(lines:Line[],x:number):Lane[]{
  const ends=lines.flatMap(({a,b,angle})=>[a,b].filter(p=>Math.abs(p[0]-x)<eps)
    .map(p=>({y:p[1],angle}))).sort((a,b)=>a.y-b.y);
  const result:Lane[]=[];
  let offset=0;
  for(let i=0;i<ends.length;i+=2){
    const a=ends[i],b=ends[i+1];
    if(!b||Math.abs(a.angle)!==180||a.angle!==-b.angle)
      throw Error('字母边缘没有成对的水平折回带。');
    const direction=Math.sign(a.angle),span=2*(b.y-a.y);
    result.push({direction,span,y:a.y-offset-(direction>0?span/2:0)});
    offset+=span;
  }
  return result;
}

// 补入一道空褶。把落在其半宽范围的原折线逐段映回三层纸，翻面层反号。
// 若原折线恰好沿空褶起点延伸，只保留与原纸同向且位于外侧的那一份。
export {insert as insertFlatBand};
function insert(lines:Line[],width:number,height:number,p:number,d:number,h:number){
  const next:Line[]=[];
  for(const [y,angle] of [[p+h/2,180],[p+(d>0?h:0),-180]])next.push({a:[0,y],b:[width,y],angle});
  const lo=Math.min(p,p+d*h/2),hi=Math.max(p,p+d*h/2);
  const slabs=[[0,p,1,0],[p,height,1,h],[lo,hi,-1,2*p+(d>0?h:0)],[lo,hi,1,d>0?0:h]];
  for(const s of lines){
    if(Math.abs(s.a[1]-p)<eps&&Math.abs(s.b[1]-p)<eps){
      const move=offset([0,d>0?0:h]);
      next.push({a:move(s.a),b:move(s.b),angle:s.angle});
      continue;
    }
    if(Math.abs(s.a[1]-p-d*h/2)<eps&&Math.abs(s.b[1]-p-d*h/2)<eps){
      const move=offset([0,d>0?h:0]);
      next.push({a:move(s.a),b:move(s.b),angle:s.angle});
      continue;
    }
    for(const [y,z,sign,delta] of slabs){
      const q=clip(s,{limits:box(0,y,width,z),lift:([x,v])=>[x,sign*v+delta],sign});
      if(q&&Math.hypot(...sub(q.b,q.a))>eps)next.push(q);
    }
  }
  return next;
}

function glyph(letter:string){
  const regions=latinGlyph(letter);
  const axis=regions.flat().every(r=>r.every(([x,y],i)=>x===r[(i+1)%r.length][0]||y===r[(i+1)%r.length][1]));
  const build=axis?rectilinear:bevelDrawing;
  const preset=build(regions,12,'low');
  const count=Math.round((preset.doc.paper.width-side)/preset.wall);
  return {count,at:(h:number)=>Math.abs(h-preset.wall)<1e-10?preset:build(regions,12,'low',h/(side+count*h))};
}

interface Block {width:number;height:number;lines:Line[];outline:Point[][]}

interface Selected extends Block {x:number}

// 每次只要求接缝两端同带。切角可使同一个字母左右的收褶位置不同。
// 已组合的一侧作为连续整片加入新空褶，保证旧接缝不会被新带截断。
function match(left:Block,right:Block,h:number){
  const a=lanes(left.lines,left.width),b=lanes(right.lines,0);
  const same=(x:Lane,y:Lane)=>Math.abs(x.y-y.y)<eps&&x.direction===y.direction&&Math.abs(x.span-y.span)<eps;
  const combined=a.concat(b.filter(t=>!a.some(r=>same(r,t))))
    .sort((x,y)=>Math.abs(x.y-y.y)>eps?x.y-y.y:x.direction-y.direction||x.span-y.span);
  function fill(block:Block,own:Lane[]){
    let {lines,height}=block;
    let added=0;
    for(const item of combined){
      if(!own.some(v=>same(item,v))){
        lines=insert(lines,block.width,height,item.y+added,item.direction,item.span);
        height+=item.span;
      }
      added+=item.span;
    }
    if(Math.abs(height-side-added)>eps)throw Error('相邻字母的空褶无法对齐。');
    return {...block,height,lines};
  }
  return {left:fill(left,a),right:fill(right,b),all:combined.map(t=>t.y*t.direction)};
}

function assemble(parts:Selected[],left:number,right:number,h:number,reverse=false):Block{
  if(!parts.length)return {width:right-left,height:side,lines:[],outline:[]};
  const blocks=parts.map((p,i)=>{
    // 纸边留白可以直接伸缩，字母两侧只有水平折线。
    const start=i===0?left:p.x+trim;
    const end=i+1===parts.length?right:parts[i+1].x+trim;
    const width=end-start+p.width-side,delta=p.x-start;
    const move=([x,y]:Point):Point=>[Math.abs(x)<eps?0:Math.abs(x-p.width)<eps?width:x+delta,y];
    const lines=p.lines.map(({a,b,angle})=>({a:move(a),b:move(b),angle}));
    return {width,height:p.height,lines,outline:shift(p.outline,p.x-left)};
  });
  if(reverse)blocks.reverse();
  return blocks.reduce((previous,current)=>{
    const {left:a,right:b}=reverse?match(current,previous,h):match(previous,current,h);
    const move=offset([a.width,0]);
    return {height:a.height,width:a.width+b.width,outline:a.outline.concat(b.outline),
      lines:a.lines.concat(b.lines.map(({a,b,angle})=>({a:move(a),b:move(b),angle})))};
  });
}

// V 的两边各有三对平行斜褶。取两侧都避开凸面的同一竖截线，直接从
// 折角重建每个交点的原纸纵坐标、沿线方向和折后平移量。
const cut=15.35,pad=10;
function notchSection(h:number,cut=15.35){
  const poly=latinGlyph('V')[0][0].map(mm);
  const raw=notch(poly,h,side,36,true);
  const doc=documentFor(inner(raw.doc),cut+36,36-pad,side-cut+36,side+36+pad);
  const work=raw.work.map(p=>p.map(q=>sub(q,[cut+36,36-pad])));
  const g=reconstruct(doc),xyz=orientLetter(g,{polys:raw.polys,h,work});
  const ports=g.cp.flatMap(([x,y],i)=>{
    if(Math.abs(x)>eps)return [];
    const edge=g.graph.edges_vertices.findIndex(([a,b],j)=>g.graph.edges_assignment[j]!=='B'&&(a===i||b===i));
    const q:Point=[xyz[i][0],xyz[i][1]],p:Point=[cut,y-pad];
    let slope=0,angle=0;
    if(edge>=0){
      const [a,b]=g.graph.edges_vertices[edge],v=sub(g.cp[a],g.cp[b]);
      slope=v[1]/v[0];angle=g.graph.edges_foldAngle[edge];
    }
    return [{p,q,d:sub(q,p),slope,angle}];
  }).sort((a,b)=>a.p[1]-b.p[1]);
  if(ports.length!==8||g.maxError>=eps)throw Error('V 的斜褶没有在接缝处闭合。');
  return {ports,poly,doc,work};
}
type Section=ReturnType<typeof notchSection>;

function seamPosition(v:number,h:number,{ports}:Section){
  const y=Math.abs(v),tip=y+Math.sign(v)*h/2;
  for(let j=0;j<ports.length;j+=2){
    const a=ports[j],b=ports[j+1];
    const min=Math.max(a.q[1],ports[j-1]?.q[1]??-Infinity);
    const max=Math.min(b.q[1],ports[j+2]?.q[1]??Infinity);
    if(Math.min(y,tip)>min+eps&&Math.max(y,tip)<max-eps)return y-a.d[1];
  }
  throw Error('相邻字母的横褶落在 V 的斜向反折带上。');
}

// 向外延伸 V 的三对斜褶。普通带只作平移，反向带还要沿入口反射。
// 先将整段字母折线送回相应纸层，再逐个裁到该层真正占据的半平面。
function wing(lines:Line[],part:Block,at:number,dir:number,section:Section,marks:number[],h:number,reach:number){
  const x=dir<0?cut:side-cut;
  const steps=section.ports.slice(1,-1).map(({p,slope,angle})=>{
    const y=p[1]+h*marks.filter(v=>v<p[1]).length;
    const a:Point=[x,y],n:Point=[dir*slope,1];
    lines.push({a,b:[x+dir*reach,y-slope*reach],angle});
    return {a,n};
  });
  const extend=(v:number,end:number)=>Math.abs(v)<eps?-trim:Math.abs(v-end)<eps?end+trim:v;
  for(let j=0;j<=steps.length;j++){
    const reverse=j%2!==0,d=section.ports[reverse?j-1:j].d;
    function lift([u,v]:Point){
      const q:Point=[at+extend(u,part.width)+dir*d[0],extend(v,part.height)-d[1]];
      if(!reverse)return q;
      const {a,n}=steps[j-1];
      return add(q,n,-2*dot(sub(q,a),n)/dot(n,n));
    }
    const limits:Limit[]=[[[x,0],[dir,0]]];
    if(j)limits.push([steps[j-1].a,steps[j-1].n]);
    if(j<steps.length)limits.push([steps[j].a,[-steps[j].n[0],-1]]);
    for(const {a,b,angle} of part.lines){
      const q=clip({a:lift(a),b:lift(b),angle},{limits,lift:passthrough,sign:reverse?-1:1});
      if(q&&Math.hypot(...sub(q.b,q.a))>eps)lines.push(q);
    }
  }
}

function ordinary(part:Block,width:number,wall:number){
  const doc=documentFor(part.lines,0,0,part.width,part.height);
  const g=reconstruct(doc),o=g.corner(0,0);
  const unit=(p:Vec3,n:number):Vec3=>{
    const v=sub3(p,o);
    if(Math.abs(Math.hypot(...v)-n)>eps)throw Error('字母拼接后底板长度不符。');
    return [v[0]/n,v[1]/n,v[2]/n];
  };
  const u=unit(g.corner(part.width,0),width),v=unit(g.corner(0,part.height),side),n=cross(u,v);
  if(Math.abs(dot3(u,v))>eps||g.maxError>eps)throw Error('字母接缝的折角无法闭合。');
  const vertices=g.coords.map((p):Vec3=>{
    const d=sub3(p,o);
    return [dot3(d,u),dot3(d,v),dot3(d,n)];
  });
  return {doc,g,vertices,outline:part.outline,footprint:{width,height:side},wall};
}

const extra=.83;
function withNotch(parts:Selected[],width:number,x:number,h:number){
  const before=assemble(parts.filter(o=>o.x<x),0,x+2*trim,h);
  const after=assemble(parts.filter(o=>o.x>x),x+advance,width,h,true);
  const {left,right,all}=match(before,after,h);
  const section=notchSection(h),{ports,poly}=section;
  const marks=all.map(v=>seamPosition(v,h,section));
  let middle=inner(section.doc);
  marks.forEach((y,i)=>{
    middle=insert(middle,side-2*cut,side+2*pad+i*h,y+pad+i*h,Math.sign(all[i]),h);
  });
  const move=offset([cut,-pad]);
  const lines=middle.map(({a,b,angle})=>({a:move(a),b:move(b),angle}));
  const origin=2*trim-left.width,reach=left.width+right.width+side;
  wing(lines,left,origin,-1,section,marks,h,reach);
  wing(lines,right,advance,1,section,marks,h,reach);
  const l=origin-ports[0].d[0]-extra,t=-ports[0].d[1]-extra;
  const r=advance+right.width+ports[0].d[0]+extra,b=left.height-ports[ports.length-1].d[1]+extra;
  const doc=documentFor(lines,l,t,r,b);
  const work=section.work.map(p=>p.map((q):Point=>{
    const [u,v]=move(q);
    return [u-l,v-t+h*marks.filter(y=>y<v).length];
  }));
  const base=closeLetterBase({doc,h,work,polys:[poly]},{left:-x,top:0,right:width-x,bottom:side});
  const outline=left.outline.concat(shift([poly],x),shift(right.outline,x+advance));
  return {...base,outline,wall:h};
}


// 两道独立的纵褶分别接入上、下两组相反山谷的斜褶。
// 正在转向的斜褶沿法线走过纵褶；其余斜褶随纸层镜像两次，方向不变。
// 纵褶每跨过一束转向线，局部宽度补偿该束两侧横向平移差的一半。
const pleat=.15;
function pairedV(h:number):Block{
  const cut=31-1.5*h;
  const {ports,doc,poly}=notchSection(h,cut);
  const rim=ports[0].d[0]+4*pleat*h,top=ports[0].d[1];
  const width=side+2*rim,height=side+top-ports[ports.length-1].d[1];
  const lines:Line[]=[];
  const put=(a:Point,b:Point,angle:number)=>lines.push({a,b,angle});
  const move=offset([cut+rim,top-pad]);
  const region={limits:box(0,0,width,height),lift:passthrough,sign:1};
  for(const {a,b,angle} of inner(doc)){
    const q=clip({a:move(a),b:move(b),angle},region);
    if(q)lines.push(q);
  }
  for(const dir of [-1,1]){
    const at=(x:number,y:number):Point=>[(dir===1?side:0)+rim+dir*x,y];
    let rays=ports.slice(1,-1).map(q=>({y:q.p[1]+top,slope:-q.slope,angle:q.angle}));
    let start=-cut;
    for(const [end,angle] of [[rim-trim-7,180],[rim-trim-3,-180]]){
      let w=h*pleat;
      let near=at(end-w,0),far=at(end,0);
      rays=rays.map((r,j)=>{
        const x=end-w,y=r.y+(x-start)*r.slope;
        const turn=(angle>0)===(j<2);
        const exit=y-(turn?0:w*r.slope);
        const a=at(x,y),b=at(end,exit);
        put(at(start,r.y),a,r.angle);
        put(a,b,-r.angle);
        put(near,a,-angle);put(far,b,angle);
        near=a;far=b;
        if(turn&&j%2===0)w+=(ports[j].d[0]-ports[j+2].d[0])/2;
        return {y:exit,slope:turn?0:r.slope,angle:r.angle};
      });
      put(near,at(end-w,height),-angle);put(far,at(end,height),angle);
      start=end;
    }
    for(const r of rays)put(at(start,r.y),at(rim,r.y),r.angle);
  }
  return {lines,width,height,outline:[poly]};
}

export function wordDrawing(text:string,rise:'low'|'high',heightRatio?:number){
  if(!/^[A-Z ]+$/.test(text)||!text.trim())throw Error('请输入大写英文字母。');
  const entries:{letter:string;x:number}[]=[],modules=new Map<string,ReturnType<typeof glyph>>();
  const repeated=text.indexOf('V')!==text.lastIndexOf('V');
  let pos=0,bands=0,slot:number|undefined;
  for(const letter of text){
    if(letter===' '){pos+=blank;continue;}
    if(letter==='V'){
      if(repeated)entries.push({letter,x:pos});
      else slot=pos;
    }else{
      if(!modules.has(letter))modules.set(letter,glyph(letter));
      bands+=modules.get(letter)!.count;
      entries.push({letter,x:pos});
    }
    pos+=advance;
  }
  const width=pos+2*trim;
  // 原纸宽度是凸高的一次函数。V 左右各增加一段斜褶在横轴上的投影。
  const fixed=width+(slot===undefined?0:2*extra);
  if(slot!==undefined)bands+=notchSection(2).ports[0].d[0];
  if(repeated)bands+=entries.filter(p=>p.letter==='V').length*(notchSection(2).ports[0].d[0]+8*pleat);
  const ratio=(h:number)=>h/(fixed+bands*h);
  const ratioRange:[number,number]=[ratio(1),ratio(4)];
  if(heightRatio!==undefined&&!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
    throw Object.assign(Error('当前字母组合下该凸高超出折带范围。'),{ratioRange});
  const h=heightRatio===undefined?(rise==='low'?2:4):heightRatio*fixed/(1-heightRatio*bands);
  const shapes=new Map<string,Omit<Selected,'x'>>();
  if(repeated)shapes.set('V',pairedV(h));
  for(const [letter,module] of modules){
    const g=module.at(h),lines=inner(g.doc),{width,height}=g.doc.paper;
    shapes.set(letter,{width,height,lines,outline:g.outline});
  }
  const parts=entries.map(({letter,x})=>({...shapes.get(letter)!,x}));
  const model=slot===undefined?ordinary(assemble(parts,0,width,h),width,h):withNotch(parts,width,slot,h);
  model.doc.name='浮雕字母 · '+text;
  return {...model,ratioRange,method:slot===undefined&&!repeated?'字母共用横褶':'斜向折带拼接'};
}
