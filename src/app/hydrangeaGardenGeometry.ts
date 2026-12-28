import {interpolateMaterialPoint,splitIntersections} from '../core/geometry';
import {hasMaterialTopology} from '../core/materialTopology';
import {defaultAngle,type Doc,type Point,type Segment} from '../core/types';

const side=160,margin=20;
const ports=[40,50,60,70,90,100,110,120];
// At a cut, read the rays pointing into the unit in order of transverse
// slope (-1, 0, +1). A bridge need not match the middle ray at a fork.
const sections=[
  {rays:['VMV','---','MMV','---','---','VMM','---','VMV'],ink:'V-M--M-V'}, // C
  {rays:['-V-','-V-','MVM','-M-','-M-','MVM','-V-','-V-'],ink:'VVMMMMVV'}, // 2 rings
  {rays:['VMV','-V-','MMV','-M-','-M-','VMM','-V-','VMV'],ink:'VVMMMMVV'}, // 3+ rings
  {rays:['-V-','-V-','-M-','-M-','-M-','-M-','-V-','-V-'],ink:'VVMMMMVV'}  // blank
];

/** Check the actual paper before discarding any B lines. Prepare crossings
 * once per source unit, never on the assembled sheet. */
function prepare(doc:Doc):Segment[] {
  if(hasMaterialTopology(doc))throw Error('不支持含独立材料拓扑的单元。');
  const {segments,warnings}=splitIntersections(doc,false,interpolateMaterialPoint);
  if(doc.paper.width!==side||doc.paper.height!==side)throw Error('单元纸张应为 160 × 160。');
  if(warnings.length)throw Error('单元含零长或重复线段。');
  const edges:[number,number][][]=[[],[],[],[]],folds:Segment[]=[];
  for(const s of segments){
    const {a,b,assignment}=s;
    if([...a,...b].some(n=>n<0||n>side))throw Error('线段超出单元纸边。');
    if(assignment==='M'||assignment==='V'){folds.push(s);continue;}
    if(assignment!=='B')throw Error('单元只支持山线、谷线和纸边。');
    const edge=a[0]===b[0]&&a[0]===0?0:a[0]===b[0]&&a[0]===side?1:
      a[1]===b[1]&&a[1]===0?2:a[1]===b[1]&&a[1]===side?3:-1;
    if(edge<0)throw Error('单元有内部或倾斜的纸边。');
    const k=edge<2?1:0;
    edges[edge].push([Math.min(a[k],b[k]),Math.max(a[k],b[k])]);
  }
  for(const ranges of edges){
    let end=0;
    for(const [a,b] of ranges.sort((a,b)=>a[0]-b[0])){
      if(a!==end)throw Error('单元纸边缺失或重叠。');
      end=b;
    }
    if(end!==side)throw Error('单元纸边不完整。');
  }
  if(!folds.length)throw Error('单元缺少山谷折线。');
  return folds;
}

function trim(lines:Segment[],axis:number,sign:number,label:string){
  const cut=sign>0?margin:side-margin,along=1-axis;
  const rays=ports.map(()=>['-','-','-']),kept:Segment[]=[];
  for(const s of lines){
    const [near,far]=sign*(s.b[axis]-s.a[axis])>=0?[s.a,s.b]:[s.b,s.a];
    const start=sign*(near[axis]-cut),end=sign*(far[axis]-cut);
    if(start>0){kept.push(s);continue;}
    if(end<=0){
      if(start===0&&end===0)throw Error(label+'有沿截面重合的折线。');
      continue;
    }
    const p=near[along],delta=far[along]-p,slope=Math.sign(delta);
    if(start<0&&delta!==0)throw Error(label+'有斜穿截面的折线。');
    if(delta!==slope*end)throw Error(label+'在 '+p+' 处的端口角度不符。');
    // A diagonal ending on the outside of the sheet is not a bridge.
    if(p!==0&&p!==side){
      const row=rays[ports.indexOf(p)];
      if(!row||row[slope+1]!=='-')throw Error(label+'在 '+p+' 处有额外端口。');
      row[slope+1]=s.assignment;
    }
    if(start===0){kept.push(s);continue;}
    const point:Point=[...near];point[axis]=cut;
    kept.push(near===s.a?{...s,a:point}:{...s,b:point});
  }
  let matches=sections;
  rays.forEach((row,i)=>{
    matches=matches.filter(section=>section.rays[i]===row.join(''));
    if(!matches.length)throw Error(label+'在 '+ports[i]+' 处的端口方向或山谷不匹配。');
  });
  return {kept,ink:matches[0].ink};
}

