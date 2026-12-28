import test from 'node:test';
import assert from 'node:assert/strict';
import {patternProvenance} from '../../src/app/pattern/provenance';
import {tessDocument,type TessResult} from '../../src/app/tessellation';
import type {Mesh} from '../../src/app/pattern/model';

function fixture(){
  const mesh:Mesh={vertices:[[0,0],[1,0],[1,1],[0,1]],faces:[[0,1,2],[0,2,3]],
    sourceIds:['unit','unit'],faceIds:['unit@a','unit@b']};
  const fold={vertices_coords:mesh.vertices,edges_vertices:[[0,1],[1,2],[2,3],[3,0],[2,0]],
    edges_assignment:['B','B','B','B','M'],faces_vertices:[[0,2,3],[0,1,2]],
    zhezhi_face_tile_source:[1,0],zhezhi_face_tile_instance:[0,1]};
  const parameters={family:'custom',customOutput:'tile-twists',repeatX:1,repeatY:1,
    vertices:structuredClone(mesh.vertices),faces:structuredClone(mesh.faces)};
  const doc=tessDocument(fold,'CP');
  doc.metadata={tessellation:{parameters}};
  doc.segments.reverse();
  const result={doc,fold,mother:{zhezhi_custom_face_index:[1,0]},source:{output:'tile-twists'}} as unknown as TessResult;
  return {mesh,fold,parameters,doc,query:(id='fold-4')=>patternProvenance(result,mesh,id)};
}

test('CP provenance follows indexed incidence and preserves two instances of one sketch face',()=>{
  const {query,fold}=fixture();
  assert.deepEqual(query(),[{sourceIndex:0,sourceId:'unit',instanceId:'unit@a'},
    {sourceIndex:1,sourceId:'unit',instanceId:'unit@b'}]);
  fold.zhezhi_face_tile_source[0]=0;
  fold.zhezhi_face_tile_instance[0]=1;
  assert.deepEqual(query(),[{sourceIndex:0,sourceId:'unit',instanceId:'unit@a'}]);
  for(const id of ['fold-0','fold-04','fold-5','cp-4'])assert.deepEqual(query(id),[]);
});

test('CP provenance refuses incomplete, inconsistent, stale and clipped candidates',()=>{
  for(const modify of [
    ({fold})=>{fold.zhezhi_face_tile_source[0]=-1;},
    ({fold})=>{fold.zhezhi_face_tile_source.pop();},
    ({fold})=>{fold.zhezhi_face_tile_instance.reverse();},
    ({doc})=>{doc.segments[0].a[0]++;},
    ({mesh})=>{mesh.vertices[0][0]++;},
    ({parameters})=>{Object.assign(parameters,{paper:{fit:'inscribed'}});},
    ({parameters})=>{parameters.customOutput='twist';},
  ] as ((f:ReturnType<typeof fixture>)=>void)[]){
    const f=fixture();
    modify(f);
    assert.deepEqual(f.query(),[]);
  }
});
