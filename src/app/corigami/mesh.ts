import {exportFoldInterchange} from '../../core/foldInterchange';
import {polygonArea} from '../../core/polygonArea';
import {validateDoc, type Doc, type Point} from '../../core/types';
import {check,validateMesh} from './meshValidation';
import type {CoLine, CoMesh, CoRegion} from './protocol';

export {validateMesh};

const schema='https://github.com/google-deepmind/origami-design/blob/6d59e2a1bed6c292202bfd3e5a32b404f6d77d9d/src/bp_pipeline/render_3d.py';
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const tag=(v:unknown,s:string)=>Array.isArray(v)&&v.length===1&&v[0]===s;
const flipY=([x,y]:Point):Point=>[x,1-y];
function flipRegions(regions:CoRegion[],grid:number):CoRegion[] {
  return regions.map(({kind,sticks,rects})=>({
    kind,sticks:[...sticks],rects:rects.map(([x,y,w,h])=>[x,grid-y-h,w,h]),
  }));
}

/** Read just the bp_pipeline two-frame schema. The inherited frame changes
 * coordinates, never vertex identity, topology, assignments or fold angles. */
export function readMesh(raw:unknown):CoMesh {
  check(record(raw)&&raw.file_spec===1.1&&tag(raw.file_classes,'singleModel')&&
    tag(raw.frame_classes,'foldedForm')&&tag(raw.frame_attributes,'3D')&&
    raw.frame_parent===undefined&&raw.frame_inherit===undefined&&
    (raw.frame_unit===undefined||raw.frame_unit==='unitless')&&
    Array.isArray(raw.file_frames)&&raw.file_frames.length===1,'需要 COrigami 双帧 FOLD 1.1 的三维主帧');
  const cp:unknown=raw.file_frames[0];
  check(record(cp)&&tag(cp.frame_classes,'creasePattern')&&tag(cp.frame_attributes,'2D')&&
    cp.frame_inherit===true&&cp.frame_parent===0,'需要继承主帧的二维折痕图');
  const allowed=['frame_classes','frame_attributes','frame_inherit','frame_parent','vertices_coords','frame_title','frame_description'];
  check(Object.keys(cp).every(k=>allowed.includes(k)),'二维子帧包含额外字段或覆盖了主帧拓扑');
  const fields=['vertices_coords','edges_vertices','edges_assignment','edges_foldAngle','edges_bp:baseFoldAngle',
    'edges_bp:shaping','faces_vertices','faces_bp:region'];
  check(Object.keys(raw).every(k=>!/^(vertices_|edges_|faces_|faceOrders$|edgeOrders$)/.test(k)||fields.includes(k)),
    '主帧包含不支持的拓扑、层序或折角字段');
  check(Array.isArray(cp.vertices_coords),'缺少二维原纸顶点');
  // Validate again in the target coordinate system via validateMesh below.
  // Subtracting a very small Y from 1 may collapse two distinct vertices.
  const xy=cp.vertices_coords.map((p:unknown,i):Point=>{
    check(Array.isArray(p)&&p.length===2&&Number.isFinite(p[1])&&p[1]>=0&&p[1]<=1,'二维顶点 '+i+' 无效');
    return [p[0],1-p[1]];
  });
  const regions=raw['file_bp:regions'];
  check(Array.isArray(regions),'缺少 COrigami 纸瓣、河道区域数组');
  const source={
    xy,xyz:raw.vertices_coords,edges:raw.edges_vertices,
    assignments:raw.edges_assignment,angles:raw.edges_foldAngle,faces:raw.faces_vertices,
    faceRegions:raw['faces_bp:region'],grid:raw['file_bp:gridSize'],
    regions:regions.map((entry:unknown)=>{
      check(record(entry),'区域格式无效');
      return {kind:entry.kind,sticks:entry.sticks,rects:entry.rects===undefined?[]:entry.rects};
    }),
    baseAngles:raw['edges_bp:baseFoldAngle'],shaping:raw['edges_bp:shaping'],
  };
  validateMesh(source);
  return {
    xy,xyz:source.xyz.map(p=>[...p]),
    edges:source.edges.map(e=>[...e]),angles:[...source.angles],assignments:[...source.assignments],
    faces:source.faces.map(f=>[...f]),faceRegions:[...source.faceRegions],
    grid:source.grid,regions:flipRegions(source.regions,source.grid),
    ...(source.baseAngles?{baseAngles:[...source.baseAngles]}:{}),
    ...(source.shaping?{shaping:[...source.shaping]}:{}),
  };
}