export function assembleGarden(cells:Doc[][],gapX:number,gapY:number):{cp:Doc;centers:Point[][];bridges:Segment[]} {
  const cols=cells?.[0]?.length;
  if(!Array.isArray(cells)||!cols)throw Error('花阵至少需要一个单元。');
  if(![gapX,gapY].every(g=>[0,1,2].includes(g)))throw Error('横向、纵向间距应为 0、1 或 2 格。');
  const rows=cells.length,dx=side-2*margin+gapX*margin,dy=side-2*margin+gapY*margin;
  const width=side+(cols-1)*dx,height=side+(rows-1)*dy;
  if(width>1_000_000||height>1_000_000)throw Error('花阵超出纸张尺寸范围。');
  const segments:Segment[]=[],bridges:Segment[]=[],centers:Point[][]=[];
  const cache=new Map<Doc,Segment[]>();
  let ink:string|undefined;
  const outline=[new Set([0,height]),new Set([0,height]),new Set([0,width]),new Set([0,width])];
  function place([x,y]:Point,x0:number,y0:number):Point {
    x+=x0;y+=y0;
    if(x===0||x===width)outline[x===0?0:1].add(y);
    if(y===0||y===height)outline[y===0?2:3].add(x);
    return [x,y];
  }
  function connect(axis:number,x:number,y:number,gap:number){
    if(!gap||!ink)return;
    for(const [i,p] of ports.entries()){
      const assignment=ink[i];
      if(assignment!=='M'&&assignment!=='V')continue;
      const a:Point=axis===0?[x+side-margin,y+p]:[x+p,y+side-margin];
      const b:Point=[...a];b[axis]+=gap*margin;
      const bridge:Segment={id:'bridge'+bridges.length,a,b,assignment,angle:defaultAngle(assignment)};
      segments.push(bridge);bridges.push(bridge);
    }
  }
  for(let r=0;r<rows;r++){
    const row=cells[r];
    if(!Array.isArray(row)||row.length!==cols)throw Error('花阵的每行单元数量必须一致。');
    centers.push([]);
    for(let c=0;c<cols;c++){
      const doc=row[c],x=c*dx,y=r*dy,label='第 '+(r+1)+' 行第 '+(c+1)+' 列';
      if(!doc)throw Error(label+'缺少单元。');
      let lines=cache.get(doc);
      if(!lines){
        try{lines=prepare(doc);}
        catch(error){throw Error(label+'的'+(error instanceof Error?error.message:String(error)));}
        cache.set(doc,lines);
      }
      const cuts=[c>0,c+1<cols,r>0,r+1<rows];
      for(const [i,needed] of cuts.entries())if(needed){
        const section=trim(lines,i<2?0:1,i%2?-1:1,label+'左右上下'[i]+'侧');
        if(ink&&section.ink!==ink)throw Error(label+'的端口不兼容，基本形 C 与递归紫阳花或留白格不能混接。');
        ink=section.ink;
        lines=section.kept;
      }
      centers[r].push([x+side/2,y+side/2]);
      for(const s of lines)segments.push({...s,id:'fold'+segments.length,a:place(s.a,x,y),b:place(s.b,x,y)});
      if(c+1<cols)connect(0,x,y,gapX);
      if(r+1<rows)connect(1,x,y,gapY);
    }
  }
  // Start down the left edge from (0,0). Face zero then stays at the
  // top-left corner regardless of the source units' internal stroke order.
  const boundary:Segment[]=[];
  outline.forEach((edge,i)=>{
    const points=[...edge].sort((a,b)=>a-b);
    const point=(p:number):Point=>i<2?[i?width:0,p]:[p,i===2?0:height];
    for(let j=1;j<points.length;j++)boundary.push({
      id:'edge'+(segments.length+boundary.length),a:point(points[j-1]),b:point(points[j]),assignment:'B',angle:0
    });
  });
  const cp={name:'紫阳花阵 '+rows+' × '+cols,paper:{width,height},segments:boundary.concat(segments)};
  return {cp,centers,bridges};
}
