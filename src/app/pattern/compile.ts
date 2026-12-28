import {tessGeometryError} from '../tessellationGeometry';
import {defaultTileTwists,readTessPaper,readTessParams,tessPreset,type TessParams,type TileTwist} from '../tessellationParameters';
import {validateMesh} from './array';
import {compileDesign} from './fieldCommands';
import {seamOrder} from './seams';
import {spiralSource,detachedSource} from './spiral';
import type {Mesh,PatternDocument,Resolve,XY} from './model';

type Custom=Extract<TessParams,{family:'custom'}>;

function bounded(value:number,label:string,lo:number,hi:number,integer=false){
  if(!Number.isFinite(value)||value<lo||value>hi||integer&&!Number.isInteger(value))
    throw Error(`${label}须在 ${lo} 至 ${hi} 之间${integer?'且为整数':''}。`);
  return value;
}

// These two constructions generate their own topology. Do not turn a saved
// sketch into their boundary or silently remove an incompatible paper choice.
function independent(doc:PatternDocument,resolve:Resolve):TessParams{
  const {array,fold}=doc,box=fold.method==='woven';
  const rows=bounded(resolve(array.rows),'行数',2,box?6:13,true);
  const columns=bounded(resolve(array.columns),'列数',2,box?6:13,true);
  if(box)return {family:'woven',rows,columns,width:bounded(resolve(fold.width),'编织带宽',.1,.45),weave:'plain',phase:0};
  const angle=resolve(fold.angle);
  if(!Number.isFinite(angle))throw Error('左边界方向角须为有限度数。');
  const {bottomFoldAnglesDeg,leftFoldAnglesDeg}=tessPreset('rigid-quad');
  // One boundary ray per interior column/row. Alternate both signed fold
  // sequences from the existing rigid-quad construction.
  return {
    family:'rigid-quad',minimumEdgeLength:bounded(resolve(fold.width),'最短边长',1e-5,1000),
    bottomDirectionsDeg:Array(columns-1).fill(90),leftDirectionsDeg:Array(rows-1).fill(angle),
    bottomFoldAnglesDeg:Array.from({length:columns-1},(_,i)=>bottomFoldAnglesDeg[i%2]),
    leftFoldAnglesDeg:Array.from({length:rows-1},(_,i)=>leftFoldAnglesDeg[i%2])
  };
}

function twists(doc:PatternDocument,mesh:Mesh,resolve:Resolve):TileTwist[]{
  const {overrides}=doc.fold;
  const width=bounded(resolve(doc.fold.width),'全局褶宽比',.05,.8);
  return defaultTileTwists(mesh.faces).map((fallback,i)=>{
    const id=mesh.faceIds[i],source=mesh.sourceIds[i];
    const key=Object.hasOwn(overrides,id)?id:source;
    if(!Object.hasOwn(overrides,key))return {...fallback,width};
    const entry=overrides[key];
    const local=bounded(resolve(entry.width),`${id} 的褶宽比`,.05,.8);
    const tilt=bounded(resolve(entry.tilt),`${id} 的倾角`,1,179);
    const offset=bounded(resolve(entry.offset),`${id} 的偏置`,-.4,.4);
    if(Math.abs(offset)+local/2>=.5-1e-8)throw Error(`${id} 的褶带越过边界，请减小褶宽或偏置。`);
    const sign=entry.assignment;
    if(sign!=='M'&&sign!=='V'&&sign!=='auto')throw Error(`${id} 的山谷指定无效。`);
    return {width:local,tilt,offset,centralTypes:sign==='auto'?fallback.centralTypes:fallback.centralTypes.map(()=>sign)};
  });
}

function rotation(doc:PatternDocument,resolve:Resolve){
  const angle=bounded(resolve(doc.fold.angle),'扭转角（度）',-80,80);
  if(Math.abs(angle)<.1)throw Error('扭转角绝对值须至少为 0.1°。');
  const scale=bounded(resolve(doc.fold.scale),'扭转缩放',doc.fold.method==='dual'?.2:.1,.85);
  return {angle,scale};
}

