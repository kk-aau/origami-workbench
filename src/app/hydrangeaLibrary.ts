import {validReferenceId,categoryName,categoryPaths,categoryKey,catalogFromPaths,appendPaths,addCategory,editCategory,ensurePath as ensureCategories} from './hydrangeaCategories';
import {validateDoc,type Doc,type FlatFoldResult} from '../core/types';
import {validateRelativeLayerConstraints,relativeLayerConstraintsMatch} from '../core/relativeLayerConstraints';
import {hasMaterialTopology} from '../core/materialTopology';
import {preferenceStorage} from './preferenceStorage';
import type {HydrangeaJoin,JoinInput} from './hydrangeaJoinTypes';
import {joinSnapshot,verifyJoinGeometry} from './hydrangeaJoinStorage';
import type {CornerPlan,GardenPlan} from './hydrangeaGardenTypes';
import {cornerSnapshot,gardenSnapshot,verifyWorkGeometry} from './hydrangeaGardenStorage';

export type HydrangeaRelation='shape'|'expand';
export type HydrangeaLibraryKind='unit'|'work';
export interface HydrangeaWorkUnit extends HydrangeaUnit {
  source?:{category?:string;parentName:string;parentRevision:number};
}
export interface HydrangeaWorkInfo {
  author:string;
  units:HydrangeaWorkUnit[];
  garden?:GardenPlan;
  corners?:CornerPlan;
  /** Layout sources also deliberately linked as references by the user. */
  manualUnitIds?:string[];
}
export interface UnitInput {
  referenceId?:string;
  work?:HydrangeaWorkInfo;
  category?:string;
  solutions?:HydrangeaSolution[];
  parentId?:string;
  /** 相对于上级的局部整形或结构扩充。旧单元未标注时不推断。 */
  relation?:HydrangeaRelation;
  name:string;
  family:string;
  depth:number|null;
  side:'front'|'back'|'both';
  /** Unit-local definition of front. The CP and saved +Z orders stay unchanged. */
  swapSides?:boolean;
  notes:string;
  cp:Doc;
}
export interface HydrangeaUnit extends UnitInput {id:string;revision:number;updated:string}
export interface HydrangeaCatalog {
  entries:HydrangeaUnit[];
  categories:string[];
  categoryPaths?:string[][];
  referenceSlots?:{referenceId:string;category:string}[];
  joins?:HydrangeaJoin[];
}
export interface HydrangeaSolution {name:string;layers:FlatFoldResult['layers'];startingFace?:number}
const libraries={
  unit:{title:'单元',format:'zhezhi.hydrangea-library',version:2},
  work:{title:'作品',format:'zhezhi.hydrangea-works',version:1}
} as const;
type StoragePort=Pick<typeof preferenceStorage,'getItemAsync'|'compareAndSetAsync'>;

/** Map the unit's button labels to the camera used by both drawing and layer editing. */
export function unitPaperSide(view:'front'|'back',swapSides=false):'front'|'back'{
  return swapSides?(view==='front'?'back':'front'):view;
}

export function unitCP(source:Doc,name=source.name):Doc {
  validateDoc(source);
  if(hasMaterialTopology(source)) throw Error('紫阳花 CP 暂不支持此材料拓扑。');
  if(!source.segments.some(s=>s.assignment!=='B'&&s.assignment!=='A')) throw Error('请至少绘制一条折线。');
  const {width,height}=source.paper;
  const segments=source.segments.map<Doc['segments'][number]>(({id,a,b,assignment,angle,displayColor,localCPFrame})=>{
    if(!id.trim() || (a[0]===b[0]&&a[1]===b[1]) || (localCPFrame!==undefined&&localCPFrame!==true))
      throw Error('CP 线段无效。');
    return {id,a:structuredClone(a),b:structuredClone(b),assignment,angle,
      ...(displayColor!==undefined?{displayColor}:{}),...(localCPFrame?{localCPFrame}:{})};
  });
  return {name,paper:{width,height},segments};
}

