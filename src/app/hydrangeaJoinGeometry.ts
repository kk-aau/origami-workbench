import {buildFold,cross,distance,epsilonFor,interpolateMaterialPoint,splitIntersections,sub} from '../core/geometry';
import {flatCreaseFacesAtPoint} from '../core/flatCreaseSupport';
import {hasMaterialTopology} from '../core/materialTopology';
import {overlappingSegmentPairs} from '../core/segmentPairs';
import {defaultAngle,validateDoc,type Doc,type FlatFoldResult,type Point,type Segment} from '../core/types';
import type {JoinAssembly,JoinBox,JoinEdit,JoinFrame,JoinInk,JoinLayout,JoinPose,JoinRule} from './hydrangeaJoinTypes';

const side=160;
const eps=1e-6;
type Line=Segment & {assignment:NonNullable<JoinInk>};

function lines(doc:Doc):Line[] {
  validateDoc(doc);
  if(hasMaterialTopology(doc))throw Error('连接暂不支持独立材料拓扑。');
  return doc.segments.filter((s):s is Line=>{
    if(s.assignment==='A')return false;
    if(s.assignment==='F'||s.assignment==='U')throw Error('连接只支持山线、谷线与纸边，请先处理展开线和未指派线。');
    if(distance(s.a,s.b)===0)throw Error('连接图中存在零长线段。');
    return true;
  });
}

/** Derive the paper from the complete B perimeter. Doc.paper can be the editor canvas. */
function normalize(doc:Doc,width:number,height:number,label:string):Line[] {
  const source=lines(doc);
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const s of source)if(s.assignment==='B')for(const [x,y] of [s.a,s.b]){
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
  }
  const sx=width/(right-left),sy=height/(bottom-top);
  if(!(right>left&&bottom>top)||!Number.isFinite(sx+sy)||Math.abs((bottom-top)*sx-height)>eps){
    const shape=width===height?'正方形':width===2*height?'横向 2:1':height===2*width?'纵向 1:2':
      '宽高比为 '+width+':'+height+' 的矩形';
    throw Error(label+'需要完整的'+shape+' B 纸边。');
  }
  function coord(value:number,max:number){
    if(value< -eps||value>max+eps)throw Error(label+'有折线超出实际纸边。');
    if(Math.abs(value)<=eps)return 0;
    if(Math.abs(value-max)<=eps)return max;
    // Rescaling a drawn 162.5000000000001-wide crop to 26 cells can
    // leave nominally coincident integer-grid points a few ULPs apart.
    // Keep genuine non-integer constructions, even well below geometry eps.
    const integer=Math.round(value);
    return Math.abs(value-integer)<=32*Number.EPSILON*max?integer:value;
  }
  const point=([x,y]:Point):Point=>[coord((x-left)*sx,width),coord((y-top)*sy,height)];
  const ranges:[number,number][][]=[[],[],[],[]];
  const result=source.map(({a,b,id,assignment,angle}):Line=>{
    a=point(a);b=point(b);
    if(distance(a,b)<=eps)throw Error(label+'存在过短的线段。');
    const edge=a[0]===b[0]&&a[0]===0?0:a[0]===b[0]&&a[0]===width?1:
      a[1]===b[1]&&a[1]===0?2:a[1]===b[1]&&a[1]===height?3:-1;
    if(assignment==='B'){
      if(edge<0)throw Error(label+'有内部或倾斜的 B 纸边。');
      const k=edge<2?1:0;
      ranges[edge].push([Math.min(a[k],b[k]),Math.max(a[k],b[k])]);
    }else if(edge>=0)throw Error(label+'有折线与纸边重合。');
    return {id,a,b,assignment,angle};
  });
  ranges.forEach((intervals,i)=>{
    let end=0;
    for(const [a,b] of intervals.sort((a,b)=>a[0]-b[0])){
      if(Math.abs(a-end)>eps)throw Error(label+'的 B 纸边有缺口或重叠。');
      end=b;
    }
    if(Math.abs(end-(i<2?height:width))>eps)throw Error(label+'的 B 纸边不完整。');
  });
  return result;
}

