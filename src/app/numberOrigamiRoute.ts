import type {Point} from '../core/types';

// 15 × 5 方格的 16 × 6 个顶点，按列编码，便于从左到右依次接入轮廓。
const x=(v:number)=>Math.floor(v/6),y=(v:number)=>v%6;
const distance=(a:number,b:number)=>Math.abs(x(a)-x(b))+Math.abs(y(a)-y(b));
type Join={from:number,index:number};

function contours(rows:readonly string[]){
  if(rows.length!==5||rows.some(row=>row.length!==15||/[^.#]/.test(row)))
    throw Error('纸边规划需要 15 × 5 的方格字形。');
  // 深色在行进方向右侧。相邻像素的公共边被消去，孔洞自然反向。
  const edges=new Set<number>();
  for(let i=0;i<15;i++)for(let j=0;j<5;j++)if(rows[j][i]==='#'){
    const v=6*i+j,corners=[v,v+6,v+7,v+1,v];
    for(let k=0;k<4;k++){
      const a=corners[k],b=corners[k+1];
      if(!edges.delete(b*96+a))edges.add(a*96+b);
    }
  }
  if(!edges.size)throw Error('纸边规划需要非空字形。');
  const next=Array.from({length:96},()=>[] as number[]);
  for(const edge of edges)next[Math.floor(edge/96)].push(edge%96);
  let length=edges.size;
  const loops:{points:number[],joins:Join[]}[]=[],previous:number[]=[];
  for(let start=0;start<96;start++)while(next[start].length){
    const points:number[]=[];
    let v=start;
    do{
      points.push(v);
      v=next[v].pop()!;
    }while(v!==start);
    // 保留全部等距接入点，连接段原路折返，不改变任何区域的绕数。
    let best=Infinity;
    const joins:Join[]=[];
    for(const from of previous)for(let index=0;index<points.length;index++){
      const d=distance(from,points[index]);
      if(d<best){best=d;joins.length=0;}
      if(d===best)joins.push({from,index});
    }
    if(previous.length)length+=2*best;
    loops.push({points,joins});
    previous.push(...points);
  }
  return {length,loops,edges};
}

export function minimumNumberSide(rows:readonly string[]):number{
  return Math.ceil(contours(rows).length/4);
}

function walk(loops:ReturnType<typeof contours>['loops'],size:number,random:()=>number){
  const pick=(n:number)=>Math.floor(random()*n);
  const path=loops[0].points.slice();
  for(let j=1;j<loops.length;j++){
    const {points,joins}=loops[j],{from,index}=joins[pick(joins.length)];
    const positions:number[]=[];
    for(let k=0;k<path.length;k++)if(path[k]===from)positions.push(k);
    const bridge:number[]=[],end=points[index];
    let v=from;
    while(v!==end){
      bridge.push(v);
      const dx=x(end)-x(v),dy=y(end)-y(v);
      v+=dx&&(!dy||random()<0.5)?6*Math.sign(dx):Math.sign(dy);
    }
    const cycle=points.slice(index).concat(points.slice(0,index));
    const back=bridge.slice(1).reverse();
    path.splice(positions[pick(positions.length)],0,...bridge,...cycle,...(bridge.length?[end,...back]:[]));
  }
  while(path.length<size){
    const i=pick(path.length);
    const v=path[i],neighbors=[v-6,v+6,v-1,v+1].filter(u=>u>=0&&u<96&&distance(u,v)===1);
    const prev=path[(i+path.length-1)%path.length],next=path[(i+1)%path.length];
    const turns=neighbors.filter(q=>(x(q)===x(v))!==(x(prev)===x(v))&&(x(q)===x(v))!==(x(next)===x(v)));
    const choices=turns.length?turns:neighbors;
    path.splice(i,0,v,choices[pick(choices.length)]);
  }
  return path;
}

// 同边由单位步长保证不扩张，对边间距至少 15。邻边距角各至多 r 的
// 两段，其任意两点的切比雪夫距离均须 ≤ r，可用累积包围盒精确检查。
function validCorner(path:number[],k:number,allowClosed:boolean){
  const a=path[k-1],b=path[k+1];
  if(a===b?!allowClosed:x(a)===x(b)||y(a)===y(b))return false;
  let left=x(path[k]),right=left,top=y(path[k]),bottom=top;
  for(let r=1;r<15;r++){
    const u=path[k-r],v=path[k+r];
    left=Math.min(left,x(u),x(v));right=Math.max(right,x(u),x(v));
    top=Math.min(top,y(u),y(v));bottom=Math.max(bottom,y(u),y(v));
    if(right-left>r||bottom-top>r)return false;
  }
  return true;
}

function matchesBoundary(path:number[],edges:Set<number>){
  const balance=new Int16Array(192);
  const add=(a:number,b:number,sign:number)=>{
    balance[2*Math.min(a,b)+Number(x(a)===x(b))]+=sign*Math.sign(b-a);
  };
  for(const edge of edges)add(Math.floor(edge/96),edge%96,-1);
  for(let i=0;i<path.length;i++){
    const a=path[i],b=path[(i+1)%path.length];
    if(distance(a,b)!==1)return false;
    add(a,b,1);
  }
  return balance.every(n=>n===0);
}

// 第 0 点对应原纸左上角。依次沿上、右、下、左边行走，闭合点不重复。
export function numberRoutes(rows:readonly string[],side:number,random:()=>number,attempts:number,allowClosed=false):Point[][]{
  if(!Number.isSafeInteger(side)||side<15||!Number.isSafeInteger(attempts)||attempts<=0)return [];
  const {loops,length,edges}=contours(rows),size=4*side;
  if(size<length)return [];
  const result:Point[][]=[],seen=new Set<string>();
  for(let trial=0;trial<attempts;trial++){
    const path=walk(loops,size,random);
    if(path.length!==size||!matchesBoundary(path,edges))continue;
    const doubled=path.concat(path);
    for(let i=0;i<side;i++){
      let k=i+side;
      while(k<=i+size&&validCorner(doubled,k,allowClosed))k+=side;
      if(k<=i+size)continue;
      const route=doubled.slice(i,i+size),key=route.join(',');
      if(seen.has(key))continue;
      seen.add(key);
      result.push(route.map(v=>[x(v),y(v)]));
    }
  }
  return result;
}

