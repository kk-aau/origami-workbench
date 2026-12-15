import test from 'node:test';
import assert from 'node:assert/strict';
import {materialDoc} from '../fixtures/materialModel';
import {materialCanonical} from '../../src/core/materialFaceCommon';
import {editMaterialFaces} from '../../src/core/materialFaceEdit';
import {editMaterialCurveModel,inspectMaterialCurveModel} from '../../src/core/materialCurveModel';
import {inspectMaterialTopology} from '../../src/core/materialTopology';
import type {MaterialCurveIntent} from '../../src/core/materialCurves';
import type {FoldGraph,Point} from '../../src/core/types';
import {buildConcaveLayerPartition,solveConcaveLayerOrders} from '../../src/core/concaveLayers';
import {computeFlatFold} from '../../src/core/flatFold';
import {epsilonFor} from '../../src/core/geometry';
import {flatExactProof} from '../../src/app/flatExactProof';
import {walkExactCoverage} from '../../src/app/modelExactTopology';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';

// Independent reference for the two sampled F ellipses from ISSUE-20261213-01.
// At deviation 1 both use 12 chords. Use native trig, a direct shoelace sum
// and convex clipping, without the workbench sampler, partitioner or area code.
const square:Point[]=[[0,0],[100,0],[100,100],[0,100]];
function ellipse(x:number,r:number):Point[]{
  const a=13*Math.PI/180;
  return Array.from({length:12},(_,i)=>{
    const u=r*Math.cos(i*Math.PI/6),v=15*Math.sin(i*Math.PI/6);
    return [x+u*Math.cos(a)-v*Math.sin(a),50+u*Math.sin(a)+v*Math.cos(a)];
  });
}
function area(points:Point[]){
  return Math.abs(points.reduce((sum,[x,y],i)=>{
    const [u,v]=points[(i+1)%points.length];
    return sum+x*v-y*u;
  },0))/2;
}
function clip(points:Point[],boundary:Point[]):Point[]{
  for(const [i,[x,y]] of boundary.entries()){
    const [u,v]=boundary[(i+1)%boundary.length];
    const side=([a,b]:Point)=>(u-x)*(b-y)-(v-y)*(a-x);
    const result:Point[]=[];
    for(const [j,p] of points.entries()){
      const q=points[(j+1)%points.length],d=side(p),e=side(q);
      if(d>=0)result.push(p);
      if((d<0)!==(e<0)){
        const t=d/(d-e);
        result.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);
      }
    }
    points=result;
  }
  return points;
}
const has=(points:Point[],[x,y]:Point)=>points.some(([u,v])=>Math.hypot(x-u,y-v)<1e-9);
const near=(actual:number,wanted:number)=>assert.ok(Math.abs(actual-wanted)<1e-8,`${actual} vs ${wanted}`);

function checkPartition(source:FoldGraph,radius:number,epsilon:number){
  const left=ellipse(45,28),right=ellipse(70,radius),both=clip(left,right);
  const crossings=both.filter(p=>!has(left,p)&&!has(right,p));
  assert.equal(crossings.length,2);
  const vertices=[...square,...left,...right,...crossings];
  assert.equal(source.vertices_coords.length,vertices.length);
  for(const point of vertices)assert.ok(has(source.vertices_coords,point));
  const overlap=area(both);
  const expected=[10000-area(left)-area(right)+overlap,area(left)-overlap,area(right)-overlap,overlap];
  const {graph,parent}=buildConcaveLayerPartition(source,epsilon);
  const faces=source.faces_vertices!;
  assert.equal(faces.length,4);
  const regions=new Map<number,number>(),totals=faces.map(()=>0),triangles:Point[][]=[];
  for(const [index,ids] of graph.faces_vertices.entries()){
    const triangle=ids.map(id=>graph.vertices_coords[id]),size=area(triangle);
    assert.ok(size>1e-8);
    for(const [i,[x,y]] of triangle.entries()){
      const [u,v]=triangle[(i+1)%3],length=Math.hypot(u-x,v-y);
      assert.ok(length>epsilon&&2*size/length>epsilon);
    }
    // All vertices must lie on the paper. Each triangle must be entirely
    // inside or entirely outside each ellipse, including the narrowest piece.
    near(area(clip(triangle,square)),size);
    let mask=0;
    for(const [i,ring] of [left,right].entries()){
      const covered=area(clip(triangle,ring));
      if(covered>size/2){near(covered,size);mask|=1<<i;}
      else near(covered,0);
    }
    const owner=parent[index];
    if(regions.has(owner))assert.equal(regions.get(owner),mask);
    regions.set(owner,mask);
    totals[owner]+=size;
    for(const other of triangles)near(area(clip(other,triangle)),0);
    triangles.push(triangle);
  }
  assert.deepEqual([...regions.values()].sort(),[0,1,2,3]);
  for(const [f,ring] of faces.entries()){
    const ringArea=(r:number[])=>area(r.map(v=>source.vertices_coords[v]));
    const holes=source.faces_holes?.[f]??[];
    near(totals[f],ringArea(ring)-holes.reduce((sum,h)=>sum+ringArea(h),0));
    near(totals[f],expected[regions.get(f)!]);
  }
  for(const e of source.edges_vertices.keys()){
    const owners=faces.flatMap((_,f)=>source.faces_edges![f].includes(e)
      ||source.faces_holeEdges?.[f].some(h=>h.includes(e))?[f]:[]);
    assert.equal(owners.length,source.edges_assignment[e]==='B'?1:2);
    assert.deepEqual(graph.edges_faces[e].map(t=>parent[t]).sort(),owners);
  }
  return totals;
}