function place(doc:Doc,pose:JoinPose,axis:number,second:boolean,box?:JoinBox):Line[] {
  if(![0,1,2,3].includes(pose.turn)||typeof pose.flip!=='boolean')throw Error('单元旋转或山谷翻转设置无效。');
  const size=box?.[2]??side;
  function point([x,y]:Point):Point {
    for(let n=0;n<pose.turn;n++)[x,y]=[size-y,x];
    if(box)return [x+box[0],y+box[1]];
    const p:Point=[x,y];
    if(second)p[axis]+=side;
    return p;
  }
  return normalize(doc,size,size,second?'第二个单元':'第一个单元').map(({a,b,assignment,angle},i)=>{
    if(pose.flip&&assignment!=='B'){
      assignment=assignment==='M'?'V':'M';
      if(angle!==null)angle=-angle;
    }
    return {id:(second?'b':'a')+i,a:point(a),b:point(b),assignment,angle};
  });
}

export function validateJoinFrame(frame:JoinFrame):void {
  if(!frame||![frame.width,frame.height].every(n=>Number.isFinite(n)&&n>0&&n<=1_000_000))
    throw Error('母纸宽高必须大于 0 且不超过 1,000,000。');
  for(const key of ['first','second'] as const){
    const box=frame[key],label=key==='first'?'第一个单元':'第二个单元';
    if(!Array.isArray(box)||box.length!==3||![box[0],box[1],box[2]].every(Number.isFinite)||box[2]<=0)
      throw Error(label+'需要有限的左上角坐标和正数边长。');
    const [x,y,size]=box;
    if(x<0||y<0||x+size>frame.width*(1+Number.EPSILON)||y+size>frame.height*(1+Number.EPSILON))
      throw Error(label+'的位置或边长超出母纸。');
  }
}

/** Split once with neutral ink so coincident segments retain both source
 * identities. Only an explicit custom result may resolve opposing folds. */
function frameJoin(first:Doc,second:Doc,layout:JoinLayout,frame:JoinFrame,rule:JoinRule,custom?:Doc):JoinAssembly {
  validateJoinFrame(frame);
  if(rule!=='direct'&&rule!=='custom')throw Error('自由定位只支持直接去边或自定义结果。');
  if(rule==='custom'&&!custom)throw Error('请先提供自定义合并结果。');
  const {width,height}=frame,paper={width,height},name=first.name+' + '+second.name;
  const corners:Point[]=[[0,0],[width,0],[width,height],[0,height]];
  const source:Line[]=corners.map((a,i)=>({id:'p'+i,a,b:corners[(i+1)%4],assignment:'B',angle:0}));
  for(const key of ['first','second'] as const){
    const unit=place(key==='first'?first:second,layout[key],0,key==='second',frame[key]);
    for(const line of unit)if(line.assignment!=='B')source.push(line);
  }
  const byId=new Map(source.map(s=>[s.id,s]));
  const neutral:Doc={name,paper,segments:source.map(s=>({...s,assignment:'B',angle:0}))};
  if(source.some(s=>distance(s.a,s.b)<=epsilonFor(neutral)))throw Error('母纸上存在过短的折线或纸边，请调整定位尺寸。');
  const {segments,sourceIds}=splitIntersections(neutral,false,interpolateMaterialPoint);
  const before:Doc={name,paper,segments:[]};
  segments.forEach(({a,b},i)=>{
    const ink=new Map<Line['assignment'],Line>();
    for(const id of sourceIds[i]){
      const line=byId.get(id)!,prior=ink.get(line.assignment);
      if(prior&&prior.angle!==null&&line.angle!==null&&line.angle!==prior.angle)
        throw Error('搭接处同色折线的目标折角冲突，请先统一折角。');
      if(!prior||prior.angle===null)ink.set(line.assignment,line);
    }
    if(ink.size>1){
      if(ink.has('B'))throw Error('折线与母纸边界重合，请调整定位。');
      const ids=sourceIds[i];
      const where='（'+a.join('，')+'）至（'+b.join('，')+'）';
      for(const prefix of ['a','b']){
        if(new Set(ids.filter(id=>id.startsWith(prefix)).map(id=>byId.get(id)!.assignment)).size>1)
          throw Error((prefix==='a'?'第一个':'第二个')+'单元内部在'+where+'有山谷冲突。');
      }
      if(rule==='direct')throw Error('两个单元在'+where+'搭接时山谷冲突，请调整定位或使用自定义结果。');
    }
    for(const {assignment,angle} of ink.values()){
      before.segments.push({id:'f'+before.segments.length,a:[...a],b:[...b],assignment,angle});
    }
  });
  if(rule==='direct')return {before,cp:structuredClone(before),changes:[]};
  const cp:Doc={name,paper:{...paper},segments:normalize(custom!,width,height,'自定义结果')};
  return {before,cp,changes:compareChanges(before,cp,true)};
}