function checkedSolution({name,layers,startingFace}:HydrangeaSolution,faceCount?:number):HydrangeaSolution {
  if(typeof name!=='string'||!name.trim()||name.length>120) throw Error('请填写不超过 120 字的层序解名称。');
  if(layers?.status!=='solved'||typeof layers.message!=='string'||!Array.isArray(layers.faceOrders))
    throw Error('只能记录已求解的层序关系。');
  const {solutionIndex,solutionCount,solutionCountExact,faceOrder,constraints,relativeConstraints}=layers;
  const index=solutionIndex===undefined?0:solutionIndex;
  if(!Number.isSafeInteger(index)||index<0||
     solutionCount!==undefined&&(!Number.isSafeInteger(solutionCount)||solutionCount<=index)||
     solutionCountExact!==undefined&&(typeof solutionCountExact!=='string'||!(/^[1-9]\d*$/).test(solutionCountExact)||
      BigInt(solutionCountExact)<=BigInt(index)||solutionCount!==undefined&&String(solutionCount)!==solutionCountExact))
    throw Error('层序解编号或数量无效。');
  const count=faceCount??faceOrder?.length??Number.MAX_SAFE_INTEGER;
  const valid=(id:number)=>Number.isSafeInteger(id)&&id>=0&&id<count;
  if(startingFace!==undefined&&!valid(startingFace)||faceOrder!==undefined&&(!Array.isArray(faceOrder)||
      !faceOrder.length||faceOrder.length!==count||new Set(faceOrder).size!==count||!faceOrder.every(valid)))
    throw Error('起始面或纸面排列无效。');
  const pair=(a:number,b:number)=>a<b?a+':'+b:b+':'+a;
  const pairs=new Set<string>();
  for(const row of layers.faceOrders){
    if(!Array.isArray(row)||row.length!==3||!valid(row[0])||!valid(row[1])||row[0]===row[1]||
       (row[2]!==1&&row[2]!==-1)||pairs.has(pair(row[0],row[1]))) throw Error('纸面层序关系无效或重复。');
    pairs.add(pair(row[0],row[1]));
  }
  if(relativeConstraints!==undefined){
    validateRelativeLayerConstraints(relativeConstraints,count);
    const required=new Map<string,number>();
    for(const {above,below} of relativeConstraints){
      const key=pair(above,below);
      if(!pairs.has(key)||required.get(key)===below) throw Error('相对层序缺少对应关系或互相冲突。');
      required.set(key,above);
    }
  }
  if(constraints!==undefined&&(!Array.isArray(constraints)||constraints.some(c=>!c||!valid(c.face)||
      (c.side!=='white'&&c.side!=='color'))||new Set(constraints.map(c=>c.face)).size!==constraints.length))
    throw Error('可见面约束无效或重复。');
  return {name:name.trim(),...(startingFace!==undefined?{startingFace}:{}),layers:{
    status:'solved',message:'已记录层序，使用前需重新验证。',faceOrders:layers.faceOrders.map(([a,b,s])=>[a,b,s]),
    ...(faceOrder?{faceOrder:[...faceOrder]}:{}),
    ...(solutionIndex!==undefined?{solutionIndex}:{}),...(solutionCount!==undefined?{solutionCount}:{}),
    ...(solutionCountExact!==undefined?{solutionCountExact}:{}),
    ...(constraints?{constraints:constraints.map(({face,side})=>({face,side}))}:{}),
    ...(relativeConstraints?{relativeConstraints:relativeConstraints.map(({above,below})=>({above,below}))}:{})
  }};
}

export function makeHydrangeaSolution(name:string,result:FlatFoldResult):HydrangeaSolution {
  const {geometry,layers}=result;
  if(geometry.status!=='ready'||!geometry.faces.length) throw Error('请先完成平折计算。');
  const saved=checkedSolution({name,layers,startingFace:geometry.startingFace},geometry.faces.length);
  if(!relativeLayerConstraintsMatch(geometry.vertices,geometry.faces,layers.faceOrders!,layers.relativeConstraints??[]))
    throw Error('层序结果与相对约束不符。');
  return saved;
}

export function sameHydrangeaSolution(a:HydrangeaSolution,b:HydrangeaSolution):boolean {
  // FOLD 的符号相对于第二个面的法向，不能交换一行中的两个面。
  const identity=({layers}:HydrangeaSolution)=>JSON.stringify([
    [...(layers.faceOrders??[])].sort(),layers.faceOrder,
    layers.constraints?.map(({face,side})=>[face,side]).sort()??[],
    layers.relativeConstraints?.map(({above,below})=>[above,below]).sort()??[]
  ]);
  return identity(a)===identity(b);
}

