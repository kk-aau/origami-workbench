import assert from 'node:assert/strict';
import test from 'node:test';
import {exportDocument,importFold} from '../../src/core/formats';
import {validateDoc} from '../../src/core/types';
import {meshCPFold, meshDoc, meshFold, meshLines, meshQuality, readMesh, validateMesh} from '../../src/app/corigami/mesh';

// Two triangles sharing a diagonal. The three collinear bottom points must survive export.
function fixture() {
  return {
    file_spec:1.1, file_classes:['singleModel'], frame_classes:['foldedForm'], frame_attributes:['3D'],
    vertices_coords:[[0,0,0],[0.25,0,0],[1,0,0],[1,1,0],[0,1,0]],
    edges_vertices:[[0,1],[1,2],[2,3],[3,4],[4,0],[0,3]],
    edges_assignment:['B','B','B','B','B','M'], edges_foldAngle:[0,0,0,0,0,-42],
    'edges_bp:baseFoldAngle':[0,0,0,0,0,180], 'edges_bp:shaping':[false,false,false,false,false,false],
    faces_vertices:[[0,1,2,3],[0,3,4]], 'faces_bp:region':[0,1], 'file_bp:gridSize':4,
    'file_bp:regions':[
      {kind:'flap',sticks:['s1_4','s4_5'],rects:[[0,0,4,2]]},
      {kind:'reserved',sticks:[],rects:[[0,2,4,2]]},
    ],
    file_frames:[{frame_classes:['creasePattern'],frame_attributes:['2D'],frame_parent:0,frame_inherit:true,
      vertices_coords:[[0,0],[0.25,0],[1,0],[1,1],[0,1]]}],
  };
}

test('COrigami 的两帧共用顶点编号，翻转二维坐标和格区，三维不翻转',()=>{
  const input=fixture(), mesh=readMesh(input);
  assert.deepEqual(mesh.xy,[[0,1],[0.25,1],[1,1],[1,0],[0,0]]);
  assert.deepEqual(mesh.regions[0].rects,[[0,2,4,2]]);
  assert.deepEqual(mesh.faceRegions,[0,1]);
  assert.deepEqual(mesh.xyz,input.vertices_coords);
  assert.equal(mesh.baseAngles?.[5],180);
  assert.equal(mesh.angles[5],-42);
  const out=meshFold(mesh,'姿态');
  assert.equal(out.file_title,'姿态');
  assert.deepEqual(out.file_frames,input.file_frames);
  assert.deepEqual(out['file_bp:regions'],input['file_bp:regions']);
  assert.deepEqual(readMesh(JSON.parse(JSON.stringify(out))),mesh);
  assert.throws(()=>importFold(out),/多个 FOLD 帧/);
  input.edges_vertices[0][0]=3;
  input['file_bp:regions'][0].sticks.length=0;
  (out.faces_vertices as number[][])[0].pop();
  assert.deepEqual(mesh.edges[0],[0,1]);
  assert.deepEqual(mesh.regions[0].sticks,['s1_4','s4_5']);
  assert.deepEqual(mesh.faces[0],[0,1,2,3]);
});

test('CP 只换算一次毫米，保留 F、分段和原始精度，长度误差按每条材料边统计',()=>{
  const input=fixture();
  input.edges_assignment[5]='F';
  input.edges_foldAngle[5]=0;
  input.file_frames[0].vertices_coords[1][0]=0.250000000000001;
  input.vertices_coords[1][0]=0.5;
  const mesh=readMesh(input), doc=meshDoc(mesh,200,'试纸'), lines=meshLines(mesh);
  validateDoc(doc);
  assert.deepEqual(doc.paper,{width:200,height:200});
  assert.equal(doc.segments.length,6);
  assert.deepEqual(doc.segments[0].b,[0.250000000000001*200,200]);
  assert.deepEqual(doc.segments[5],{id:'co-5',a:[0,200],b:[200,0],angle:0,assignment:'F'});
  const frame=JSON.parse(exportDocument(doc,'fold').text);
  assert.equal(frame.file_frames,undefined);
  const reopened=importFold(frame).doc;
  assert.deepEqual(reopened.paper,doc.paper);
  assert.deepEqual(reopened.segments.map(s=>s.assignment),['B','B','B','B','B','F']);
  assert.deepEqual(reopened.segments.map(s=>s.angle),[0,0,0,0,0,0]);
  assert.deepEqual(lines[5],{a:[0,1],b:[1,0],angle:0,border:false});
  lines[5].a[1]=0;
  assert.equal(mesh.xy[0][1],1);
  const q=meshQuality(mesh,200);
  assert.ok(Math.abs(q.maxError-50)<1e-10);
  assert.ok(Math.abs(q.meanError-100/6)<1e-10);
  assert.throws(()=>meshDoc(mesh,0,'无效'));
  assert.throws(()=>meshQuality(mesh,NaN));
});

