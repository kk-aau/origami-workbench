import {pointBounds} from '../core/pointBounds';
import type {Doc,Point} from '../core/types';
import {assembleCorners,isCornerBasis} from './hydrangeaCornerGeometry';
import {gardenSources,sameGarden} from './hydrangeaGarden';
import type {CornerPlan,CornerTarget,GardenTarget} from './hydrangeaGardenTypes';
import {joinChanges} from './hydrangeaJoinGeometry';
import type {HydrangeaCatalog,HydrangeaWorkInfo,HydrangeaWorkUnit} from './hydrangeaLibrary';

export type FlowerTarget=GardenTarget|CornerTarget;
export type CornerChoice={unit:HydrangeaWorkUnit;from:'作品快照'|'单元库'};
export type CornerDesign=ReturnType<ReturnType<typeof cornerPlanner>['compose']>;
export const cornerNames=['左上','右上','左下','右下'];
export const cornerTurns=[270,0,180,90];

export function sameTarget(a:FlowerTarget,b:FlowerTarget){
  if('rings' in a)return 'rings' in b&&sameGarden(a,b);
  return 'cornerIds' in b&&a.cornerIds.every((row,r)=>row.every((id,c)=>id===b.cornerIds[r][c]));
}
export function cornerTarget(plan:CornerPlan):CornerTarget{
  return {cornerIds:plan.cells.map(row=>row.map(x=>x.unitId))};
}
export function sameCorners(id:string):CornerTarget{
  return {cornerIds:[[id,id],[id,id]]};
}
export function turnCorners({cornerIds:[[a,b],[c,d]]}:CornerTarget):CornerTarget{
  return {cornerIds:[[c,a],[d,b]]};
}
export function putCorner({cornerIds}:CornerTarget,index:number,id:string):CornerTarget{
  return {cornerIds:cornerIds.map((row,r)=>row.map((current,c)=>r*2+c===index?id:current))};
}

function inkLength(doc:Doc){
  let length=0;
  for(const {a,b,assignment} of doc.segments)if(assignment==='V'||assignment==='M')
    length+=Math.hypot(a[0]-b[0],a[1]-b[1]);
  return length;
}

/** Test the whole generated sheet against a library record in its own paper frame.
 * Length only rejects obvious mismatches. The final comparison is line by line. */
export function sameCornerSheet(cp:Doc,reference:Doc){
  try{
    const edge=reference.segments.filter(s=>s.assignment==='B').flatMap(s=>[s.a,s.b]);
    const {minX,minY,maxX,maxY}=pointBounds(edge);
    const scale=cp.paper.width/(maxX-minX);
    if(!edge.length||!Number.isFinite(scale)||Math.abs((maxY-minY)*scale-cp.paper.height)>1e-6||
       Math.abs(inkLength(cp)-inkLength(reference)*scale)>4e-6*(cp.segments.length+reference.segments.length))return false;
    const place=([x,y]:Point):Point=>[(x-minX)*scale,(y-minY)*scale];
    return !joinChanges(cp,{...reference,segments:reference.segments.map(s=>({...s,a:place(s.a),b:place(s.b)}))}).length;
  }catch{return false;}
}

export function cornerPlanner(catalog:HydrangeaCatalog,saved?:HydrangeaWorkInfo){
  const {files,capture,originals,archive}=gardenSources(catalog,saved);
  const choices:CornerChoice[]=[];
  for(const unit of originals)if(isCornerBasis(unit.cp))
    choices.push({unit,from:'作品快照'});
  for(const unit of files)if(isCornerBasis(unit.cp))
    choices.push({unit:capture(unit),from:'单元库'});
  // Use the simplest compatible crease pattern as a starting point.
  choices.sort((a,b)=>a.unit.cp.segments.length-b.unit.cp.segments.length);
  const index=new Map(choices.map((choice,i)=>[choice.unit.id,{...choice,number:i+1}]));
  const compose=({cornerIds}:CornerTarget)=>{
    if(cornerIds.length!==2||cornerIds.some(row=>row.length!==2))throw Error('四角拼花需要完整的四个角。');
    const sources=cornerIds.map(row=>row.map(id=>{
      const item=index.get(id);
      if(!item)throw Error('找不到对应角花。请从单元库选择与搭接带相容的单元。');
      return item;
    }));
    const {units,manualUnitIds}=archive([...new Set(sources.flat().map(s=>s.unit))]);
    const plan:CornerPlan={version:1,cells:cornerIds.map(row=>row.map(unitId=>({unitId})))};
    const sheet=assembleCorners(sources.map(row=>row.map(s=>s.unit.cp)));
    const match=catalog.entries.find(item=>sameCornerSheet(sheet.cp,item.cp));
    return {...sheet,kind:'corners' as const,rows:2,cols:2,plan,units,manualUnitIds,match,sources};
  };
  return {choices,compose};
}