function categoryTitle(value:string){
  // A snapshot can retain a full path after its source directory has been removed.
  if(typeof value==='string'&&value.trim().length>80&&value.includes(' › ')&&value.split(' › ').every(part=>part.length<=80)&&!/\p{Cc}/u.test(value))
    return value.trim();
  return categoryName(value);
}

function withSource(unit:HydrangeaUnit,source:HydrangeaWorkUnit['source']):HydrangeaWorkUnit {
  if(unit.id===unit.parentId) throw Error('关联单元不能将自己设为上级。');
  if(source===undefined) return unit;
  if(!unit.parentId||!source||typeof source.parentName!=='string'||!source.parentName.trim()||
    source.parentName.length>120||!Number.isSafeInteger(source.parentRevision)||source.parentRevision<1)
    throw Error('关联单元的上级来源无效。');
  const category=source.category===undefined?undefined:categoryTitle(source.category);
  return {...unit,source:{parentName:source.parentName.trim(),parentRevision:source.parentRevision,...(category?{category}:{})}};
}

export function workUnitSnapshot(unit:HydrangeaUnit,parent?:HydrangeaUnit,category?:string):HydrangeaWorkUnit {
  const [copy]=checked([unit]);
  if(!parent) return withSource(copy,(unit as HydrangeaWorkUnit).source);
  if(parent.id!==copy.parentId||parent.work!==undefined) throw Error('关联单元与所选上级不匹配。');
  const title=category===undefined?parent.category:category;
  return withSource(copy,{parentName:parent.name,parentRevision:parent.revision,...(title===''?{}:{category:title})});
}

function workSnapshot(work:HydrangeaWorkInfo|undefined):HydrangeaWorkInfo {
  if(!work||!Array.isArray(work.units)) throw Error('作品必须包含作品信息和关联单元列表。');
  if(typeof work.author!=='string'||work.author.length>120) throw Error('作品作者最多 120 字。');
  if(work.garden!==undefined&&work.corners!==undefined) throw Error('同一作品不能同时保存花阵和四角布局。');
  const units=checked(work.units).map((unit,i)=>withSource(unit,work.units[i].source));
  const revisions=new Map(units.map(unit=>[unit.id,unit.revision]));
  // 不同时点归档的上级可能已经换了位置。旧快照没有版本时沿用原有编号校验。
  checkParents(units,unit=>{
    const id=unit.parentId;
    if(!id||!revisions.has(id)) return undefined;
    return !unit.source||unit.source.parentRevision===revisions.get(id)?id:undefined;
  });
  const garden=work.garden===undefined?undefined:gardenSnapshot(work.garden,units);
  const corners=work.corners===undefined?undefined:cornerSnapshot(work.corners,units);
  const manual=work.manualUnitIds;
  if(manual!==undefined){
    const layout=garden??corners,ids=new Set(layout?.cells.flat().map(x=>x.unitId));
    if(!layout||!Array.isArray(manual)||new Set(manual).size!==manual.length||Array.from(manual).some(id=>!ids.has(id)))
      throw Error('作品附加的单元编号与布局不一致。');
  }
  return {author:work.author.trim(),units,...(garden?{garden}:{}),...(corners?{corners}:{}),
    ...(manual?.length?{manualUnitIds:[...manual]}:{})};
}

