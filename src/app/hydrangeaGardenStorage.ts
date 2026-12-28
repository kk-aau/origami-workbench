import type {Doc} from '../core/types';
import {assembleCorners,isCornerBasis} from './hydrangeaCornerGeometry';
import {gardenBasis,isGardenBasis} from './hydrangeaGardenBasis';
import {assembleGarden} from './hydrangeaGardenGeometry';
import type {CornerPlan,GardenPlan} from './hydrangeaGardenTypes';
import type {HydrangeaUnit} from './hydrangeaLibrary';

/** 布局按编号引用快照，作品还可另外收录与布局无关的参考单元。 */
export function gardenSnapshot(plan:GardenPlan,units:HydrangeaUnit[]):GardenPlan {
  if(!plan||plan.version!==1)throw Error('花阵布局版本不支持。');
  const {gapX,gapY,cells}=plan;
  if(![gapX,gapY].every(g=>[0,1,2].includes(g)))throw Error('花阵横向和纵向间隔须为 0、1 或 2 格。');
  if(!Array.isArray(cells)||!Array.isArray(cells[0])||!cells[0].length)throw Error('花阵布局不能为空。');
  const ids=new Set(units.map(unit=>unit.id));
  const sources=new Map<number,string>(),counts=new Map<string,number>();
  // Array.from 也检查稀疏数组的空位，避免写入后变成 null。
  const copy=Array.from(cells,row=>{
    if(!Array.isArray(row)||row.length!==cells[0].length)throw Error('花阵每行的格数必须一致。');
    return Array.from(row,cell=>{
      if(!cell||!Number.isInteger(cell.rings)||cell.rings<0||cell.rings>10)
        throw Error('花阵每格须指定 0 到 10 的整数圈数。');
      const {rings,unitId}=cell;
      if(!ids.has(unitId))throw Error('花阵缺少对应的来源单元快照。');
      if(sources.has(rings)&&sources.get(rings)!==unitId||counts.has(unitId)&&counts.get(unitId)!==rings)
        throw Error('花阵的圈数与来源单元必须一一对应。');
      sources.set(rings,unitId);
      counts.set(unitId,rings);
      return {rings,unitId};
    });
  });
  if(sources.size===1&&sources.has(0))throw Error('花阵不能全部留白。');
  if(sources.has(1)&&sources.size!==1)throw Error('方瓣 C 只能单独铺满花阵。');
  return {version:1,gapX,gapY,cells:copy};
}

export function cornerSnapshot(plan:CornerPlan,units:HydrangeaUnit[]):CornerPlan {
  if(!plan||plan.version!==1)throw Error('四角布局版本不支持。');
  if(!Array.isArray(plan.cells)||plan.cells.length!==2)throw Error('四角布局须为 2 行 2 列。');
  const ids=new Set(units.map(unit=>unit.id));
  const cells=Array.from(plan.cells,row=>{
    if(!Array.isArray(row)||row.length!==2)throw Error('四角布局须为 2 行 2 列。');
    return Array.from(row,cell=>{
      if(!cell||!ids.has(cell.unitId))throw Error('四角布局缺少对应的来源单元快照。');
      return {unitId:cell.unitId};
    });
  });
  return {version:1,cells};
}

function sameCP(actual:Doc,expected:Doc){
  return actual.paper.width===expected.paper.width&&actual.paper.height===expected.paper.height&&
    actual.segments.length===expected.segments.length&&actual.segments.every(({a,b,assignment,angle},i)=>{
      const s=expected.segments[i];
      return a[0]===s.a[0]&&a[1]===s.a[1]&&b[0]===s.b[0]&&b[1]===s.b[1]&&
        assignment===s.assignment&&angle===s.angle;
    });
}

/** 只复用上一次整库核对过的输入。改作者或分类不必重新组装，不在存储层求解平折。 */
export function verifyWorkGeometry(entries:HydrangeaUnit[],cache?:Set<string>){
  const current=new Set<string>(),bases=new Map<number,Doc>();
  for(const {cp,work} of entries){
    const plan=work?.garden??work?.corners;
    if(!plan||!work)continue;
    const snapshots=new Map(work.units.map(u=>[u.id,u.cp]));
    const sources=new Map<string,Doc>();
    for(const row of plan.cells)for(const {unitId} of row)sources.set(unitId,snapshots.get(unitId)!);
    if(cache){
      const key=JSON.stringify([plan,[...sources],cp.paper,cp.segments]);
      current.add(key);
      if(cache.has(key))continue;
    }
    if(work.corners){
      for(const source of sources.values()){
        if(!isCornerBasis(source))throw Error('四角布局引用的单元不支持四角连接。');
      }
      const expected=assembleCorners(work.corners.cells.map(row=>row.map(cell=>sources.get(cell.unitId)!)));
      if(!sameCP(cp,expected.cp))throw Error('四角作品的整张 CP 与布局或来源单元不符。');
      continue;
    }
    const {cells,gapX,gapY}=work.garden!;
    const checked=new Set<number>();
    for(const row of cells)for(const {rings,unitId} of row){
      if(checked.has(rings))continue;
      checked.add(rings);
      const source=sources.get(unitId)!;
      if(!bases.has(rings))bases.set(rings,gardenBasis(rings));
      // 旧单元可以有不同的比例、分段和端点顺序，整图使用标准化后的单元。
      if(!sameCP(source,bases.get(rings)!)&&!isGardenBasis(source,rings))
        throw Error('花阵所用单元的折痕与标注的圈数不符。');
    }
    if(cp.segments.length<cells.length*cells[0].length)throw Error('花阵的整张 CP 不完整。');
    const expected=assembleGarden(cells.map(row=>row.map(cell=>bases.get(cell.rings)!)),gapX,gapY);
    if(!sameCP(cp,expected.cp))throw Error('花阵的整张 CP 与布局或来源单元不符。');
  }
  if(cache){
    cache.clear();
    for(const key of current)cache.add(key);
  }
}