// For a large grid only the repeated source cell must fit the 96-point
// envelope. Verify every instance before replacing it with lattice indices.
function compactGrid(doc:PatternDocument,mesh:Mesh,resolve:Resolve,custom:Custom,factor:number){
  const a=doc.array;
  if(doc.source!=='sketch'||a.kind!=='grid'||a.mirror||doc.fold.method==='tile'||custom.lattice)
    throw Error('自定义母网最多 96 个顶点、96 个面，请减少拼块或使用普通平移格阵。');
  const cols=bounded(resolve(a.columns),'列数',1,129,true),rows=bounded(resolve(a.rows),'行数',1,129,true);
  const count=mesh.faces.length/(cols*rows);
  if(!Number.isInteger(count)||count>96)throw Error('格阵来源与重复数不符，或单元超过 96 个面。');
  const u:XY=[factor*resolve(a.ux),factor*resolve(a.uy)],v:XY=[factor*resolve(a.vx),factor*resolve(a.vy)];
  const originX=Math.floor(cols/2),originY=Math.floor(rows/2);
  const start=(originY*cols+originX)*count;
  const cell=custom.faces.slice(start,start+count);
  const ids=[...new Set(cell.flat())];
  if(ids.length>96)throw Error('格阵的源单元超过 96 个顶点，请减少单元顶点。');
  for(const [i,face] of custom.faces.entries()){
    const dx=Math.floor(i/count)%cols-originX,dy=Math.floor(i/count/cols)-originY;
    const source=cell[i%count];
    if(source.length!==face.length||mesh.sourceIds[i]!==mesh.sourceIds[start+i%count]||face.some((id,k)=>{
      const [x,y]=custom.vertices[id],[x0,y0]=custom.vertices[source[k]];
      return Math.hypot(x-x0-dx*u[0]-dy*v[0],y-y0-dx*u[1]-dy*v[1])>1e-8;
    }))throw Error(`实例 ${mesh.faceIds[i]} 无法按格矢无损重复，请减少阵列。`);
  }
  custom.vertices=ids.map(id=>custom.vertices[id]);
  custom.faces=cell.map(face=>face.map(id=>ids.indexOf(id)));
  custom.lattice=[u,v];
  custom.range1=[0-originX,cols-originX-1];
  custom.range2=[0-originY,rows-originY-1];
}

function customSource(doc:PatternDocument,mesh:Mesh,resolve:Resolve,extend:boolean):Custom{
  const method=doc.fold.method;
  const field=method==='local'||method==='weave';
  const spiral=method==='tile'?undefined:doc.source==='spiral'?spiralSource(doc.spiral,resolve):
    doc.detachedSpiral&&doc.array.kind==='single'?detachedSource(doc.detachedSpiral,mesh):undefined;
  if(method==='tile'&&mesh.faces.length>36)throw Error('逐块扭转最终最多 36 个面，请减少拼块或改用统一扭转。');
  if(!spiral&&mesh.faces.length>192)throw Error('重复展开后最多 192 个面，请减少重复次数。');
  if(mesh.faces.some(face=>face.length>24))throw Error('每个母面最多 24 个顶点，请先分割面。');
  if(mesh.faceIds.length!==mesh.faces.length||mesh.sourceIds.length!==mesh.faces.length||
    new Set(mesh.faceIds).size!==mesh.faces.length)throw Error('面实例与来源标识不匹配，请重新生成母网。');
  validateMesh(mesh,spiral);
  const xs=mesh.vertices.map(p=>p[0]),ys=mesh.vertices.map(p=>p[1]);
  const x0=Math.min(...xs),y0=Math.min(...ys),x1=Math.max(...xs),y1=Math.max(...ys);
  const span=Math.max(x1-x0,y1-y0);
  if(!(span>0&&Number.isFinite(span)))throw Error('母网坐标范围退化或超限。');
  // Preserve the original coordinates when already in the API's useful
  // range. Otherwise apply one similarity, including to any lattice vectors.
  const mapUnits=span<1||Math.max(x1,y1,-x0,-y0)>10;
  const factor=mapUnits?8/span:1;
  const vertices:XY[]=mapUnits?mesh.vertices.map(([x,y])=>[(x-x0)*factor,(y-y0)*factor]):mesh.vertices;
  const error=tessGeometryError(vertices,-10,10,method==='tiling'||field?[]:mesh.faces);
  if(error)throw Error(error+(method==='tiling'?'':'凹面可改用母网排布。'));

  // The legacy custom envelope requires angle and scale even in outline and
  // per-tile modes. Only uniform twist uses these values on the mother itself.
  const custom:Custom={family:'custom',vertices,faces:mesh.faces,repeatX:1,repeatY:1,
    angle:36,scale:.3,customOutput:'tiling'};
  const {array}=doc;
  if(extend){
    if(array.mirror&&resolve(array.columns)%2!==0)throw Error('镜像格阵外延需要偶数列，请调整列数或使用原边界。');
    const limit=method==='tile'?36:192;
    if(mesh.faces.length*9>limit)throw Error(`外延至少需要 3×3 份阵列，超过 ${limit} 面，请减少阵列或选择内切。`);
    const u=resolve(array.columns)*factor,v=resolve(array.rows)*factor;
    custom.lattice=[[u*resolve(array.ux),u*resolve(array.uy)],[v*resolve(array.vx),v*resolve(array.vy)]];
  }
  if(spiral)custom.spiralSource=mapUnits&&doc.detachedSpiral?detachedSource(doc.detachedSpiral,custom):spiral;
  else if(vertices.length>96||mesh.faces.length>96){
    if(field)throw Error('局部折法需要完整母网，普通草图展开后最多 96 点、96 面，请减少重复次数。');
    compactGrid(doc,mesh,resolve,custom,factor);
  }
  return custom;
}