function snapshot({referenceId,name,family,depth,side,swapSides,notes,cp,parentId,relation,solutions,category,work}:UnitInput,kind:HydrangeaLibraryKind):UnitInput {
  const label=libraries[kind].title;
  if(kind==='unit'&&work!==undefined) throw Error('单元中不能包含作品，请检查库类型。');
  if(kind==='work'&&(parentId!==undefined||relation!==undefined)) throw Error('作品不能指定上级单元或下级关系。');
  if(referenceId!==undefined&&(kind!=='unit'||!validReferenceId(referenceId)))
    throw Error('单元图录编号无效。');
  const info=kind==='work'?workSnapshot(work):undefined;
  const title=category===undefined||category===''?undefined:categoryTitle(category);
  if(title&&parentId) throw Error('下级单元跟随上级分类，不能单独指定分类。');
  if(parentId!==undefined&&(typeof parentId!=='string'||!parentId.trim())) throw Error('上级单元编号无效。');
  if(relation!==undefined){
    if(!parentId) throw Error('顶层单元不能指定与上级的关系。');
    if(relation!=='shape'&&relation!=='expand') throw Error('下级关系只能是局部整形或结构扩充。');
  }
  if(typeof name!=='string'||!name.trim()||name.length>120) throw Error('请填写不超过 120 字的'+label+'名称。');
  if(typeof family!=='string'||family.length>80||typeof notes!=='string'||notes.length>4000)
    throw Error('系列最多 80 字，备注最多 4000 字。');
  if(depth!==null&&(!Number.isSafeInteger(depth)||depth<0)) throw Error('深度必须是非负整数或留空。');
  if(!['front','back','both'].includes(side)) throw Error(label+'朝向无效。');
  if(swapSides!==undefined&&typeof swapSides!=='boolean')throw Error(label+'正反面设置无效。');
  if(solutions!==undefined&&!Array.isArray(solutions)) throw Error('层序解列表无效。');
  return {...(referenceId?{referenceId}:{}),name:name.trim(),family:family.trim(),depth,side,notes,cp:unitCP(cp,name.trim()),...(parentId?{parentId}:{}),
    ...(relation?{relation}:{}),...(title?{category:title}:{}),...(swapSides?{swapSides:true}:{}),
    ...(solutions?.length?{solutions:solutions.map(solution=>checkedSolution(solution))}:{}),...(info?{work:info}:{})};
}

type RecordInfo=Pick<HydrangeaUnit,'id'|'revision'|'updated'>;
function checkedRecords<T extends RecordInfo>(entries:T[],label:string,copy:(entry:T)=>Omit<T,keyof RecordInfo>) {
  if(!Array.isArray(entries)) throw Error(label+'库缺少记录列表。');
  const ids=new Set<string>();
  return entries.map(entry=>{
    if(!entry||typeof entry!=='object') throw Error(label+'记录无效。');
    const {id,revision,updated}=entry;
    if(typeof id!=='string'||!id.trim()||ids.has(id)||!Number.isSafeInteger(revision)||revision<1||
       typeof updated!=='string'||!Number.isFinite(Date.parse(updated))||new Date(updated).toISOString()!==updated)
      throw Error(label+'编号重复或版本、时间无效。');
    ids.add(id);
    return {...copy(entry),id,revision,updated};
  });
}

function checked(entries:HydrangeaUnit[],kind:HydrangeaLibraryKind='unit'):HydrangeaUnit[] {
  return checkedRecords(entries,libraries[kind].title,entry=>snapshot(entry,kind));
}

function checkedJoins(joins:HydrangeaJoin[]):HydrangeaJoin[] {
  return checkedRecords(joins,'连接',entry=>joinSnapshot(entry,unitCP,checkedSolution));
}

function checkedTree(entries:HydrangeaUnit[]):HydrangeaUnit[] {
  const units=checked(entries);
  checkParents(units,unit=>unit.parentId);
  return units;
}

function checkParents(units:HydrangeaWorkUnit[],parentOf:(unit:HydrangeaWorkUnit)=>string|undefined){
  const parents=new Map(units.map(unit=>[unit.id,parentOf(unit)]));
  const done=new Set<string>();
  for(const unit of units){
    if(done.has(unit.id)) continue;
    const path=new Set<string>();
    let id:string|undefined=unit.id;
    while(id!==undefined&&!done.has(id)){
      if(!parents.has(id)) throw Error('上级单元不存在，请重新选择。');
      if(path.has(id)) throw Error('不能将自己或下级单元设为上级。');
      path.add(id);
      id=parents.get(id);
    }
    for(const visited of path) done.add(visited);
  }
}

function checkedCatalog({entries,categories,categoryPaths:paths,referenceSlots,joins}:HydrangeaCatalog,kind:HydrangeaLibraryKind):HydrangeaCatalog {
  if(!Array.isArray(categories)) throw Error('缺少分类列表。');
  if(paths!==undefined&&(!Array.isArray(paths)||paths.length!==categories.length||
    paths.some((path,i)=>!Array.isArray(path)||path.some(part=>typeof part!=='string')||categoryKey(path)!==categories[i])))
    throw Error('分类路径与分类列表不符。');
  if(kind!=='unit'&&referenceSlots!==undefined) throw Error('作品库不能包含单元图录分类。');
  if(kind!=='unit'&&joins!==undefined) throw Error('作品库不能包含单元连接。');
  const directory=catalogFromPaths([],paths??categories.map(title=>[categoryName(title)]),referenceSlots,
    joins===undefined?undefined:checkedJoins(joins));
  const titles=directory.categories;
  const known=new Set(titles);
  const units=kind==='unit'?checkedTree(entries):checked(entries,kind);
  if(units.some(unit=>unit.category&&!known.has(unit.category))) throw Error('分类不存在，请重新选择。');
  return {...directory,entries:units};
}

