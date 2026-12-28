import type {Doc} from '../core/types';
import {gardenBasis,isGardenBasis} from './hydrangeaGardenBasis';
import {assembleGarden} from './hydrangeaGardenGeometry';
import {gardenCellLabel,type GardenPlan,type GardenTarget} from './hydrangeaGardenTypes';
import {unitRows} from './hydrangeaTree';
import {assembleJoin,joinChanges} from './hydrangeaJoinGeometry';
import {defaultJoinLayout,type JoinLayout,type JoinRule,type JoinSource} from './hydrangeaJoinTypes';
import {workUnitSnapshot,type HydrangeaCatalog,type HydrangeaWorkInfo,type HydrangeaWorkUnit} from './hydrangeaLibrary';

export const gardenPresets:{name:string;target:GardenTarget}[]=[
  {name:'四花渐变',target:{rings:[[2,3],[4,5]],gapX:2,gapY:2}},
  {name:'中心留空',target:{rings:[[2,3,2],[3,0,3],[2,3,2]],gapX:1,gapY:1}},
  {name:'十字花簇',target:{rings:[[0,2,0],[2,3,2],[0,2,0]],gapX:0,gapY:0}},
  {name:'一字花带',target:{rings:[[2,3,4,5]],gapX:1,gapY:1}},
  {name:'方瓣九宫',target:{rings:[[1,1,1],[1,1,1],[1,1,1]],gapX:2,gapY:2}},
];
export function gardenTarget({cells,gapX,gapY}:GardenPlan):GardenTarget{
  return {rings:cells.map(row=>row.map(cell=>cell.rings)),gapX,gapY};
}
export function sameGarden(a:GardenTarget,b:GardenTarget){
  return a.gapX===b.gapX&&a.gapY===b.gapY&&a.rings.length===b.rings.length&&
    a.rings.every((row,i)=>row.length===b.rings[i].length&&row.every((n,j)=>n===b.rings[i][j]));
}
export function resizeGarden(target:GardenTarget,rows:number,cols:number,fill:number):GardenTarget{
  if(!Number.isSafeInteger(rows)||!Number.isSafeInteger(cols)||rows<1||cols<1)
    throw Error('行数和列数应是正整数。');
  return {...target,rings:Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>target.rings[r]?.[c]??fill))};
}

/** Retain manual references independently of the units selected by a layout. */
export function gardenSources(catalog:HydrangeaCatalog,saved?:HydrangeaWorkInfo){
  const originals=saved?.units??[],archived=new Set(originals.map(u=>u.id));
  const selected=new Set((saved?.garden??saved?.corners)?.cells.flat().map(x=>x.unitId));
  const manual=new Set(saved?.manualUnitIds);
  const extra=originals.filter(u=>!selected.has(u.id)||manual.has(u.id));
  const files=catalog.entries.filter(u=>!archived.has(u.id));
  const index=new Map(unitRows(catalog.entries).map(row=>[row.unit.id,row]));
  const capture=(unit:HydrangeaWorkUnit)=>workUnitSnapshot(unit,unit.parentId?index.get(unit.parentId)?.unit:undefined,index.get(unit.id)?.category);
  // Keep a manually attached unit when it is put on the sheet and later
  // replaced. Its snapshot appears only once, even in the intermediate save.
  function archive(placed:HydrangeaWorkUnit[]){
    const ids=new Set(placed.map(u=>u.id)),manualUnitIds=extra.filter(u=>ids.has(u.id)).map(u=>u.id);
    const units=[...placed,...extra.filter(u=>!ids.has(u.id))];
    return {units,manualUnitIds:manualUnitIds.length?manualUnitIds:undefined};
  }
  return {extra,files,capture,originals,archive};
}
interface GardenSource {unit:HydrangeaWorkUnit;from:'作品快照'|'单元库'|'内置构造'}
export interface GardenSeam {
  r:number;c:number;vertical:boolean;gap:number;first:number;second:number;record?:string;
}
export type GardenDesign=ReturnType<ReturnType<typeof gardenPlanner>>;

function pairLayout(vertical:boolean,gap:number):JoinLayout{
  const layout=defaultJoinLayout();
  if(vertical)layout.direction='below';
  if(gap<2){
    const offset=120+gap*20;
    layout.frame={width:vertical?160:160+offset,height:vertical?160+offset:160,
      first:[0,0,160],second:vertical?[0,offset,160]:[offset,0,160]};
  }
  return layout;
}
function sameFrame(a:JoinLayout['frame'],b:JoinLayout['frame']){
  if(!a||!b)return a===b;
  return a.width===b.width&&a.height===b.height&&a.first.every((v,i)=>v===b.first[i])&&
    a.second.every((v,i)=>v===b.second[i]);
}
const pairCells=(a:Doc,b:Doc,vertical:boolean)=>vertical?[[a],[b]]:[[a,b]];

/** Isolate a single connection with the other edges restored. Keep both
 * original snapshots. A pair always runs its own complete flat fold. */
export function gardenPair(design:GardenDesign,seam:GardenSeam){
  const {first:a,second:b,vertical,gap,r,c}=seam;
  const source=(n:number):JoinSource=>{
    const {unit}=design.sources.find(s=>s.rings===n)!;
    return {unitId:unit.id,revision:unit.revision,name:unit.name,cp:unit.cp};
  };
  const first=source(a),second=source(b),layout=pairLayout(vertical,gap);
  const {cp}=assembleGarden(pairCells(gardenBasis(a),gardenBasis(b),vertical),gap,gap);
  let rule:JoinRule='custom';
  if(gap===2&&a>=2&&b>=2){
    try{
      const example=assembleJoin(first.cp,second.cp,layout,'strip');
      if(!joinChanges(example.cp,cp).length)rule='strip';
    }catch{/* Equivalent archived CPs can have different source subdivisions. */}
  }
  const title=gardenCellLabel(a)+' ＋ '+gardenCellLabel(b)+' · '+(vertical?'上下':'左右')+' · '+(gap?'隔 '+gap+' 格':'密排');
  const notes='取自花阵第 '+(r+1)+' 行第 '+(c+1)+' 列'+(vertical?'向下':'向右')+'的接缝。还原其余三边后单独求解。';
  return {first,second,layout,rule,title,notes,custom:rule==='custom'?cp:undefined};
}