const ports=[40,50,60,70,90,100,110,120];
const bridge=['V','V','M','M','M','M','V','V'] as const;
const portProfiles=[
  ['-V-','-V-','MVM','-M-','-M-','MVM','-V-','-V-'],
  ['VMV','-V-','MMV','-M-','-M-','VMM','-V-','VMV']
];

function describePort(pattern:string,axis:number){
  const directions=axis===0?['向上斜入','水平直入','向下斜入']:['向左斜入','垂直直入','向右斜入'];
  return [...pattern].flatMap((ink,i)=>ink==='-'?[]:[directions[i]+(ink==='M'?'山线':'谷线')]).join('、')||'没有折线';
}

/** Measure slopes looking into each unit. At 40/120 a two-ring CFW 7
 * has one straight valley, deeper units have a mountain and two valleys. */
function trim(lines:Line[],axis:number,second:boolean):Line[] {
  const along=1-axis,sign=second?1:-1,cut=side+sign*20;
  const label=(second?'第二':'第一')+'个单元的收边截面';
  const rays=ports.map(()=>new Map<number,string>());
  const kept:Line[]=[];
  for(const s of lines){
    if(s.assignment==='B'){kept.push(s);continue;}
    const [near,far]=sign*(s.b[axis]-s.a[axis])>=0?[s.a,s.b]:[s.b,s.a];
    const start=sign*(near[axis]-cut),end=sign*(far[axis]-cut);
    if(start>eps){kept.push(s);continue;}
    if(end<=eps){
      if(start>=-eps&&end>=-eps)throw Error(label+'有沿截面重合的折线。');
      continue;
    }
    if(start< -eps&&Math.abs(near[along]-far[along])>eps)throw Error(label+'有额外的斜穿折线。');
    const y=near[along],dy=far[along]-y;
    if(y>eps&&y<side-eps){
      const i=ports.findIndex(p=>Math.abs(y-p)<=eps);
      if(i<0)throw Error(label+'在 '+y+' 处有额外端口。');
      const slope=Math.abs(dy)<=eps?0:Math.sign(dy);
      if(Math.abs(dy-slope*end)>eps||rays[i].has(slope))throw Error(label+'在 '+y+' 处的入线角度或数量不符。');
      rays[i].set(slope,s.assignment);
    }
    if(start>=0){kept.push(s);continue;}
    const p:Point=[...near];p[axis]=cut;
    kept.push(near===s.a?{...s,a:p}:{...s,b:p});
  }
  let profiles=portProfiles;
  rays.forEach((row,i)=>{
    const pattern=[-1,0,1].map(k=>row.get(k)??'-').join('');
    const matches=profiles.filter(row=>row[i]===pattern);
    if(!matches.length){
      const expected=new Set(profiles.map(row=>describePort(row[i],axis)));
      throw Error(label+'在 '+ports[i]+' 处的端口不匹配，需要'+[...expected].join(' 或 ')+'，实际为'+describePort(pattern,axis)+'。');
    }
    profiles=matches;
  });
  return kept;
}