function withUsedCategories(entries:HydrangeaUnit[]):HydrangeaCatalog {
  return {entries,categories:[...new Set(entries.flatMap(unit=>unit.category?[categoryName(unit.category)]:[]))]};
}

export function encodeCatalog(catalog:HydrangeaCatalog,kind:HydrangeaLibraryKind='unit'):string {
  return writeCatalog(catalog,kind);
}

function hasLayout(entry:HydrangeaUnit){
  return entry?.work?.garden!==undefined||entry?.work?.corners!==undefined;
}

function writeCatalog(catalog:HydrangeaCatalog,kind:HydrangeaLibraryKind,cache?:Set<string>):string {
  const {format,version}=libraries[kind];
  const data=checkedCatalog(catalog,kind);
  const designed=kind==='work'&&data.entries.some(hasLayout);
  if(designed) verifyWorkGeometry(data.entries,cache);
  else if(data.joins) verifyJoinGeometry(data.joins,cache);
  else cache?.clear();
  const baseVersion=data.categoryPaths||data.referenceSlots?version+1:version;
  return JSON.stringify({format,version:designed?3:data.joins?4:baseVersion,...data});
}

export function decodeCatalog(text:string,kind:HydrangeaLibraryKind='unit'):HydrangeaCatalog {
  return readCatalog(text,kind);
}

function readCatalog(text:string,kind:HydrangeaLibraryKind,cache?:Set<string>):HydrangeaCatalog {
  const {format,version,title}=libraries[kind];
  try {
    const data=JSON.parse(text);
    const other=libraries[kind==='unit'?'work':'unit'];
    if(data?.format===other.format) throw Error('这是'+other.title+'库备份，请在'+other.title+'库中导入。');
    if(data?.format!==format) throw Error('备份格式不支持。');
    if(kind==='unit'&&data.version===4){
      const catalog=checkedCatalog(data,kind);
      if(!catalog.joins) throw Error('缺少连接记录。');
      verifyJoinGeometry(catalog.joins,cache);
      return catalog;
    }
    if(kind==='work'){
      const designed=Array.isArray(data.entries)&&data.entries.some(hasLayout);
      if(data.version===3){
        if(!designed) throw Error('第 3 版作品库缺少设计布局。');
        const catalog=checkedCatalog(data,kind);
        verifyWorkGeometry(catalog.entries,cache);
        return catalog;
      }
      if(designed) throw Error('仅第 3 版作品库可以包含设计布局。');
    }
    cache?.clear();
    if('joins' in data) throw Error('仅第 4 版单元库可以包含连接记录。');
    if(data.version===version+1){
      const catalog=checkedCatalog(data,kind);
      if(!catalog.categoryPaths&&!catalog.referenceSlots) throw Error('缺少多级分类路径。');
      return catalog;
    }
    if('referenceSlots' in data) throw Error('旧版备份不能包含图录分类。');
    if('categoryPaths' in data) throw Error('旧版备份不能包含多级分类路径。');
    if(data.version===version) return checkedCatalog(data,kind);
    if(kind!=='unit'||data.version!==1) throw Error('备份版本不支持。');
    if('categories' in data||!Array.isArray(data.entries)||data.entries.some((unit:HydrangeaUnit)=>'category' in unit))
      throw Error('旧版单元库不应含有分类数据。');
    // Derive titles before normalizing the records. Both sides of a first
    // edit or merge must use the same serialized field order, even with layers.
    const migrated=data.entries.map((unit:HydrangeaUnit)=>{
      const title=typeof unit.family==='string'?unit.family.trim():'';
      return !unit.parentId&&title&&title!=='未分类'&&!/\p{Cc}/u.test(title)?{...unit,category:title}:unit;
    });
    return withUsedCategories(checkedTree(migrated));
  } catch(error) {
    throw Error('紫阳花'+title+'库读取失败，原数据已保留。'+(error instanceof Error?error.message:''));
  }
}

