import type {Doc,Point} from '../../core/types';
import type {GridRegions} from '../hanziGridShape';
import {reconstruct} from '../reliefVerification';
import {cross,dot3,EPS,rect,sub3,type Vec3} from './geometry';
import {orthogonal} from './orthogonal';

const pitch=12;
const mm=(v:number)=>(v+1)*pitch;
const problem=(message:string,point:Point)=>Object.assign(new Error(message),{point});

// 以所有真正的横、竖边为分界。逐条带累加有向边，不采样、不取整，
// 因而孔洞以及同一轮廓内不等距的细笔都在原来的位置。
function partition(regions:GridRegions,size:number,contact:'reject'|'separate'){
  const contacts:Point[]=[];
  const vertical:{x:number;y:number;end:number}[]=[],levels=new Set<number>();
  for(const polygon of regions)for(const ring of polygon){
    ring.forEach((point,i)=>{
      const [x,y]=point,[u,v]=ring[(i+1)%ring.length];
      if(!(0<=x&&x<=size&&0<=y&&y<=size))throw problem('轮廓顶点超出网格。',point);
      if(x!==u&&y!==v)throw problem('正交构造只能处理水平或竖直的轮廓边。',point);
      if(x===u&&y!==v)vertical.push({x,y,end:v});
      if(y===v&&x!==u)levels.add(y);
    });
  }
  const xs=[...new Set(vertical.map(e=>e.x))].sort((a,b)=>a-b);
  const ys=[...levels].sort((a,b)=>a-b);
  const byX=new Map(xs.map((x,i)=>[x,i]));
  const byY=new Map(ys.map((y,i)=>[y,i]));
  const cells=ys.slice(1).map(()=>xs.map(()=>0));
  for(const {x,y,end} of vertical){
    const col=byX.get(x)!;
    // 同一直线上的连续边可在分界之间多次落点，按下一个有效分界归并。
    const row=(v:number)=>byY.get(v)??ys.findIndex(t=>t>v);
    for(let j=row(Math.min(y,end));j<row(Math.max(y,end));j++)cells[j][col]+=y>end?1:-1;
  }

  const outline:Point[][]=[];
  let active=new Map<string,Point[]>();
  cells.forEach((row,j)=>{
    let count=0,start=0;
    const next=new Map<string,Point[]>();
    for(let i=0;i<row.length;i++){
      const prev=count;
      count+=row[i];
      if(count<0)throw problem('轮廓绕向或孔洞位置不正确。',[xs[i],ys[j]]);
      if(!prev&&count)start=i;
      if(prev&&!count){
        const key=start+','+i,old=active.get(key);
        const box=old??rect(mm(xs[start]),mm(ys[j]),mm(xs[i]),mm(ys[j+1]));
        if(old)box[2][1]=box[3][1]=mm(ys[j+1]);
        else outline.push(box);
        next.set(key,box);
      }
      row[i]=Number(count>0);
    }
    if(count)throw Error('网格轮廓没有闭合。');
    row.pop();
    active=next;
    if(j)for(let i=1;i<row.length;i++){
      const up=cells[j-1];
      if(row[i]!==row[i-1]&&row[i]===up[i-1]&&row[i-1]===up[i]){
        const point:Point=[xs[i],ys[j]];
        if(contact==='reject')throw problem('两块笔画仅在一个角点相接，请连接相邻格或留出间隙。',point);
        // The two opposed wall directions insert a zero-width logical
        // lane on each axis. Both tips keep their own wall and corner tucks.
        contacts.push(point);
      }
    }
  });
  if(!outline.length)throw Error('请先在网格中画出笔画。');
  return {xs,ys,cells,outline,contacts};
}

// 同一分界两侧的高低差有两种符号时，会展开成两道褶。沿每个方向只计一次。
function verticalBands(cells:number[][]){
  let bands=0;
  for(let j=0;j<=cells[0].length;j++){
    let up=false,down=false;
    for(const row of cells){
      const delta=(row[j]??0)-(row[j-1]??0);
      if(delta>0)up=true;
      if(delta<0)down=true;
    }
    bands+=Number(up)+Number(down);
  }
  return bands;
}

export function rectilinear(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number,contact:'reject'|'separate'='reject'){
  if(!(size>0&&Number.isFinite(size)))throw Error('网格尺寸无效。');
  const {xs,ys,cells,outline,contacts}=partition(regions,size,contact);
  const side=(size+2)*pitch;
  const bounds=(v:number[])=>[0,...v.map(mm),side];
  const x=bounds(xs),y=bounds(ys);
  const narrow=(axis:number[])=>axis.slice(1).reduce((w,p,i)=>Math.min(w,p-axis[i]),pitch);
  const gap=Math.min(narrow(x),narrow(y));
  if(!(gap>0))throw Error('相邻轮廓的间距过小，无法分辨两条折线。');
  const preset=Math.min(gap,pitch/2)*(rise==='low'?1:2)/3;
  // 两侧反折翼各占 h/2，中间至少留一成间距。小凸高下也给折线求交留出
  // 数值余量，极细笔的下限保持在其低档以下。原纸宽 W = side + bands × h。
  const bands=verticalBands(cells);
  const ratio=(h:number)=>h/(side+bands*h);
  const ratioRange:[number,number]=[ratio(Math.min(gap/6,side*Math.sqrt(EPS))),ratio(gap*.9)];
  if(heightRatio!==undefined&&!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
    throw Object.assign(Error('该轮廓下凸高超出范围，请调低或切换快捷档。'),{ratioRange});
  const wall=heightRatio===undefined?preset:heightRatio*side/(1-heightRatio*bands);
  const plate=orthogonal(cells,{x,y},wall);
  if(bands!==plate.x.length)throw Error('展开的纵向褶带数量与轮廓不一致。');
  const width=side+wall*plate.x.length,height=side+wall*plate.y.length;
  const corners=rect(0,0,width,height);
  const lines=corners.map((a,i)=>({a,b:corners[(i+1)%4],angle:0})).concat(plate.lines);
  const doc:Doc={
    schemaVersion:2,name:'网格浮雕',paper:{width,height},
    segments:lines.map(({a,b,angle},i)=>({id:'grid-'+i,a,b,angle,assignment:angle===0?'B':angle<0?'M':'V'})),
  };

  // 只从 CP 和折角恢复三维坐标。以折后底纸的左上角和两条边建立坐标系。
  const g=reconstruct(doc),origin=g.corner(0,0);
  const unit=(v:Vec3):Vec3=>{
    const l=Math.hypot(...v);
    if(!(Math.abs(l-side)<1e-7))throw Error('折后底板边长与网格不一致。');
    return [v[0]/l,v[1]/l,v[2]/l];
  };
  const u=unit(sub3(g.corner(width,0),origin)),v=unit(sub3(g.corner(0,height),origin)),n=cross(u,v);
  if(!(g.maxError<1e-7&&Math.abs(dot3(u,v))*side<1e-7))throw Error('网格折痕无法闭合为方形底板。');
  const vertices=g.coords.map((p):Vec3=>{
    const d=sub3(p,origin);
    return [dot3(d,u),dot3(d,v),dot3(d,n)];
  });
  return {doc,g,vertices,footprint:{width:side,height:side},outline,wall,ratioRange,contacts,method:contacts.length?'正交收褶 · '+contacts.length+' 处角接分开成形':'正交轮廓收褶'};
}