test('上游弯折纸边轻微内偏保留实值，越界、超出浮点舍入或缺失面边则拒绝',()=>{
  const input=fixture(), p=input.file_frames[0].vertices_coords[1];
  p[1]=Number.EPSILON;
  const m=readMesh(input);
  assert.equal(m.xy[1][1],1-Number.EPSILON);
  assert.equal(m.assignments[0],'B');
  p[1]=-Number.EPSILON;
  assert.throws(()=>readMesh(input));
  p[1]=1e-11;
  assert.throws(()=>readMesh(input));
  p[1]=0;
  input.faces_vertices[0]=[0,2,3];
  assert.throws(()=>readMesh(input),/缺少边/);
});

test('单帧 FOLD 复用真实拓扑，毫米端点无二次求交，折角保留原值',()=>{
  const input=fixture();
  input.file_frames[0].vertices_coords[1][0]=0.234567890123456;
  const m=readMesh(input), doc=meshDoc(m,300,'二维折痕');
  const out=JSON.parse(JSON.stringify(meshCPFold(m,300,'二维折痕')));
  assert.equal(out.file_frames,undefined);
  assert.equal(out.frame_unit,'mm');
  assert.deepEqual(out.vertices_coords,m.xy.map(([x,y])=>[x*300,y*300]));
  assert.deepEqual(out.edges_vertices,m.edges);
  assert.deepEqual(out.faces_vertices,m.faces.map(f=>[...f].reverse()));
  const reloaded=importFold(out).doc;
  assert.equal(reloaded.name,doc.name);
  assert.deepEqual(reloaded.paper,doc.paper);
  assert.deepEqual(reloaded.segments.map(({id,...s})=>s),doc.segments.map(({id,...s})=>s));
  assert.throws(()=>meshCPFold(m,-5,'纸宽无效'));
});

test('区域允许缺省矩形和无关联面，拒绝错误关联，不凭轮廓重建骨架',()=>{
  const input=fixture();
  Reflect.deleteProperty(input['file_bp:regions'][0],'rects');
  Reflect.deleteProperty(input,'edges_bp:shaping');
  Reflect.deleteProperty(input,'edges_bp:baseFoldAngle');
  Object.assign(input,{'faces_bp:region':[null,1]});
  const m=readMesh(input);
  assert.deepEqual(m.regions[0].rects,[]);
  assert.deepEqual(m.faceRegions,[null,1]);
  assert.equal(m.shaping,undefined);
  assert.equal(m.baseAngles,undefined);
  assert.deepEqual(readMesh(meshFold(m,'样本')),m);
  Object.assign(input,{'faces_bp:region':[null,2]});
  assert.throws(()=>readMesh(input));
});

test('专用适配器拒绝未识别帧、继承覆盖、伪造标记和无效坐标',()=>{
  const cases:((f:ReturnType<typeof fixture>)=>void)[]=[
    f=>{f.file_spec=1}, f=>{f.file_frames.push(f.file_frames[0])},
    f=>{f.file_frames[0].frame_parent=1}, f=>{f.file_frames[0].frame_inherit=false},
    f=>{f.file_frames[0].frame_classes=['foldedForm']}, f=>{f.frame_attributes=['2D']},
    f=>{Object.assign(f.file_frames[0],{edges_assignment:[]})},
    f=>{f.file_frames[0].vertices_coords[0].push(0)}, f=>{f.vertices_coords.pop()},
    f=>{f.file_frames[0].vertices_coords[1][1]=NaN}, f=>{f.vertices_coords[0][2]=Infinity},
    f=>{f['file_bp:regions'][0].rects[0][1]=-1}, f=>{f['edges_bp:shaping'].pop()},
    f=>{Reflect.deleteProperty(f,'faces_bp:region')},
  ];
  for(const change of cases){ const input=fixture(); change(input); assert.throws(()=>readMesh(input)); }
});

test('保存网格检查折角方向、区域索引、面闭环、纸边和重复边',()=>{
  const cases:((m:ReturnType<typeof readMesh>)=>void)[]=[
    m=>{m.faceRegions[0]=2}, m=>{m.faces[0]=[0,1,2,4]}, m=>{m.faces[0].reverse()},
    m=>{m.faces[0][0]=1}, m=>{m.edges[2]=[1,0]}, m=>{m.edges[0][1]=1.2},
    m=>{m.edges[5]=[0,0]}, m=>{m.assignments[5]='B';m.angles[5]=0},
    m=>{m.assignments[0]='F'}, m=>{m.angles[5]=1}, m=>{m.angles[5]=-181},
    m=>{m.xy[1][0]=1}, m=>{m.xy[1][1]=0.7}, m=>{m.grid=0},
    m=>{m.baseAngles![5]=NaN}, m=>{m.regions[0].rects[0][3]=3},
  ];
  for(const change of cases){ const m=readMesh(fixture()); change(m); assert.throws(()=>validateMesh(m)); }
});