export function encodeUnits(units:HydrangeaUnit[]):string {
  return encodeCatalog(withUsedCategories(units));
}
export function decodeUnits(text:string):HydrangeaUnit[] {
  return decodeCatalog(text).entries;
}

function withoutPrevious<T extends RecordInfo>(units:T[],previous:T,label:string) {
  const current=units.find(unit=>unit.id===previous.id);
  if(!current||JSON.stringify(current)!==JSON.stringify(previous)) throw Error(label+'已更新或删除，请刷新后重试。');
  return units.filter(unit=>unit.id!==previous.id);
}

function additions<T extends RecordInfo>(incoming:T[],local:T[],label:string) {
  const existing=new Map(local.map(entry=>[entry.id,entry]));
  return incoming.filter(entry=>{
    const current=existing.get(entry.id);
    if(!current) return true;
    if(JSON.stringify(current)!==JSON.stringify(entry)) throw Error('备份与本地'+label+'编号相同但内容不同，已取消导入。');
    return false;
  });
}

// Check the catalog observed by the dialog, in addition to the CAS for
// changes between read and write. A title can be reused in another window.
function sameDirectory(a:HydrangeaCatalog,b:HydrangeaCatalog){
  return JSON.stringify(a.referenceSlots)===JSON.stringify(b.referenceSlots)&&
    JSON.stringify(a.categoryPaths)===JSON.stringify(b.categoryPaths)&&a.categories.length===b.categories.length&&a.categories.every((v,i)=>v===b.categories[i])&&
    a.entries.length===b.entries.length&&a.entries.every((unit,i)=>{
      const other=b.entries[i];
      return unit.id===other.id&&unit.revision===other.revision&&unit.updated===other.updated&&
        unit.category===other.category&&unit.parentId===other.parentId&&unit.relation===other.relation;
    });
}

export class HydrangeaLibrary {
  private readonly checkedGeometry=new Set<string>();
  constructor(private storage:StoragePort=preferenceStorage,private readonly kind:HydrangeaLibraryKind='unit'){}
  private get key(){return libraries[this.kind].format+'.v1';}
  private get label(){return libraries[this.kind].title;}
  private read(raw:string|null):HydrangeaCatalog {
    return raw===null?{entries:[],categories:[]}:readCatalog(raw,this.kind,this.checkedGeometry);
  }
  async catalog():Promise<HydrangeaCatalog> {
    return this.read(await this.storage.getItemAsync(this.key));
  }

  async list(){return (await this.catalog()).entries;}

  private async change(apply:(catalog:HydrangeaCatalog)=>HydrangeaCatalog,expected?:HydrangeaCatalog) {
    for(let i=0;i<4;i++){
      const raw=await this.storage.getItemAsync(this.key);
      const catalog=this.read(raw);
      if(expected&&!sameDirectory(catalog,expected))throw Error(this.label+'目录已在其他窗口修改，请刷新后重试。');
      const next=apply(catalog);
      if(next===catalog||await this.storage.compareAndSetAsync(this.key,raw,writeCatalog(next,this.kind,this.checkedGeometry))) return next;
    }
    throw Error(this.label+'库正在被其他窗口修改，请重试。');
  }

  async createCategory(name:string,expected?:HydrangeaCatalog,parentKey?:string){
    return this.change(catalog=>addCategory(catalog,name,parentKey),expected);
  }

  async ensureCategoryPath(parts:string[],expected?:HydrangeaCatalog){
    return this.change(catalog=>ensureCategories(catalog,parts),expected);
  }

  async moveCategory(oldKey:string,newParentKey:string|undefined,expected?:HydrangeaCatalog){
    return this.change(catalog=>editCategory(catalog,oldKey,{move:newParentKey}),expected);
  }

  async relocateCategory(oldKey:string,newLeafName:string,newParentKey:string|undefined,expected?:HydrangeaCatalog){
    return this.change(catalog=>editCategory(catalog,oldKey,{rename:newLeafName,move:newParentKey}),expected);
  }

  async renameCategory(oldKey:string,newLeafName:string,expected?:HydrangeaCatalog){
    return this.change(catalog=>editCategory(catalog,oldKey,{rename:newLeafName}),expected);
  }

  async removeCategory(oldKey:string,expected?:HydrangeaCatalog){
    return this.change(catalog=>editCategory(catalog,oldKey,{remove:true}),expected);
  }

