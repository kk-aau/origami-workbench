import type {Point} from '../core/types';
import {fillNumberLattice,type NumberLattice} from './numberOrigamiLattice';
import {digitMesh,orderDigitMesh} from './numberOrigamiLayers';
import {digitRandom,type NumberLayout} from './numberOrigamiSearch';
import {improveNumberLayout} from './numberOrigamiImprove';

const point=(v:number):Point=>[v%16,Math.floor(v/16)];
const distance=(a:number,b:number)=>Math.abs(a%16-b%16)+Math.abs((a>>4)-(b>>4));

// 旧弧加上新旧色块的有向边差，恰好保留两端的入出度及其余数字的绕数。
function redraw(arc:number[],before:readonly string[],after:readonly string[],random:()=>number){
  const edges=Array.from({length:96},()=>[] as number[]);
  function add(a:number,b:number){
    const reverse=edges[b].indexOf(a);
    if(reverse<0)edges[a].push(b);
    else edges[b].splice(reverse,1);
  }
  for(let i=1;i<arc.length;i++)add(arc[i-1],arc[i]);
  for(let y=0;y<5;y++)for(let x=0;x<15;x++)if(before[y][x]!==after[y][x]){
    const a=16*y+x,ring=[a,a+1,a+17,a+16,a];
    if(after[y][x]==='.')ring.reverse();
    for(let j=0;j<4;j++)add(ring[j],ring[j+1]);
  }
  const pick=(n:number)=>Math.floor(random()*n);
  function trail(start:number){
    const stack=[start],out:number[]=[];
    while(stack.length){
      const next=edges[stack[stack.length-1]];
      if(next.length)stack.push(next.splice(pick(next.length),1)[0]);
      else out.push(stack.pop()!);
    }
    return out.reverse();
  }
  const path=trail(arc[0]);
  // 孔洞等独立环用同一路径往返连接，不额外改变显色。
  while(edges.some(e=>e.length)){
    let best=Infinity;
    const joins:[number,number][]=[];
    for(let j=0;j<edges.length;j++)if(edges[j].length)path.forEach((a,i)=>{
      const d=distance(a,j);
      if(d<best){best=d;joins.length=0;}
      if(d===best)joins.push([i,j]);
    });
    const [i,end]=joins[pick(joins.length)],bridge=[path[i]];
    let p=path[i];
    while(p!==end){
      const dx=end%16-p%16,dy=(end>>4)-(p>>4);
      p+=dx&&(!dy||random()<0.5)?Math.sign(dx):16*Math.sign(dy);
      bridge.push(p);
    }
    path.splice(i,1,...bridge.slice(0,-1),...trail(end),...bridge.slice(0,-1).reverse());
  }
  if(path.length>arc.length||(arc.length-path.length)%2)return null;
  // 把剩余纸边变成折返，优先让新弧尽早汇回旧弧。
  const anchor=pick(path.length);
  while(path.length<arc.length){
    const i=random()<0.75?anchor:pick(path.length),v=path[i];
    const neighbors=[v-1,v+1,v-16,v+16].filter(p=>p>=0&&p<96&&distance(v,p)===1);
    path.splice(i,0,v,neighbors[pick(neighbors.length)]);
  }
  return path;
}