function foldTopology(mesh:CoMesh,flip:boolean) {
  const ccw=polygonArea(mesh.faces[0].map(v=>mesh.xy[v]))*(flip?-1:1)>0;
  return {
    edges_vertices:mesh.edges.map(e=>[...e]),edges_assignment:[...mesh.assignments],edges_foldAngle:[...mesh.angles],
    faces_vertices:mesh.faces.map(f=>ccw?[...f]:[...f].reverse()),
  };
}

export function meshFold(mesh:CoMesh,title:string):Record<string,unknown> {
  validateMesh(mesh);
  return {
    file_spec:1.1,file_creator:'折纸工坊 · COrigami',file_title:title,file_classes:['singleModel'],
    file_description:'COrigami 双帧网格，三维姿态不代表已验证层序或连续折叠。格式来源 '+schema,
    frame_classes:['foldedForm'],frame_attributes:['3D'],vertices_coords:mesh.xyz.map(p=>[...p]),
    ...foldTopology(mesh,true),
    'file_bp:gridSize':mesh.grid,'file_bp:regions':flipRegions(mesh.regions,mesh.grid),
    'faces_bp:region':[...mesh.faceRegions],
    ...(mesh.baseAngles?{'edges_bp:baseFoldAngle':[...mesh.baseAngles]}:{}),
    ...(mesh.shaping?{'edges_bp:shaping':[...mesh.shaping]}:{}),
    file_frames:[{
      frame_classes:['creasePattern'],frame_attributes:['2D'],frame_parent:0,frame_inherit:true,
      vertices_coords:mesh.xy.map(flipY),
    }],
  };
}

/** A validated mesh already has all intersections. Re-splitting this CP would
 * re-interpolate endpoints and can even lose small incident edges. */
export function meshCPFold(mesh:CoMesh,paperWidth:number,title:string):Record<string,unknown> {
  validateMesh(mesh);
  const doc=meshDoc(mesh,paperWidth,title);
  return exportFoldInterchange({
    file_spec:1.2,file_creator:'折纸工坊 · COrigami',file_title:title,
    frame_classes:['creasePattern'],frame_attributes:['2D'],frame_unit:'mm',
    vertices_coords:mesh.xy.map(([x,y])=>[x*paperWidth,y*paperWidth]),
    ...foldTopology(mesh,false),zhezhi_paper:doc.paper,zhezhi_metadata:doc.metadata,
  });
}

export function meshLines(mesh:CoMesh):CoLine[] {
  return mesh.edges.map(([a,b],i)=>({
    a:[...mesh.xy[a]],b:[...mesh.xy[b]],angle:mesh.angles[i],border:mesh.assignments[i]==='B',
  }));
}

/** Workbench Doc uses the same top-left origin as CoMesh. Preserve every
 * original segment, including subdivided boundaries and unfolded F creases. */
export function meshDoc(mesh:CoMesh,paperWidth:number,name:string):Doc {
  const mm=([x,y]:Point):Point=>[x*paperWidth,y*paperWidth];
  const doc:Doc={
    schemaVersion:2,name,paper:{width:paperWidth,height:paperWidth},
    segments:mesh.edges.map(([a,b],i)=>({
      id:'co-'+i,a:mm(mesh.xy[a]),b:mm(mesh.xy[b]),angle:mesh.angles[i],assignment:mesh.assignments[i],
    })),
    metadata:{sourceFormat:'corigami',corigami:{grid:mesh.grid,schema}},
  };
  validateDoc(doc);
  return doc;
}

/** Absolute length residuals in mm, including the paper boundary. */
export function meshQuality(mesh:CoMesh,paperWidth:number) {
  check(Number.isFinite(paperWidth)&&paperWidth>0,'纸宽应为正数');
  let maxError=0, total=0, worstEdge=0;
  for (const [i,[a,b]] of mesh.edges.entries()) {
    const p=mesh.xy[a], q=mesh.xy[b], u=mesh.xyz[a], v=mesh.xyz[b];
    const flat=Math.hypot(p[0]-q[0],p[1]-q[1]);
    const folded=Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2]);
    const error=Math.abs(flat-folded)*paperWidth;
    total+=error;
    if (error>maxError) {maxError=error;worstEdge=i;}
  }
  check(mesh.edges.length>0&&Number.isFinite(total),'无法计算边长误差');
  return {maxError,meanError:total/mesh.edges.length,worstEdge,edgeCount:mesh.edges.length};
}
