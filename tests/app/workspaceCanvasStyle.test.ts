import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CREASE_DISPLAY_KEY,defaultCreaseDisplay,readCreaseDisplay,saveCreaseDisplay} from '../../src/app/creaseDisplay';
import {GRID_APPEARANCE_KEY,defaultGridAppearance,readGridAppearance,saveGridAppearance} from '../../src/app/gridAppearance';
import {DISPLAY_LAYERS_KEY,defaultDisplayLayers,readDisplayLayers,saveDisplayLayers} from '../../src/app/displayLayers';
import {workspaceStyleKey,type WorkspaceStyleScope} from '../../src/app/workspaceStyle';

test('all workspace style keys use the version suffix accepted by desktop preference storage',()=>{
  for(const base of [CREASE_DISPLAY_KEY,GRID_APPEARANCE_KEY,DISPLAY_LAYERS_KEY,'zhezhi.simulation-preferences.v1','zhezhi.theme.v1'] as const){
    const keys=['edit','diagram','tess','design','sim','precrease','generate'].map(scope=>workspaceStyleKey(base,scope as WorkspaceStyleScope));
    assert.equal(new Set(keys).size,7);
    for(const key of keys)assert.match(key,/^zhezhi\.[a-z-]+\.v1$/);
  }
});

function checkIsolation<T>(key:string,legacy:T,edit:T,diagram:T,
  read:(storage:Pick<Storage,'getItem'>,scope:WorkspaceStyleScope)=>T,
  save:(value:T,storage:Pick<Storage,'setItem'>,scope:WorkspaceStyleScope)=>void){
  const legacyText=JSON.stringify({version:1,settings:legacy});
  const entries=new Map([[key,legacyText]]);
  const storage={getItem:(name:string)=>entries.get(name)??null,setItem:(name:string,value:string)=>{entries.set(name,value);}};
  for(const scope of ['edit','diagram','tess','design','sim','precrease','generate'] as const)assert.deepEqual(read(storage,scope),legacy);
  save(edit,storage,'edit');
  assert.deepEqual(read(storage,'diagram'),legacy);
  save(diagram,storage,'diagram');
  assert.deepEqual(read(storage,'edit'),edit);
  assert.deepEqual(read(storage,'diagram'),diagram);
  for(const scope of ['tess','design','sim','precrease','generate'] as const)assert.deepEqual(read(storage,scope),legacy);
  assert.equal(entries.get(key),legacyText);
  assert.equal(entries.size,3);
}
test('canvas grid, CP ink and visible layers keep independent workspace settings across reloads',()=>{
  const grid={...defaultGridAppearance(),gridColor:'#123456',lineWidth:1.7};
  checkIsolation(GRID_APPEARANCE_KEY,grid,{...grid,gridColor:'#660000'},{...grid,gridColor:'#001166'},readGridAppearance,saveGridAppearance);
  const display={...defaultCreaseDisplay(),showToolGuide:false,pointSize:3};
  checkIsolation(CREASE_DISPLAY_KEY,display,{...display,lineWidth:2.4},{...display,showCursorHint:false},readCreaseDisplay,saveCreaseDisplay);
  const layers=defaultDisplayLayers();
  checkIsolation(DISPLAY_LAYERS_KEY,layers,{...layers,main:false},{...layers,marks:false},readDisplayLayers,saveDisplayLayers);
});
