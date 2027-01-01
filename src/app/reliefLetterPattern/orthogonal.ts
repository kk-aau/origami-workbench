import type {Point} from '../../core/types';
import {REACH,add,sub,dot,det,sub3,dot3,cross,type Vec3,type Line,type Band} from './geometry';

const transpose=(grid:number[][])=>grid[0].map((_,i)=>grid.map(row=>row[i]));

// 同一直线上既有进入笔画的边，又有退出的边时，拆成相邻的两条反向褶。
// 中间的虚列只保留两侧共同覆盖的部分，在成品上不占宽度。
function separate(grid:number[][]){
  const columns=transpose(grid),result:number[][]=[],virtual=new Set<number>();
  columns.forEach((col,i)=>{
    const prev=columns[i-1];
    if(prev&&col.some((v,j)=>v<prev[j])&&col.some((v,j)=>v>prev[j])){
      virtual.add(result.length+1); // 左端还有一列空白边
      result.push(col.map((v,j)=>Math.min(v,prev[j])));
    }
    result.push(col);
  });
  return {grid:transpose(result),virtual};
}

// 局部整数坐标中每格宽 3，侧壁高 2。轮廓边界处插入双层褶带，
// 该带在笔画边缘竖起成为侧壁，其余部分折平，不改变底纸长度。
function axis(grid:number[][],virtual:Set<number>){
  const lanes:{from:number;to:number;direction:number;span:number;start:number;base:number}[]=[];
  const bands:Band[]=[],sign=new Map<number,number>(),reverse=new Set<number>();
  let total=0,base=0;
  function append(i:number,direction:number){
    const span=direction?2:3;
    lanes.push({from:direction?i-1:i,to:i,direction,span,start:total,base});
    total+=span;
    if(!direction)base+=span;
  }
  for(let i=0;i<grid[0].length;i++){
    if(i){
      const delta=new Set(grid.map(row=>row[i]-row[i-1]).filter(Boolean));
      if(delta.size>1)throw Error('同一收纸带存在相反的折回方向。');
      if(delta.size){
        const [d]=delta;
        bands.push({position:base,direction:d});
        sign.set(total+1,1);sign.set(total+1+d,-1);
        reverse.add(total+(d===1?1:0));
        append(i,d);
      }
    }
    if(!virtual.has(i))append(i,0);
  }
  return {lanes,sign,reverse,total,bands};
}

// 仅合并共线、同角度的二度节点，保留所有交点。
function simplify(lines:Line[]){
  const adjacent=new Map<string,Line[]>(),used=new Set<Line>(),result:Line[]=[];
  for(const line of lines)for(const key of [line.a.join(),line.b.join()]){
    const list=adjacent.get(key);
    if(list)list.push(line);else adjacent.set(key,[line]);
  }
  for(const line of lines){
    if(used.has(line))continue;
    used.add(line);
    function extend(p:Point,other:Point){
      const delta=sub(p,other);
      for(;;){
        const list=adjacent.get(p.join());
        if(list?.length!==2)break;
        const next=list.find(e=>!used.has(e));
        if(!next||Math.abs(next.angle-line.angle)>1e-10)break;
        const q=next.a.join()===p.join()?next.b:next.a;
        if(det(delta,sub(q,p))!==0||dot(delta,sub(q,p))<=0)break;
        used.add(next);p=q;
      }
      return p;
    }
    result.push({angle:line.angle,a:extend(line.a,line.b),b:extend(line.b,line.a)});
  }
  return result;
}

interface Edge {a:Point;b:Point;normal:Vec3;other?:Vec3}

