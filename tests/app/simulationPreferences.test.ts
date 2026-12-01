import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSimulationPreferences,normalizeSimulationPreferences,readSimulationPreferences,saveSimulationPreferences,saveSimulationScenePreferences,SIMULATION_PREFERENCES_KEY,type SimulationPreferences} from '../../src/app/simulationPreferences';
import {DEFAULT_SIMULATION_SOLVER_SETTINGS} from '../../src/engine/simSettings';
import {DEFAULT_SIMULATION_DISPLAY_OPTIONS} from '../../src/engine/simDisplay';
import {preferenceStorage} from '../../src/app/preferenceStorage';
import {workspaceStyleKey} from '../../src/app/workspaceStyle';

function memoryStorage(initial:string|null=null){
  const values=new Map<string,string>();
  if(initial!==null)values.set(SIMULATION_PREFERENCES_KEY,initial);
  let writes=0;
  return {
    getItem:(key:string)=>values.get(key)??null,
    setItem:(key:string,value:string)=>{values.set(key,value);writes++;},
    get saved(){return values.get(workspaceStyleKey(SIMULATION_PREFERENCES_KEY,'sim'))??initial;},get writes(){return writes;},
  };
}

test('defaults contain only reusable simulation settings and every call owns its mutable objects',()=>{
  const first=defaultSimulationPreferences(),second=defaultSimulationPreferences();
  assert.deepEqual(first.solver,DEFAULT_SIMULATION_SOLVER_SETTINGS);
  assert.deepEqual(first.display,DEFAULT_SIMULATION_DISPLAY_OPTIONS);
  assert.equal(first.scene.enabled,true);first.scene.enabled=false;
  assert.equal(first.front,'#faf4e0');assert.equal(first.back,'#7fa78f');
  assert.equal(first.mode,'paper');assert.equal(first.camera,'isometric');assert.equal(first.creaseStyle,'diagram');
  assert.equal(first.speed,1);assert.equal(first.loop,false);assert.equal(first.pngScale,1);
  assert.deepEqual(first.animation,[{id:'fold-to-100',kind:'fold',target:100,duration:10}]);
  first.solver.axialStiffness=100;first.display.background='#000000';first.animation[0].duration=20;
  assert.deepEqual(second,defaultSimulationPreferences());
  for(const forbidden of ['model','progress','running','status','vertices'])assert.ok(!(forbidden in second));
});

test('known partial settings inherit defaults and colours normalize without mutating the input',()=>{
  const input={mode:'normals',camera:'bottom',front:'#ABCDEF',display:{showFaces:false,facets:true},animation:[{id:'wait',kind:'hold',duration:1}]};
  const normalized=normalizeSimulationPreferences(input)!;
  assert.equal(normalized.mode,'normals');assert.equal(normalized.camera,'bottom');assert.equal(normalized.front,'#abcdef');
  assert.equal(normalized.display.showFaces,false);assert.equal(normalized.display.facets,true);
  assert.equal(normalized.display.strainClip,DEFAULT_SIMULATION_DISPLAY_OPTIONS.strainClip);
  assert.equal(normalized.speed,1);normalized.animation[0].duration=2;assert.equal(input.animation[0].duration,1);
});

test('all persisted settings round-trip through a versioned in-memory record',()=>{
  const preferences:SimulationPreferences={
    ...defaultSimulationPreferences(),
    solver:{...DEFAULT_SIMULATION_SOLVER_SETTINGS,integrationType:'verlet',axialStiffness:75,panelStiffness:.2,maxStepsPerFrame:80},
    display:{...DEFAULT_SIMULATION_DISPLAY_OPTIONS,mountains:false,unassigned:false,strainClip:2,background:'#123456'},
    scene:{enabled:true,gradient:false,lighting:true,shadows:false,lightAzimuth:130,lightElevation:15,lightIntensity:1.7,shadowOpacity:.73},
    mode:'strain',creaseStyle:'crease',camera:'free',front:'#010203',back:'#fedcba',speed:.25,loop:true,pngScale:4,
    animation:[{id:'invert',kind:'fold',target:-100,duration:4},{id:'wait',kind:'hold',duration:.1}],
  };
  const storage=memoryStorage();saveSimulationPreferences(preferences,storage);
  assert.equal(SIMULATION_PREFERENCES_KEY,'zhezhi.simulation-preferences.v1');
  assert.deepEqual(JSON.parse(storage.saved!),{version:2,preferences});
  assert.deepEqual(readSimulationPreferences(storage),preferences);
  assert.equal(storage.writes,1);
});

test('diagram style is the default and an explicit assignment style persists',()=>{
  const storage=memoryStorage(),preferences={...defaultSimulationPreferences(),creaseStyle:'diagram' as const,collision:true};
  saveSimulationPreferences(preferences,storage);
  assert.equal(readSimulationPreferences(storage).creaseStyle,'diagram');
  assert.equal(readSimulationPreferences(storage).collision,true);
  saveSimulationPreferences({...preferences,creaseStyle:'assignment'},storage);
  assert.equal(readSimulationPreferences(storage).creaseStyle,'assignment');
  const legacy=readSimulationPreferences(memoryStorage(JSON.stringify({version:1,preferences:{creaseStyle:'assignment',speed:2}})));
  assert.equal(legacy.creaseStyle,'diagram');assert.equal(legacy.speed,2);
  assert.equal(normalizeSimulationPreferences({collision:1}),null);
  assert.equal(normalizeSimulationPreferences({speed:1})?.collision,false);
  assert.equal(defaultSimulationPreferences().creaseStyle,'diagram');
});