function compileMesh(doc:PatternDocument,mesh:Mesh,resolve:Resolve,extend:boolean):TessParams{
  const motherParams=customSource(doc,mesh,resolve,extend);
  switch(doc.fold.method){
    case 'local':case 'weave':{
      const compiled=compileDesign(doc,mesh,resolve);
      if(compiled.design.kind==='radial'&&(!motherParams.spiralSource||motherParams.spiralSource.editedVertices))
        throw Error('螺旋母网已脱离规则风筝结构，请恢复原有面环与顶点或改用局部扭转。');
      return {...motherParams,customOutput:'field',...compiled};
    }
    case 'tiling':return motherParams;
    case 'uniform':return {...motherParams,customOutput:'twist',...rotation(doc,resolve)};
    case 'tile':{
      const local=twists(doc,mesh,resolve),order=seamOrder(mesh,doc.fold.seamOrder);
      return {...motherParams,customOutput:'tile-twists',faces:order.map(i=>motherParams.faces[i]),tileTwists:order.map(i=>local[i])};
    }
    // The existing nested-source API still requires placeholder grid fields.
    // The backend reads the actual faces exclusively from motherParams.
    case 'dual':return {family:'primal-dual',tiling:'square',rings:1,motherParams,...rotation(doc,resolve)};
    case 'flagstone':return {family:'flagstone',tiling:'square',rows:3,columns:3,aspect:1,
      junctionAssignment:'original',motherParams,width:bounded(resolve(doc.fold.width),'铺石褶宽',.1,.45)};
    default:throw Error('不支持的折法。');
  }
}

/** Compile a solved snapshot without mutating it or applying inactive settings. */
export function compilePattern(doc:PatternDocument,mesh:Mesh,resolve:Resolve):TessParams{
  const {method,paper}=doc.fold;
  if(paper!==undefined&&!readTessPaper(paper))throw Error('纸形或边距不合法，请检查纸张设置。');
  if(paper&&method==='pleat')throw Error('刚性折面阵列只支持原边界，请先恢复原边界。');
  if(paper&&(method==='local'||method==='weave'))throw Error('局部扭转和母网编织只支持原边界，请先恢复原边界。');
  const extend=!!paper&&paper.fit!=='inscribed';
  if(extend&&(doc.source!=='sketch'||doc.array.kind!=='grid'||!['uniform','tile','tiling'].includes(method)))
    throw Error('外延只适用于周期格阵的统一扭转、逐块扭转或母网排布，请选择原边界或内切。');
  const params=method==='woven'||method==='pleat'?independent(doc,resolve):compileMesh(doc,mesh,resolve,extend);
  const checked=readTessParams(paper?{...params,paper}:params);
  if(!checked)throw Error('生成参数不符合镶嵌接口，请检查格矢、纸张和折法参数。');
  return checked;
}