/** Each editor owns these caches. The catalogue and archived work are immutable
 * for the lifetime of a planner. Pick by actual crease coverage, never by title.
 * Build the whole sheet in one standard frame to remove arbitrary CP offsets,
 * scales and redundant splits without changing the archived source. */
export function gardenPlanner(catalog:HydrangeaCatalog,saved?:HydrangeaWorkInfo){
  const {extra,files,capture,originals,archive}=gardenSources(catalog,saved);
  const oldIds=new Map(saved?.garden?.cells.flat().map(x=>[x.rings,x.unitId]));
  const ids=new Set([...catalog.entries,...originals].map(u=>u.id));
  const templates=new Map<number,Doc>(),picked=new Map<number,GardenSource>();
  const records=new Map<string,string|undefined>();
  const basis=(n:number)=>{
    if(!templates.has(n))templates.set(n,gardenBasis(n));
    return templates.get(n)!;
  };
  function pick(n:number):GardenSource{
    const old=originals.find(u=>u.id===oldIds.get(n));
    if(old){
      if(!isGardenBasis(old.cp,n))throw Error(gardenCellLabel(n)+'的来源快照与布局不符。');
      return {unit:old,from:'作品快照'};
    }
    const attached=extra.find(u=>isGardenBasis(u.cp,n));
    if(attached)return {unit:attached,from:'作品快照'};
    const reference=n===1?'cfw-6':'cfw-7';
    const preferred=(u:HydrangeaWorkUnit)=>u.referenceId===reference&&u.depth===n;
    const match=files.find(u=>preferred(u)&&isGardenBasis(u.cp,n))??files.find(u=>!preferred(u)&&isGardenBasis(u.cp,n));
    if(match)return {unit:capture(match),from:'单元库'};
    let id='garden-v1-'+n;
    while(ids.has(id))id+='-';
    ids.add(id);
    const cp=basis(n);
    return {from:'内置构造',unit:workUnitSnapshot({id,revision:1,updated:new Date().toISOString(),
      name:cp.name,cp,depth:n,family:'紫阳花设计',category:'内置构造',side:'front',notes:n===0?'交叉褶过渡，保留连接，不折花芯。':'按花位目标构造。'})};
  }
  // A connection record is supporting evidence only for a geometrically
  // identical ordered pair. Its layer solution cannot certify a larger sheet.
  function reference(a:number,b:number,vertical:boolean,gap:number){
    const key=[a,b,vertical,gap].join('/');
    if(!records.has(key)){
      const record=catalog.joins?.find(j=>{
        const l=j.layout;
        if(j.status!=='verified'||l.direction!==(vertical?'below':'right')||
          l.first.flip||l.second.flip||l.first.turn||l.second.turn||j.centerDistance===undefined||Math.abs(j.centerDistance-40-gap*20)>1e-5||
          !sameFrame(l.frame,pairLayout(vertical,gap).frame)||
          !isGardenBasis(j.first.cp,a)||!isGardenBasis(j.second.cp,b))return false;
        const pair=pairCells(basis(a),basis(b),vertical);
        return !joinChanges(assembleGarden(pair,gap,gap).cp,j.cp).length;
      });
      records.set(key,record?.name);
    }
    return records.get(key);
  }
  return ({rings,gapX,gapY}:GardenTarget)=>{
    const rows=rings.length,cols=rings[0]?.length;
    if(!cols||rings.some(row=>row.length!==cols))throw Error('花阵的行列不完整。');
    const counts=new Map<number,number>();
    for(const row of rings)for(const n of row){
      if(!Number.isInteger(n)||n<0||n>10)throw Error('请选择有效的单元圈数。');
      counts.set(n,(counts.get(n)??0)+1);
    }
    const flowers=rows*cols-(counts.get(0)??0);
    if(!flowers)throw Error('所有花位都已留白。请点选至少一个花位，放入花朵。');
    if(counts.has(1)&&counts.size>1)throw Error('方瓣 C 采用四线连接，暂不与八线单元混排。');
    const sources=[...counts.keys()].sort((a,b)=>a-b).map(n=>{
      if(!picked.has(n))picked.set(n,pick(n));
      return {...picked.get(n)!,rings:n,count:counts.get(n)!};
    });
    const plan:GardenPlan={version:1,gapX,gapY,cells:rings.map(row=>row.map(n=>({rings:n,unitId:picked.get(n)!.unit.id})))};
    const {units,manualUnitIds}=archive(sources.map(s=>s.unit));
    const sheet=assembleGarden(rings.map(row=>row.map(basis)),gapX,gapY);
    const seams:GardenSeam[]=[];
    rings.forEach((row,r)=>row.forEach((first,c)=>{
      function add(second:number,vertical:boolean,gap:number){
        seams.push({r,c,vertical,first,second,gap,record:reference(first,second,vertical,gap)});
      }
      if(c+1<cols)add(row[c+1],false,gapX);
      if(r+1<rows)add(rings[r+1][c],true,gapY);
    }));
    return {...sheet,kind:'garden' as const,plan,units,manualUnitIds,sources,seams,flowers,rows,cols,
      outputWidth:80+(cols-1)*(40+20*gapX),outputHeight:80+(rows-1)*(40+20*gapY)};
  };
}