// 数字节距用于向外延长、参与组合的部件。独立整纸以两轴分界坐标定位。
export function orthogonal(cells:number[][],pitch:number|{x:number[];y:number[]},h:number){
  const cols=separate(cells),rows=separate(transpose(cols.grid));
  const blank=()=>Array<number>(cols.grid[0].length+2).fill(0);
  const grid=[blank(),...transpose(rows.grid).map(row=>[0,...row,0]),blank()];
  const xs=axis(grid,cols.virtual),ys=axis(transpose(grid),rows.virtual);
  const W=xs.total,H=ys.total,coords=new Map<number,Vec3>(),edges=new Map<number,Edge>();
  const wings=new Set<number>(),noFlip=new Set<number>(),diagonals=new Map<number,number>();
  const id=([x,y]:Point)=>y*(W+1)+x;
  const key=(a:Point,b:Point)=>Math.min(id(a),id(b))*(W+1)*(H+1)+Math.max(id(a),id(b));
  let twiceArea=0;

  // 在展开与折后两套坐标中同时拼面。沿边按最小整数向量细分，
  // 让三角翼与相邻方格逐段核对公共边和空间落点。
  function face(flat:Point[],pose:Vec3[]){
    const area=flat.reduce((sum,p,i)=>sum+det(p,flat[(i+1)%flat.length]),0);
    if(!area)throw Error('转角纸面退化。');
    twiceArea+=Math.abs(area);
    if(area<0){flat.reverse();pose.reverse();}
    const normal=cross(sub3(pose[1],pose[0]),sub3(pose[2],pose[0]));
    if(!dot3(normal,normal))throw Error('转角纸面折后退化。');
    flat.forEach((p,i)=>{
      const j=(i+1)%flat.length,d=sub(flat[j],p),dp=sub3(pose[j],pose[i]);
      if(dot(d,d)!==dot3(dp,dp))throw Error('侧壁展开后边长不一致。');
      const n=Math.abs(d[0])%2===0&&Math.abs(d[1])%2===0?2:1;
      for(let t=0;t<n;t++){
        const a=add(p,d,t/n),b=add(p,d,(t+1)/n);
        const q:Vec3=[pose[i][0]+t*dp[0]/n,pose[i][1]+t*dp[1]/n,pose[i][2]+t*dp[2]/n];
        const prev=coords.get(id(a));
        if(prev&&prev.some((v,k)=>v!==q[k]))throw Error('相邻转角需要同一块纸。');
        coords.set(id(a),q);
        const k=key(a,b),edge=edges.get(k);
        if(!edge)edges.set(k,{a,b,normal});
        else{
          if(edge.other||id(edge.b)!==id(a))throw Error('转角纸面的邻接方向冲突。');
          edge.other=normal;
        }
      }
    });
  }

  function corner(x:number,y:number,X:number,Y:number,s:number,t:number,inside:boolean){
    const z=inside?2:0,world=([i,j]:Point):Point=>[x+i*s,y+j*t];
    // 双褶交叉的 2×2 小方块分成四片，凹角另借两侧各一列作反折翼。
    function pose([u,v]:Point):Vec3{
      if(!u&&!v)return [X,Y,2-z];
      if(u===3||v===3)return [X+s*(u%2),Y+t*(v%2),z];
      if(u===1)return inside?[X,Y+t,z]:[X-s,Y,z];
      if(v===1)return inside?[X+s,Y,z]:[X,Y-t,z];
      return [X,Y,z];
    }
    function patch(...points:Point[]){face(points.map(world),points.map(pose));}
    patch([0,0],[2,0],[2,1]);patch([0,0],[2,1],[1,2]);
    patch([0,0],[1,2],[0,2]);patch([2,1],[2,2],[1,2]);
    if(!inside)return;
    noFlip.add(key(world([1,2]),world([2,2])));
    diagonals.set(key(world([1,2]),world([2,1])),1);
    for(const swap of [false,true]){
      const at=(i:number,j:number):Point=>swap?[j,i]:[i,j];
      for(const j of [0,1]){
        const p=world(at(2,j)),q=world(at(3,j+1)),tile=id([Math.min(p[0],q[0]),Math.min(p[1],q[1])]);
        if(wings.has(tile))throw Error('凹角反折翼重叠。');
        wings.add(tile);
        patch(at(2,j*2),at(3,1),at(2,1));patch(at(2,j*2),at(3,1),at(3,j*2));
        diagonals.set(key(world(at(2,j*2)),world(at(3,1))),j?1:-1);
      }
    }
  }

  const tiles:(()=>void)[]=[];
  for(const {from:u,to:v,direction:dy,span:b,start:y,base:Y} of ys.lanes){
    for(const {from:l,to:r,direction:dx,span:a,start:x,base:X} of xs.lanes){
      const nw=grid[u][l],ne=grid[u][r],sw=grid[v][l],se=grid[v][r],d=ne-nw,e=sw-nw;
      if(d!==se-sw){
        const count=nw+ne+sw+se;
        if(count!==1&&count!==3)throw Error('笔画仅在角点接触。');
        const inside=count===3,s=inside?dx:-dx,t=inside?dy:-dy;
        corner(x+(s<0?2:0),y+(t<0?2:0),X,Y,s,t,inside);
      }else tiles.push(()=>{
        const pose=([i,j]:Point):Vec3=>[
          X+(dx?(d?0:dx*(i%2)):i),Y+(dy?(e?0:dy*(j%2)):j),2*nw+d*i+e*j,
        ];
        for(let i=0;i<a;i++)for(let j=0;j<b;j++){
          if(wings.has(id([x+i,y+j])))continue;
          const tile:Point[]=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];
          face(tile.map(([u,v])=>[x+u,y+v]),tile.map(pose));
        }
      });
    }
  }
  for(const tile of tiles)tile();
  if(twiceArea!==2*W*H)throw Error('展开纸面有缺口。');

  const lines:Line[]=[];
  for(const [k,{a,b,normal:n,other:m}] of edges){
    if(!m){
      if(!(a[0]===b[0]&&(a[0]===0||a[0]===W)||a[1]===b[1]&&(a[1]===0||a[1]===H)))
        throw Error('纸张出现内边界。');
      continue;
    }
    const p=coords.get(id(a))!,q=coords.get(id(b))!;
    const sin=-dot3(cross(n,m),sub3(q,p))/Math.hypot(...sub(a,b)),cos=dot3(n,m);
    if(!sin&&cos>0)continue;
    let angle=Math.atan2(sin,cos)*180/Math.PI;
    if(!sin){
      const vertical=a[0]===b[0],horizontal=a[1]===b[1];
      const sign=vertical?xs.sign.get(a[0]):horizontal?ys.sign.get(a[1]):diagonals.get(k);
      if(!sign)throw Error('完全折叠的折线缺少山谷标记。');
      const flip=horizontal&&xs.reverse.has(Math.min(a[0],b[0]))&&p[2]===q[2]&&!noFlip.has(k);
      angle=(flip?-180:180)*sign;
    }
    lines.push({a,b,angle});
  }

  // 将双褶和反折翼的局部尺寸换算到凸高 h，底纸保持原节距。
  const reduced=simplify(lines);
  if(typeof pitch!=='number'){
    // 每格的首、末一单位可以借给凹角三角翼，各保留 h/2 的真实宽度。
    // 仅伸缩中间一段，所以非均匀的网格也不会拉歪斜折线。
    function positions(layout:ReturnType<typeof axis>,bounds:number[]){
      const values:number[]=[];
      let count=0;
      for(const {base,direction} of layout.lanes){
        const k=base/3,start=bounds[k]+count*h;
        values.push(start,start+h/2);
        if(direction)count++;
        else values.push(bounds[k+1]+count*h-h/2);
      }
      values.push(bounds[bounds.length-1]+count*h);
      const bands=layout.bands.map(({position,direction})=>({position:bounds[position/3],direction}));
      return {values,bands};
    }
    const x=positions(xs,pitch.x),y=positions(ys,pitch.y);
    const point=([a,b]:Point):Point=>[x.values[a],y.values[b]];
    return {
      lines:reduced.map(({a,b,angle})=>({a:point(a),b:point(b),angle})),x:x.bands,y:y.bands,
    };
  }
  const scale=pitch/3;
  function remap(x:number,bands:Band[]){
    let shift=0;
    for(const [j,band] of bands.entries()){
      const t=band.position+2*j;
      if(x<t-1)break;
      if(x<=t+3)return t*scale+shift+(x-t)*h/2;
      shift+=h-2*scale;
    }
    return x*scale+shift;
  }
  function endpoint(p:Point,q:Point):Point{
    const delta=sub(p,q);
    const [x,y]=p[0]===0||p[1]===0||p[0]===W||p[1]===H?add(p,delta,REACH/Math.hypot(...delta)):p;
    return [remap(x,xs.bands),remap(y,ys.bands)];
  }
  const scaled=({position,direction}:Band)=>({position:position*scale,direction});
  return {
    lines:reduced.map(({a,b,angle})=>({a:endpoint(a,b),b:endpoint(b,a),angle})),
    x:xs.bands.map(scaled),y:ys.bands.map(scaled),
  };
}