export function reuseNumberLayout(previous:NumberLattice,before:readonly string[],after:readonly string[],
  random:()=>number,progress?:(s:string)=>void,score?:(layout:NumberLayout)=>number):NumberLayout|null{
  if([before,after].some(rows=>rows.length!==5||rows.some(row=>!/^[.#]{15}$/.test(row))))return null;
  const original=digitMesh(previous);
  if(!original)return null;
  function check(lattice:NumberLattice,mesh=digitMesh(lattice),repair=false):NumberLayout|null{
    if(!mesh||mesh.missing||mesh.regions.length!==300||
      mesh.peak>(repair?26:22)||mesh.over20>(repair?60:9))return null;
    const orders=orderDigitMesh(mesh,after,1200);
    return typeof orders==='string'?null:{lattice,mesh,orders};
  }
  const direct=check(previous,original);
  if(direct)return direct;
  const changed=[0,4,8,12].filter(x=>before.some((row,y)=>row.slice(x,x+3)!==after[y].slice(x,x+3)));
  if(changed.length!==1||previous.centers.some(([x,y])=>x<0||x>=15||y<0||y>=5))return null;
  // 纸边绕数等于每个投影三角区的正反面数之差。镜像补集已映回正读坐标，
  // 绕数为 ink-1，普通字形为 ink。两者在改字时都只需加 after-before。
  const offsets=new Set(original.regions.map(({stack,x,y})=>
    stack.reduce((sum,t)=>sum+2*original.front[t]-1,0)-Number(before[y][x]==='#')));
  if(offsets.size!==1||(!offsets.has(0)&&!offsets.has(-1)))return null;
  const left=changed[0],n=previous.side,m=n+1,size=4*n;
  const rim=Array.from({length:size},(_,i)=>{
    const k=i%n;
    return [k,n+k*m,m*m-1-k,(n-k)*m][Math.floor(i/n)];
  });
  const path=rim.map(i=>previous.vertices[i][0]+16*previous.vertices[i][1]);
  const within=(i:number)=>path[i%size]%16>=left&&path[i%size]%16<=left+3;
  const arcs:{start:number;points:number[]}[]=[];
  for(let i=0;i<size;i++)if(within(i)&&!within(i+size-1)){
    const points:number[]=[];
    while(points.length<size&&within(i+points.length))points.push(path[(i+points.length)%size]);
    if(points.length>1)arcs.push({start:i,points});
  }
  if(!arcs.length)return null;
  progress?.('正在调整第'+(left/4+1)+'位的纸边与邻近折痕');
  let best:NumberLayout|null=null;
  let quality=-Infinity,accepted=0,repairs=0;
  const pending:{candidate:NumberLattice;trial:number}[]=[];
  function consider(layout:NumberLayout){
    if(layout.mesh.peak<=20){
      const value=score?score(layout):0;
      if(value>quality){best=layout;quality=value;}
      accepted++;
    }else if(layout.mesh.peak<=22&&layout.mesh.over20<=9&&(!best||layout.mesh.peak<best.mesh.peak||
      (layout.mesh.peak===best.mesh.peak&&layout.mesh.over20<best.mesh.over20)))best=layout;
  }
  // 只在快速搜索未找到薄解时对较厚的局部映射作额外修复。各候选独立使用
  // 随机序列，避免减层改变下一次纸边搜索的结果。
  function repairPending(){
    for(const {candidate,trial} of pending){
      if(repairs>=6)break;
      const layout=check(candidate,undefined,true);
      if(!layout)continue;
      repairs++;
      consider(layout);
      const improved=improveNumberLayout(after,layout,digitRandom(trial),4400);
      if(!improved.mesh.missing&&improved.mesh.regions.length===300)consider(improved);
      if(accepted)return;
    }
    pending.length=0;
  }
  for(let trial=0;trial<760;trial++){
    if(trial===480){
      if(accepted)return best;
      repairPending();
      if(accepted)return best;
    }
    let {start,points}=arcs[trial%arcs.length];
    // 接缝或纸角可能阻止原弧容纳新轮廓。扩大两端的活动范围，
    // 相邻数字的轮廓仍计入原弧的有向边，只有本位的色块发生增减。
    if(trial>=64){
      const a=Math.floor(random()*10),b=Math.floor(random()*10);
      if(points.length+a+b>=size)continue;
      start=(start+size-a)%size;
      points=Array.from({length:points.length+a+b},(_,i)=>path[(start+i)%size]);
    }
    const arc=redraw(points,before,after,random);
    if(!arc)continue;
    const route=path.slice();
    arc.forEach((v,i)=>{route[(start+i)%size]=v;});
    let valid=true;
    for(let t=0;t<size;t+=n){
      const a=route[(t+size-1)%size],b=route[t+1];
      if(a%16===b%16||(a>>4)===(b>>4)){valid=false;break;}
    }
    if(!valid)continue;
    const movable=new Uint8Array(m*m),radius=2+Math.floor(random()*6);
    route.forEach((p,i)=>{
      if(p===path[i])return;
      const x=rim[i]%m,y=Math.floor(rim[i]/m);
      for(let j=Math.max(0,y-radius);j<=Math.min(n,y+radius);j++)
        movable.fill(1,j*m+Math.max(0,x-radius),j*m+Math.min(n,x+radius)+1);
    });
    const candidate=fillNumberLattice(n,route.map(point),random,{margin:0,passes:5},{source:previous,movable});
    if(!candidate||candidate.peak>26)continue;
    if(candidate.peak>20){
      if(!accepted&&pending.length<16)pending.push({candidate,trial});
      continue;
    }
    const layout=check(candidate);
    if(!layout)continue;
    consider(layout);
    if(accepted>=(score?6:1))return best;
  }
  if(!accepted)repairPending();
  return best;
}