test('unknown keys, unsupported choices and nonfinite nested settings reject the whole preference record',()=>{
  const invalid:unknown[]=[null,[],new Date(),{progress:20},{running:true},{unknown:1},{mode:'material'},{camera:'diagonal'},
    {creaseStyle:'dash'},{front:'faf4e0'},{back:'#fff'},{front:'#12345z'},{speed:3},{speed:'1'},{loop:1},{pngScale:3},
    {solver:{...DEFAULT_SIMULATION_SOLVER_SETTINGS,axialStiffness:Infinity}},{solver:{...DEFAULT_SIMULATION_SOLVER_SETTINGS,unknown:1}},
    {solver:{axialStiffness:20}},{display:{strainClip:NaN}},{display:{unassigned:'yes'}},{display:{unknown:true}},
    {scene:{lightElevation:0}},{scene:{enabled:1}},{scene:{lightIntensity:Infinity}},{scene:{shadows:'false'}},
    {animation:[{id:'fold',kind:'fold',target:Infinity,duration:1}]},{animation:[{id:'hold',kind:'hold',duration:1,target:100}]},
    {animation:[{id:'hold',kind:'hold',duration:1,unknown:1}]},{animation:new Array(1)},{mode:undefined},
  ];
  for(const record of invalid)assert.equal(normalizeSimulationPreferences(record),null,JSON.stringify(record));
  assert.equal(normalizeSimulationPreferences({[Symbol('unknown')]:true}),null);
  const inherited=Object.create({mode:'paper'});inherited.speed=1;assert.equal(normalizeSimulationPreferences(inherited),null);
});

test('damaged storage and unknown versions return fresh defaults without rewriting the original record',()=>{
  const valid=defaultSimulationPreferences();
  for(const raw of [null,'not JSON','null','[]','{}',JSON.stringify({version:3,preferences:{...valid,speed:2}}),
    JSON.stringify({version:1,preferences:{...valid,unknown:1}}),JSON.stringify({version:1,preferences:valid,unknown:1}),
    JSON.stringify({version:1,preferences:{...valid,display:{strainClip:0}}})]){
    const storage=memoryStorage(raw);assert.deepEqual(readSimulationPreferences(storage),defaultSimulationPreferences());
    assert.equal(storage.saved,raw);assert.equal(storage.writes,0);
  }
  const storage=memoryStorage('{"version":1,"preferences":{"speed":2}}');
  assert.equal(readSimulationPreferences(storage).speed,2);assert.equal(storage.writes,0);
  assert.deepEqual(readSimulationPreferences({getItem:()=>{throw Error('disk unavailable');}}),defaultSimulationPreferences());
});

test('save errors propagate and invalid preferences never reach storage',()=>{
  const storage=memoryStorage('previous');
  assert.throws(()=>saveSimulationPreferences({...defaultSimulationPreferences(),speed:3} as unknown as SimulationPreferences,storage),/无效/);
  assert.equal(storage.saved,'previous');assert.equal(storage.writes,0);
  const failure=Error('disk is read-only');
  assert.throws(()=>saveSimulationPreferences(defaultSimulationPreferences(),{setItem:()=>{throw failure;}}),error=>error===failure);
});

test('default persistence routes through preferenceStorage without touching user storage',()=>{
  const storage=memoryStorage(),get=preferenceStorage.getItem,set=preferenceStorage.setItem;
  try{
    preferenceStorage.getItem=storage.getItem;preferenceStorage.setItem=storage.setItem;
    const preferences={...defaultSimulationPreferences(),loop:true};
    saveSimulationPreferences(preferences);assert.deepEqual(readSimulationPreferences(),preferences);assert.equal(storage.writes,1);
  }finally{preferenceStorage.getItem=get;preferenceStorage.setItem=set;}
});

test('animation scene edits preserve the latest solver, camera, paper and display settings',()=>{
  const storage=memoryStorage(JSON.stringify({version:1,preferences:{front:'#783621',camera:'left',loop:true,mode:'strain',display:{showFaces:false}}}));
  const original=readSimulationPreferences(storage);
  const scene={...original.scene,lightAzimuth:124,shadows:false};
  const latest={...original,solver:{...original.solver,damping:.75},display:{...original.display,facets:true}};
  saveSimulationPreferences(latest,storage);
  saveSimulationScenePreferences(scene,'#CCDDAA',storage);
  assert.deepEqual(readSimulationPreferences(storage),{...latest,scene,display:{...latest.display,background:'#ccddaa'}});
  const stored=storage.saved;
  assert.throws(()=>saveSimulationScenePreferences({...scene,lightAzimuth:181},'#ccddaa',storage),/无效/);
  assert.equal(storage.saved,stored);
});

test('standalone simulation and diagram animation retain independent scene settings after migration',()=>{
  const legacy=JSON.stringify({version:2,preferences:{scene:{...defaultSimulationPreferences().scene,lightIntensity:1.6},display:{background:'#120034'}}});
  const storage=memoryStorage(legacy);
  const original=readSimulationPreferences(storage,'diagram');
  saveSimulationScenePreferences({...original.scene,shadows:false},'#aabbcc',storage,'diagram');
  assert.deepEqual(readSimulationPreferences(storage,'sim'),original);
  saveSimulationScenePreferences({...original.scene,lighting:false},'#112233',storage,'sim');
  const diagram=readSimulationPreferences(storage,'diagram');
  assert.equal(diagram.scene.shadows,false);assert.equal(diagram.scene.lighting,true);
  assert.equal(diagram.display.background,'#aabbcc');assert.equal(readSimulationPreferences(storage,'sim').display.background,'#112233');
  assert.equal(storage.getItem(SIMULATION_PREFERENCES_KEY),legacy);
});
