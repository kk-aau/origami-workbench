import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {p36In3081Params,p36In3081TileSpecs} from '../../src/app/p36In3081Source';
import {canAdoptTessWithTileLayers,readTessParams,prepareTessResult,tessConstructionKey,tessDocument,type TessGraph,type TessResponse} from '../../src/app/tessellation';
import {flatExactProof} from '../../src/core/flatExactProof';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {emptyFoldedModelHistory,foldedModelHistoryReducer} from '../../src/app/foldedModelHistory';
import {moveFoldedVertices} from '../../src/app/foldedVertexEdit';
import {polygonArea} from '../../src/core/geometry';
import {flatLayerEdges} from '../../src/core/flatLayerOrder';
import {tessFlatInput,tessFlatRoot} from '../../src/app/tessellationFlat';
import {computeFlatGeometry,recomputeFlatLayers} from '../../src/core/flatFold';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const python=path.join(root,'.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
const env={...process.env,PYTHONUTF8:'1',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'};

function generate(params:ReturnType<typeof p36In3081Params>){
  const request=structuredClone(params);
  delete request.tileSpecs; // App.generateTess retains source locally, strips UI metadata for the backend.
  const run=spawnSync(python,[path.join(root,'backend','tessellate.py')],{
    cwd:root,input:JSON.stringify(request),encoding:'utf8',timeout:30000,
    maxBuffer:8*1024*1024,windowsHide:true,env});
  assert.equal(run.status,0,run.error?.message||run.stderr);
  const result=JSON.parse(run.stdout) as TessResponse;
  return result;
}

test('原版 In[3081] 十三块 JoinTiling 输入构成整片可平折 CP 与唯一层序',()=>{
  const source=p36In3081TileSpecs();
  assert.equal(source.length,13);
  assert.deepEqual(source.map(tile=>tile.sides),[4,6,4,3,4,3,4,3,3,4,3,4,3]);
  assert.deepEqual(source.slice(1).map(tile=>[
    tile.join!.targetTile+1,tile.join!.targetVertex+1,tile.join!.sourceVertex+1,
  ]),[[1,2,1],[2,3,1],[1,1,1],[4,2,1],[5,2,1],[6,2,1],
    [7,2,1],[1,3,2],[9,2,1],[10,2,1],[11,1,1],[12,2,1]]);
  const params=readTessParams(p36In3081Params());
  assert.ok(params&&params.family==='custom');
  assert.equal(params.faces.length,13);
  assert.equal(params.vertices.length,18);
  assert.deepEqual(params.tileTwists?.map(tile=>tile.centralTypes.join('')),
    source.map((tile,index)=>'VMVMVMVMMVMVM'[index].repeat(tile.sides!)));
  assert.deepEqual(readTessParams(JSON.parse(JSON.stringify(params))),params);
  const wrong=structuredClone(params);
  wrong.tileSpecs![8].join!.sourceVertex=0;
  assert.equal(readTessParams(wrong),null);
  const result=generate(params);
  assert.deepEqual([result.stats.vertices,result.stats.edges,result.stats.faces],[84,144,61]);
  assert.equal(result.stats.checks.geometry.status,'passed');
  assert.equal(result.stats.checks.local.status,'passed');
  const prepared=prepareTessResult(result,params);
  const key=tessConstructionKey(params),input=tessFlatInput(prepared,prepared.doc,key,true);
  const {graph}=input;
  const geometry=computeFlatGeometry(graph,1e-6,{startingFace:tessFlatRoot(graph)});
  assert.equal(geometry.geometry.status,'ready',geometry.geometry.message);
  const layers=recomputeFlatLayers(geometry);
  assert.equal(layers.layers.status,'solved',layers.layers.message);
  assert.equal(layers.layers.solutionCountExact,'1');
  assert.equal(input.contactRays?.rays.length,24);
  assert.equal(input.startingFace,0);
  assert.equal(input.verifyTileContinuation,true);
  assert.equal(layers.layers.faceOrders?.length,282);
  const sourceCopy=structuredClone(graph);
  // A graph alone has no trusted recipe. Compare all existing relations
  // before and after registration, without reusing any old count or proof.
  const baseline=recomputeFlatLayers(computeFlatGeometry(sourceCopy,1e-6,{startingFace:tessFlatRoot(graph)}));
  assert.deepEqual(layers.layers.faceOrders,baseline.layers.faceOrders);
  assert.equal(canAdoptTessWithTileLayers(prepared,false,key,params,'checking'),false);
  const reopened=JSON.parse(JSON.stringify(prepared));
  const ui=computeTessFlatGeometry(input);
  assert.deepEqual(computeTessFlatGeometry(structuredClone(input)),ui);
  // Old drawings are usable with a current, verified construction. A JSON
  // object cannot by itself vouch for an unknown generator response.
  assert.deepEqual(computeTessFlatGeometry(tessFlatInput(prepared,reopened.doc,key,true)),ui);
  assert.equal(tessFlatInput(reopened,reopened.doc,key,true).contactRays,undefined);
  const rebuilt=prepareTessResult(JSON.parse(JSON.stringify(result)),params);
  assert.deepEqual(computeTessFlatGeometry(tessFlatInput(rebuilt,reopened.doc,key,true)),ui);
  const ray=input.contactRays!.rays[0],tip=graph.edges_vertices[ray.edge].find(v=>v!==ray.origin)!;
  const raw=rebuilt.fold as TessGraph;
  raw.vertices_coords[tip][0]+=8e-11;
  const synchronized=tessDocument(raw,rebuilt.doc.name);
  Object.assign(rebuilt.doc,{segments:synchronized.segments,paper:synchronized.paper});
  assert.equal(tessFlatInput(rebuilt,rebuilt.doc,key,true).contactRays,undefined);
  const untrusted=computeTessFlatGeometry({...structuredClone(input),contactRays:undefined});
  assert.notDeepEqual(untrusted.geometry.vertices,ui.geometry.vertices);
  for(const stale of [{checked:false},{key:'other'},{contactRays:undefined}]){
    const local={...input,...stale};
    assert.deepEqual(computeTessFlatGeometry(local),untrusted);
    assert.deepEqual(computeTessFlatGeometry(structuredClone(local)),untrusted);
  }
  const model=recomputeFlatLayers(ui);
  for(const solved of [layers,model,recomputeFlatLayers(JSON.parse(JSON.stringify(model)))]){
    assert.equal(solved.layers.status,'solved');
    assert.equal(solved.layers.solutionCountExact,'1');
    assert.equal(solved.layers.selfDiagnosis?.status,'verified');
    assert.equal(solved.layers.faceOrders?.length,282);
    const proof=flatExactProof(solved);
    assert.ok(proof&&proof.topology.cellCount>0);
    assert.equal(proof.certificate.verifiedCells,proof.topology.cellCount);
    assert.equal(canAdoptTessWithTileLayers(prepared,false,key,params,solved.layers.status),true);
    assert.equal('contactRays' in solved.geometry.graph!,false);
  }
  assert.deepEqual(graph,sourceCopy);
  const normals=ui.geometry.faces.map(f=>Math.sign(polygonArea(f.map(v=>ui.geometry.vertices[v]))));
  const [[below,above]]=flatLayerEdges(model.layers.faceOrders!,normals);
  assert.notEqual(recomputeFlatLayers(ui,{relativeConstraints:[{above:below,below:above}]}).layers.status,'solved');
  const [x,y]=model.geometry.vertices[0];
  const moved=moveFoldedVertices(model,{group:[0],selected:[0]},[x+.01,y]);
  const start=foldedModelHistoryReducer(emptyFoldedModelHistory(),{type:'replace',result:model});
  const edited=foldedModelHistoryReducer(start,{type:'commit',result:moved});
  const undo=foldedModelHistoryReducer(edited,{type:'undo'});
  assert.deepEqual(undo.present,model);
  assert.deepEqual(recomputeFlatLayers(undo.present!).layers.faceOrders,model.layers.faceOrders);
  assert.deepEqual(foldedModelHistoryReducer(undo,{type:'redo'}).present,moved);
  assert.deepEqual(recomputeFlatLayers(moved).geometry.vertices,moved.geometry.vertices);

  const unchecked=tessFlatInput(prepared,prepared.doc,key,false);
  assert.equal(unchecked.contactRays,undefined);
  assert.equal(unchecked.verifyTileContinuation,true);
  const manual=structuredClone(prepared.doc);
  manual.segments[0].a[0]+=4e-12;
  assert.equal(tessFlatInput(prepared,manual,key,true).contactRays,undefined);
  for(const tileTwists of [undefined,[],params.tileTwists!.map(t=>({...t,twistAngle:30.00000001}))]){
    const changed=structuredClone(prepared.doc);
    Object.assign((changed.metadata!.tessellation as {parameters:object}).parameters,{tileTwists});
    assert.equal(tessFlatInput(prepared,changed,key,true).contactRays,undefined);
  }
  const forged={...sourceCopy,contactRays:input.contactRays};
  assert.deepEqual(computeFlatGeometry(forged,1e-6).geometry.vertices,
    computeFlatGeometry(sourceCopy,1e-6).geometry.vertices);
  const edge=graph.edges_assignment.indexOf('V');
  for(const adjust of [
    (data:typeof input)=>{data.graph.edges_foldAngle[edge]=null;},
    (data:typeof input)=>{data.graph.edges_assignment[edge]='U';},
    (data:typeof input)=>{data.graph.vertices_coords[0][0]+=4e-12;},
    (data:typeof input)=>{for(const p of data.graph.vertices_coords)p[0]=-p[0];},
    (data:typeof input)=>{data.contactRays!.rays[0].through=[NaN];},
    (data:typeof input)=>{data.startingFace=1;},
    (data:typeof input)=>{
      data.graph.vertices_coords[tip][0]+=4e-9;
      data.contactRays!.binding=JSON.stringify([data.graph,data.contactRays!.rays]);
    },
  ]){
    const data=structuredClone(input);
    adjust(data);
    const computed=computeTessFlatGeometry(data);
    assert.deepEqual(computed,computeTessFlatGeometry({...data,contactRays:undefined}));
    if(data.graph.edges_assignment[edge]==='U')assert.equal(recomputeFlatLayers(computed).layers.status,'unknown');
  }
});

test('30° 两侧的真实窄重叠保持独立补全，不能借用正多边形相切条件或唯一解数',()=>{
  for(const angle of [29.99999999,30.00000001]){
    const params=readTessParams(p36In3081Params(.18,angle));
    assert.ok(params&&params.family==='custom');
    const prepared=prepareTessResult(generate(params),params);
    const input=tessFlatInput(prepared,prepared.doc,tessConstructionKey(params),true);
    assert.equal(input.contactRays,undefined);
    assert.equal(input.verifyTileContinuation,true);
    const solved=recomputeFlatLayers(computeTessFlatGeometry(input));
    assert.equal(solved.layers.status,'solved');
    assert.equal(solved.layers.selfDiagnosis?.status,'completed');
    assert.equal(solved.layers.selfDiagnosis?.missingPairs,angle<30?4:8);
    assert.equal(solved.layers.solutionCountExact,undefined);
    const proof=flatExactProof(solved);
    assert.ok(proof&&proof.certificate.verifiedCells===proof.topology.cellCount);
  }
});