export function assembleJoin(first:Doc,second:Doc,layout:JoinLayout,rule:JoinRule,custom?:Doc):JoinAssembly {
  if(layout.direction!=='right'&&layout.direction!=='below')throw Error('连接方向无效。');
  if(layout.frame!==undefined)return frameJoin(first,second,layout,layout.frame,rule,custom);
  const axis=layout.direction==='right'?0:1;
  const point=(u:number,v:number):Point=>axis===0?[u,v]:[v,u];
  const [width,height]=point(2*side,side);
  const outer=(s:Line)=>s.assignment!=='B'||s.a[axis]!==side||s.b[axis]!==side;
  const a=place(first,layout.first,axis,false).filter(outer),b=place(second,layout.second,axis,true).filter(outer);
  const name=first.name+' + '+second.name;
  const line=(id:string,a:Point,b:Point,assignment:Line['assignment']):Line=>({id,a,b,assignment,angle:defaultAngle(assignment)});
  const before:Doc={name,paper:{width,height},segments:[...a,...b,line('seam',point(side,0),point(side,side),'B')]};
  let segments:Line[];
  if(rule==='custom'){
    if(!custom)throw Error('请先提供自定义合并结果。');
    segments=normalize(custom,width,height,'自定义结果');
  }else if(rule==='strip'){
    segments=[...trim(a,axis,false),...trim(b,axis,true),
      ...ports.map((y,i)=>line('strip'+i,point(140,y),point(180,y),bridge[i]))];
  }else{
    segments=[...a,...b];
    if(rule==='hinge'){
      segments.push(line('h0',point(side,0),point(side,20),'M'),line('h1',point(side,20),point(side,140),'V'),
        line('h2',point(side,140),point(side,side),'M'));
    }else if(rule!=='direct')throw Error('未知的连接规则。');
  }
  const cp:Doc={name,paper:{width,height},segments:structuredClone(segments)};
  return {before,cp,changes:joinChanges(before,cp)};
}

/** Compare coverage on common supporting lines, independent of source IDs,
 * segmentation and endpoint order. Crossings do not split an edit. */
export function joinChanges(before:Doc,after:Doc):JoinEdit[] {
  return compareChanges(before,after,false);
}

function compareChanges(before:Doc,after:Doc,overlay:boolean):JoinEdit[] {
  const left=lines(before),all=[...left,...lines(after)];
  const parent=all.map((_,i)=>i);
  function root(i:number):number {
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  }
  function collinear({a,b}:Line,s:Line){
    const u=sub(b,a),tol=eps*distance(a,b);
    return Math.abs(cross(u,sub(s.a,a)))<=tol&&Math.abs(cross(u,sub(s.b,a)))<=tol;
  }
  for(const [i,j] of overlappingSegmentPairs(all,eps)){
    if(collinear(all[i],all[j])&&collinear(all[j],all[i]))parent[root(j)]=root(i);
  }
  const groups=new Map<number,number[]>();
  all.forEach((_,i)=>{
    const r=root(i);
    if(!groups.has(r))groups.set(r,[]);
    groups.get(r)!.push(i);
  });
  const changes:JoinEdit[]=[];
  for(const [r,indices] of groups){
    const [dx,dy]=sub(all[r].b,all[r].a),axis=Math.abs(dx)>=Math.abs(dy)?0:1;
    const events=indices.flatMap(i=>{
      const {a,b}=all[i],sign=a[axis]<b[axis]?1:-1;
      return [{p:a,i,delta:sign},{p:b,i,delta:-sign}];
    }).sort((a,b)=>a.p[axis]-b.p[axis]);
    const active=[new Map<JoinInk,number>(),new Map<JoinInk,number>()];
    const byInk=overlay?new Map<JoinInk,JoinEdit>():undefined;
    let previous:JoinEdit|undefined;
    for(let n=0;n<events.length;){
      const a=events[n].p;
      do{
        const {i,delta}=events[n++],counts=active[i<left.length?0:1],ink=all[i].assignment;
        const count=(counts.get(ink)??0)+delta;
        if(count)counts.set(ink,count);else counts.delete(ink);
      }while(n<events.length&&distance(a,events[n].p)<=eps);
      if(n===events.length)break;
      const b=events[n].p;
      // The same interval can lose both an M and a V. Coalesce each
      // independently even if an intersection splits just one source.
      if(byInk&&active[1].size<=1){
        const to=active[1].keys().next().value??null;
        for(const from of active[0].size?active[0].keys():[null]){
          if(from===to)continue;
          const prior=byInk.get(from);
          if(prior&&prior.after===to&&distance(prior.b,a)<=eps)prior.b=[...b];
          else{
            const edit:JoinEdit={a:[...a],b:[...b],before:from,after:to};
            changes.push(edit);
            byInk.set(from,edit);
          }
        }
        continue;
      }
      const [from,to]=active.map(counts=>{
        if(counts.size>1)throw Error('同一张图上存在重合且山谷或纸边类型冲突的线段。');
        return counts.keys().next().value??null;
      });
      if(from===to){previous=undefined;continue;}
      if(previous&&previous.before===from&&previous.after===to)previous.b=[...b];
      else{
        previous={a:[...a],b:[...b],before:from,after:to};
        changes.push(previous);
      }
    }
  }
  return changes;
}

