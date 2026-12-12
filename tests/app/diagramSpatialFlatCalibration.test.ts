import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {buildDiagramFold} from '../../src/core/geometry';
import {applyRigidFoldTransform,solveRigidFoldGeometry} from '../../src/core/rigidFoldGeometry';
import {calibrateSpatialFlatHinges} from '../../src/app/diagramSpatialFlatCalibration';
import {flatHingeGroups} from '../../src/app/diagramSpatialLayerSolver';
import type {DiagramSpatialPose} from '../../src/app/diagramSpatialPose';

function strip(angles:number[]){
  const doc=blankDoc('校验平铰链',10*(angles.length+1),10);
  angles.forEach((angle,i)=>doc.segments.push({id:'hinge-'+i,a:[10*(i+1),0],b:[10*(i+1),10],assignment:angle<0?'M':'V',angle}));
  const source=buildDiagramFold(doc).graph;
  const solved=solveRigidFoldGeometry(source);
  if(solved.status!=='ready')throw Error(solved.message);
  const spatial:DiagramSpatialPose={version:1,camera:{yaw:0,elevation:0},vertices:solved.vertices,faceTransforms:solved.faceTransforms,measuredAngles:solved.measuredAngles};
  return {source,spatial};
}

test('calibration restores a fixed face and shared nonflat hinge, without changing its CP or dihedral',()=>{
  const {source,spatial}=strip([180,90,0]);
  assert.equal(calibrateSpatialFlatHinges(source,spatial,0),undefined);
  const edge=source.edges_foldAngle.findIndex(a=>a===90);
  const hinge=source.edges_vertices[edge];
  const fixed=source.faces_vertices![0],v=hinge.find(v=>!fixed.includes(v))!;
  spatial.vertices[v]=[...spatial.vertices[v]];spatial.vertices[v][2]+=3e-11;
  const before=structuredClone({source,spatial});
  const result=calibrateSpatialFlatHinges(source,spatial,0);
  assert.ok(result&&result.correctedVertices>0&&result.maximumCorrectionMm<=1e-10);
  assert.equal(result.faceTransforms[0],spatial.faceTransforms[0]);
  for(const corner of fixed)assert.deepEqual(result.vertices[corner],applyRigidFoldTransform(spatial.faceTransforms[0],source.vertices_coords[corner]));
  for(const f of source.edges_faces![edge])for(const corner of hinge){
    const ideal=applyRigidFoldTransform(result.faceTransforms[f],source.vertices_coords[corner]);
    assert.ok(Math.hypot(...ideal.map((n,k)=>n-result.vertices[corner][k]))<1e-10);
  }
  assert.deepEqual({source,spatial},before);
  spatial.vertices[v][2]+=1e-7;
  assert.equal(calibrateSpatialFlatHinges(source,spatial,0),undefined);
});

test('each disconnected plane retains its independent height through calibration',()=>{
  const {source,spatial}=strip([180]),square=source.faces_vertices![0],gap=8e-11;
  const indexes=square.map((v,i)=>source.vertices_coords.length+i),separate=square.map(v=>source.vertices_coords[v]);
  source.faces_vertices!.push(indexes);source.vertices_coords.push(...separate);
  const t={...spatial.faceTransforms[0],translation:[0,0,gap] as [number,number,number]};
  const world=separate.map(p=>applyRigidFoldTransform(t,p));
  spatial.faceTransforms.push(t);spatial.vertices.push(...world);
  const noisy=source.faces_vertices![1].find(v=>!square.includes(v))!;
  spatial.vertices[noisy][2]+=3e-11;
  const result=calibrateSpatialFlatHinges(source,spatial,0);
  assert.ok(result);
  assert.deepEqual(indexes.map(v=>result.vertices[v]),world);
  assert.equal(result.faceTransforms[2],t);
});

test('calibration rejects an intentional nearly flat crease whose sign disagrees with the material',()=>{
  const {source,spatial}=strip([180,0.01]);
  const edge=source.edges_foldAngle.findIndex(a=>a===0.01);
  const v=source.faces_vertices![0][0];
  spatial.vertices[v][2]+=2e-11;
  assert.ok(calibrateSpatialFlatHinges(source,spatial,0));
  source.edges_foldAngle[edge]=-0.01;source.edges_assignment[edge]='M';
  assert.equal(calibrateSpatialFlatHinges(source,spatial,0),undefined);
});

test('only an explicitly requested and achieved quarter turn fixes the calibrated normal',()=>{
  const {source,spatial}=strip([180,90,0]);
  const edge=source.edges_foldAngle.findIndex(angle=>angle===90),[a,b]=source.edges_faces![edge];
  const owners=flatHingeGroups(source,spatial);
  const fixed=a,other=b;
  const hinge=source.edges_vertices[edge],origin=spatial.vertices[hinge[0]];
  const outer=new Set(source.faces_vertices!.flatMap((ring,f)=>owners[f]===owners[other]?ring:[]));
  const normal=(r:number[])=>[r[2],r[5],r[8]];
  const n=normal(spatial.faceTransforms[other].rotation);
  const fixedNormal=normal(spatial.faceTransforms[fixed].rotation);
  // Tiny closure drift grows with distance from the material hinge.
  for(const v of outer){
    const p=spatial.vertices[v],depth=p.reduce((sum,k,i)=>sum+(k-origin[i])*fixedNormal[i],0);
    for(let i=0;i<3;i++)p[i]+=2e-12*depth*n[i];
  }
  const pin=source.faces_vertices![fixed].find(v=>!outer.has(v))!;
  for(let i=0;i<3;i++)spatial.vertices[pin][i]+=2e-11*fixedNormal[i];
  const old=calibrateSpatialFlatHinges(source,spatial,fixed,1);
  const fresh=calibrateSpatialFlatHinges(source,spatial,fixed,2);
  assert.ok(old&&fresh);
  const alignment=(r:number[])=>Math.abs(normal(r).reduce((sum,n,i)=>sum+n*fixedNormal[i],0));
  assert.ok(alignment(old.faceTransforms[other].rotation)>1e-13);
  assert.ok(alignment(fresh.faceTransforms[other].rotation)<1e-15);
  source.edges_foldAngle[edge]=null;
  assert.deepEqual(calibrateSpatialFlatHinges(source,spatial,fixed),old);
  source.edges_foldAngle[edge]=90-1e-8;
  assert.deepEqual(calibrateSpatialFlatHinges(source,spatial,fixed),old);
});