  async assignReference(referenceId:string,category:string,expected?:HydrangeaCatalog){
    if(this.kind!=='unit') throw Error('作品库不能包含单元图录分类。');
    return this.change(catalog=>{
      const slots=[...(catalog.referenceSlots??[])];
      const index=slots.findIndex(slot=>slot.referenceId===referenceId);
      if(index>=0&&slots[index].category===category) return catalog;
      slots[index<0?slots.length:index]={referenceId,category};
      return catalogFromPaths(catalog.entries,categoryPaths(catalog),slots,catalog.joins);
    },expected);
  }

  async saveUnit(input:UnitInput,previous?:HydrangeaUnit,ensurePath?:string[]):Promise<HydrangeaCatalog> {
    if(ensurePath!==undefined&&input.category!==categoryKey(ensurePath)) throw Error('分类与指定路径不符。');
    const copy=snapshot(input,this.kind);
    const old=previous&&checked([previous],this.kind)[0];
    const id=old?.id??crypto.randomUUID();
    return this.change(catalog=>({...(ensurePath===undefined?catalog:ensureCategories(catalog,ensurePath)),entries:[
      {...copy,id,revision:(old?.revision??0)+1,updated:new Date().toISOString()},
      ...(old?withoutPrevious(catalog.entries,old,this.label):catalog.entries)
    ]}));
  }

  async save(input:UnitInput,previous?:HydrangeaUnit){return (await this.saveUnit(input,previous)).entries;}

  async removeUnit(previous:HydrangeaUnit):Promise<HydrangeaCatalog> {
    const [old]=checked([previous],this.kind);
    return this.change(catalog=>{
      const units=catalog.entries;
      if(units.some(unit=>unit.parentId===old.id)) throw Error('请先移走下级单元。');
      return {...catalog,entries:withoutPrevious(units,old,this.label)};
    });
  }

  async remove(previous:HydrangeaUnit){return (await this.removeUnit(previous)).entries;}

  async saveJoin(input:JoinInput,previous?:HydrangeaJoin):Promise<HydrangeaCatalog> {
    if(this.kind!=='unit') throw Error('作品库不能包含单元连接。');
    const copy=joinSnapshot(input,unitCP,checkedSolution);
    const old=previous&&checkedJoins([previous])[0];
    const id=old?.id??crypto.randomUUID();
    return this.change(catalog=>{
      const joins=catalog.joins??[];
      return {...catalog,joins:[{...copy,id,revision:(old?.revision??0)+1,updated:new Date().toISOString()},
        ...(old?withoutPrevious(joins,old,'连接'):joins)]};
    });
  }

  async removeJoin(previous:HydrangeaJoin):Promise<HydrangeaCatalog> {
    if(this.kind!=='unit') throw Error('作品库不能包含单元连接。');
    const [old]=checkedJoins([previous]);
    return this.change(({joins,...catalog})=>{
      const remaining=withoutPrevious(joins??[],old,'连接');
      return remaining.length?{...catalog,joins:remaining}:catalog;
    });
  }

  async merge(entries:HydrangeaUnit[]){
    return (await this.mergeChecked(withUsedCategories(checked(entries,this.kind)))).entries;
  }

  async mergeCatalog(catalog:HydrangeaCatalog){return this.mergeChecked(checkedCatalog(catalog,this.kind));}

  private mergeChecked(incoming:HydrangeaCatalog){
    return this.change(catalog=>{
      const entries=additions(incoming.entries,catalog.entries,this.label);
      const joins=additions(incoming.joins??[],catalog.joins??[],'连接');
      let merged=appendPaths(catalog,categoryPaths(incoming));
      if(joins.length) merged={...merged,joins:[...joins,...(catalog.joins??[])]};
      if(incoming.referenceSlots){
        const slots=new Map(merged.referenceSlots?.map(slot=>[slot.referenceId,slot]));
        for(const slot of incoming.referenceSlots){
          const local=slots.get(slot.referenceId);
          if(local&&local.category!==slot.category) throw Error('同一图录单元的分类与本地不同，已取消导入。');
          slots.set(slot.referenceId,slot);
        }
        if(slots.size!==(merged.referenceSlots?.length??0)) merged={...merged,referenceSlots:[...slots.values()]};
      }
      if(!entries.length) return merged;
      return {...merged,entries:[...entries,...catalog.entries]};
    });
  }
}