/** Use a face's rigid motion, including reflection. A centre on a crease or
 * vertex must have the same image through every incident material face. */
export function joinCenterDistance(result:FlatFoldResult,cp:Doc,layout:JoinLayout):number|undefined {
  const {status,vertices,faces,modified}=result.geometry;
  if(status!=='ready'||modified||!faces.length||hasMaterialTopology(cp))return;
  const graph=buildFold(cp).graph,source=graph.vertices_coords,tol=epsilonFor(cp);
  if(source.length!==vertices.length||graph.faces_vertices?.length!==faces.length||
    vertices.some(p=>!p.every(Number.isFinite))||faces.some((face,i)=>{
      const ids=graph.faces_vertices![i];
      return face.length!==ids.length||face.some((id,j)=>id!==ids[j]);
    }))return;
  function project(p:Point):Point|undefined {
    let mapped:Point|undefined;
    for(const f of flatCreaseFacesAtPoint(graph,p,tol)){
      const face=faces[f],a=face[0];
      const b=face.reduce((best,i)=>distance(source[a],source[i])>distance(source[a],source[best])?i:best,a);
      const u=sub(source[b],source[a]),v=sub(vertices[b],vertices[a]),length=distance(source[a],source[b]);
      if(length<=tol||Math.abs(length-distance(vertices[a],vertices[b]))>tol)return;
      const offset=(i:number)=>cross(u,sub(source[i],source[a]));
      const c=face.reduce((best,i)=>Math.abs(offset(i))>Math.abs(offset(best))?i:best,a);
      if(Math.abs(offset(c))<=tol*length)return;
      const sign=Math.sign(offset(c)*cross(v,sub(vertices[c],vertices[a])));
      function map(q:Point):Point{
        const d=sub(q,source[a]),x=(u[0]*d[0]+u[1]*d[1])/(length*length),y=sign*cross(u,d)/(length*length);
        return [vertices[a][0]+x*v[0]-y*v[1],vertices[a][1]+x*v[1]+y*v[0]];
      }
      if(!sign||face.some(i=>distance(map(source[i]),vertices[i])>tol))return;
      const next=map(p);
      if(mapped&&distance(mapped,next)>tol)return;
      mapped=next;
    }
    return mapped;
  }
  const center=([x,y,size]:JoinBox):Point=>[x+size/2,y+size/2];
  const a=project(layout.frame?center(layout.frame.first):[80,80]);
  const b=project(layout.frame?center(layout.frame.second):layout.direction==='right'?[240,80]:[80,240]);
  if(a&&b)return distance(a,b)<=tol?0:distance(a,b);
}
