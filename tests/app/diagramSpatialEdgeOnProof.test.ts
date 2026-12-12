import assert from 'node:assert/strict';
import test from 'node:test';
import type {FoldGraph,Point} from '../../src/core/types';
import type {RigidFoldTransform3D} from '../../src/core/rigidFoldGeometry';
import {projectCertifiedEdgeOnGroups} from '../../src/app/diagramSpatialEdgeOnProof';
import {projectDiagramSpatialPoint,type DiagramSpatialPose} from '../../src/app/diagramSpatialPose';

function foldedStrip(){
  const graph:FoldGraph={vertices_coords:[[0,0],[2,0],[2,2],[0,2],[2,3],[0,3],[2,4],[0,4]],
    edges_vertices:[[2,3],[4,5]],edges_faces:[[0,1],[1,2]],edges_assignment:['V','F'],edges_foldAngle:[90,0],
    faces_vertices:[[0,1,2,3],[3,2,4,5],[5,4,6,7]]};
  const fixed:RigidFoldTransform3D={rotation:[1,0,0,0,1,0,0,0,1],translation:[0,0,0]};
  const erect:RigidFoldTransform3D={rotation:[1,0,0,0,0,-1,0,1,0],translation:[0,2,-2]};
  const spatial:DiagramSpatialPose={version:1,camera:{yaw:0,elevation:0},faceTransforms:[fixed,erect,erect],measuredAngles:[90,0],
    vertices:[[0,0,0],[2,0,0],[2,2,0],[0,2,0],[2,2+4e-11,1],[0,2-3e-11,1],[2,2-2e-11,2],[0,2+1e-11,2]]};
  return {graph,spatial};
}
function screen(spatial:DiagramSpatialPose):Point[]{
  return spatial.vertices.map(v=>{const [x,y]=projectDiagramSpatialPoint(v,spatial.camera);return [x,y];});
}

test('an exactly right-angled bank and its flat continuation project to one line within hinge closure',()=>{
  const {graph,spatial}=foldedStrip(),before=structuredClone(spatial),points=screen(spatial),original=structuredClone(points);
  assert.deepEqual(projectCertifiedEdgeOnGroups(graph,spatial,points,0),[1,2]);
  const a=points[2],b=points[3];
  for(const v of new Set(graph.faces_vertices!.slice(1).flat())){
    const [x,y]=points[v];
    assert.ok(Math.abs((x-a[0])*(b[1]-a[1])-(y-a[1])*(b[0]-a[0]))<1e-14);
    assert.ok(Math.hypot(x-original[v][0],y-original[v][1])<=1e-10);
  }
  assert.deepEqual(spatial,before);
  assert.deepEqual(points.slice(0,2),original.slice(0,2));
});

test('retain narrow projected faces for a deliberate camera tilt, near-right hinge, disconnected bank or bad closure',()=>{
  for(const change of [
    (g:FoldGraph)=>{g.edges_foldAngle[0]=90-1e-10;},
    (_g:FoldGraph,s:DiagramSpatialPose)=>{s.measuredAngles[0]=89.99;},
    (_g:FoldGraph,s:DiagramSpatialPose)=>{s.camera.elevation=1e-10;},
    (g:FoldGraph)=>{g.edges_assignment[0]='B';},
    (g:FoldGraph)=>{g.edges_faces![0]=[1];},
    (_g:FoldGraph,s:DiagramSpatialPose)=>{s.vertices[5][1]+=1e-8;},
  ]){
    const {graph,spatial}=foldedStrip();change(graph,spatial);
    const points=screen(spatial),original=structuredClone(points);
    assert.deepEqual(projectCertifiedEdgeOnGroups(graph,spatial,points,0),[]);
    assert.deepEqual(points,original);
  }
});

test('a neighbouring partial fold does not inherit the certified edge-on classification',()=>{
  const {graph,spatial}=foldedStrip();graph.edges_foldAngle[1]=1e-10;spatial.measuredAngles[1]=1e-10;
  const points=screen(spatial),original=structuredClone(points);
  assert.deepEqual(projectCertifiedEdgeOnGroups(graph,spatial,points,0),[1]);
  assert.deepEqual(points.slice(6),original.slice(6));
});

test('camera axes in the same fixed frame retain an exact front view and a deliberate small tilt',()=>{
  const {graph,spatial}=foldedStrip();
  // A saved rigid frame can acquire a tiny nonzero inner product between
  // its X and Z columns after repeated fold and align operations.
  const rotation=[1,0,1e-12,0,1,0,-1e-12-1e-25,0,1];
  spatial.faceTransforms[0]={rotation,translation:[0,0,0]};
  spatial.camera.frame=structuredClone(spatial.faceTransforms[0]);
  assert.deepEqual(projectCertifiedEdgeOnGroups(graph,spatial,screen(spatial),0),[1,2]);
  spatial.camera.elevation=1e-10;
  assert.deepEqual(projectCertifiedEdgeOnGroups(graph,spatial,screen(spatial),0),[]);
});