test('双椭圆重放的交点、原面边界、私有片归属与可见区域符合独立裁剪结果',()=>{
  const edges:[number,number][]=[[0,1],[1,2],[2,3],[3,0]];
  const base=materialDoc(materialCanonical(square,edges,edges.map(()=>'B'),edges.map(()=>0),[[0,1,2,3]],[[0,1,2,3]]),square);
  const request=(x:number,r:number):MaterialCurveIntent=>({
    kind:'material-face-curves',face:0,scope:'component',deviation:1,fixedPoint:[10,10],cpOnly:false,
    curves:[{kind:'ellipse',center:[x,50],radii:[r,15],rotation:13,assignment:'F'}],
  });
  const first=editMaterialFaces(base,request(45,28)).doc;
  const original=editMaterialFaces(first,request(70,12)).doc;
  const model=inspectMaterialCurveModel(original);
  assert.ok(model.ok);
  const group=model.model.groups[1].id,unchanged=structuredClone(original);
  for(const radius of [12,13,14]){
    const doc=radius===12?original:editMaterialCurveModel(original,{kind:'material-curve-group-edit',group,recipe:request(70,radius)}).doc;
    const material=inspectMaterialTopology(doc);
    assert.ok(material.ok);
    const fold=computeFlatFold(doc),proof=flatExactProof(fold);
    assert.ok(proof,fold.layers.message);
    assert.ok(fold.geometry.graph);
    const totals=checkPartition(fold.geometry.graph,radius,epsilonFor(doc));
    for(const point of material.graph.vertices_coords)assert.ok(has(fold.geometry.vertices,point));
    assert.deepEqual(fold.geometry.faces,material.graph.faces_vertices);
    assert.equal(fold.layers.selfDiagnosis?.missingPairs,0);
    const visible=totals.map(()=>0);
    walkExactCoverage(proof.topology,{onCell(cell,faces){
      assert.equal(faces.size,1);
      for(const f of faces)visible[f]+=proof.topology.cellArea[cell];
    }});
    totals.forEach((value,f)=>near(visible[f],value));
    assert.equal(proof.certificate.verifiedCells,4);
    const {surface}=flatFoldPublication(fold);
    assert.equal(surface?.status,'complete');
    assert.ok(surface?.opposite);
  }
  assert.deepEqual(original,unchanged);
});

test('原面中低于坐标容差的真实薄片不能凭同面分片获得层序证书',()=>{
  const sheet:FoldGraph={
    vertices_coords:[[0,0],[100,0],[100,1e-9]],faces_vertices:[[0,1,2]],
    edges_vertices:[[0,1],[1,2],[2,0]],edges_assignment:['B','B','B'],edges_foldAngle:[0,0,0],
  };
  const result=solveConcaveLayerOrders(sheet,1e-6);
  assert.equal(result.status,'unsupported');
  assert.match(result.message,/过薄|退化|坐标容差/);
  assert.equal('orders' in result,false);

  // Isolate the altitude test from the short-edge test above. Every edge is
  // now at least 50 units long, so this reaches the private partition check.
  sheet.vertices_coords[2]=[50,1e-9];
  const unresolved=solveConcaveLayerOrders(sheet,1e-6);
  assert.equal(unresolved.status,'unsupported');
  assert.match(unresolved.message,/内部计算分片过薄/);
  assert.equal('orders' in unresolved,false);
  sheet.vertices_coords[2]=[50,3e-6];
  const resolved=solveConcaveLayerOrders(sheet,1e-6);
  assert.equal(resolved.status,'complete');
  assert.equal(resolved.count,1n);
  assert.deepEqual(resolved.orders,[]);
});
