import {strict as assert} from 'node:assert';
import test from 'node:test';
import {optionDefault,optionFields,optionReason,validateOptions} from '../../src/app/corigami/options';
import {emptyCoTree,type CoOptions} from '../../src/app/corigami/protocol';

const field=(name:string)=>optionFields.find(f=>f.key===name)!;
const valid=(value:unknown)=>assert.doesNotThrow(()=>validateOptions(value));
const invalid=(value:unknown)=>assert.throws(()=>validateOptions(value));

test('四组构造参数和求解控制共 63 项，每个可见默认值都能通过协议校验',()=>{
  assert.equal(new Set(optionFields.map(f=>f.key)).size,63);
  const expected=[['task',6],['packing',26],['solver',21],['shaping',10]] as const;
  assert.deepEqual(optionFields.map(f=>f.group),expected.flatMap(([group,size])=>Array(size).fill(group)));
  assert.deepEqual(optionFields.filter(f=>f.topLevel).map(f=>f.key),[
    'solver.max_steps','solver.max_time_limit','solver.max_number_of_cps','solver.remove_central_crease',
    'solver.hinges_from_stick_figure','solver.up_down_method',
  ]);
  const defaults:CoOptions={};
  for(const f of optionFields){
    assert.ok(f.key.startsWith(f.group+'.'));
    assert.match(f.label,/\p{Script=Han}/u);
    assert.match(f.description,/\p{Script=Han}/u);
    const item=optionDefault(f,{},emptyCoTree());
    if(item!==undefined)defaults[f.key]=item;
    if(f.type==='enum'){
      assert.ok(f.choices?.some(c=>c.value===item));
      for(const c of f.choices!)valid({[f.key]:c.value});
      invalid({[f.key]:'external-plugin'});
    }
    if(f.type==='boolean')invalid({[f.key]:1});
    for(const value of [undefined,null,[],{},()=>true])invalid({[f.key]:value});
  }
  valid(defaults);
  valid({});
});

test('保留不设时限和步数的原行为，动态选项只展示默认值，不回写用户覆盖',()=>{
  const overrides={'solver.hinges_from_stick_figure':false};
  for(const key of ['task.timeout_seconds','solver.max_steps','solver.max_time_limit','solver.max_branching_factor','shaping.timeout_seconds'])
    assert.equal(optionDefault(field(key),overrides),undefined);
  assert.equal(optionDefault(field('solver.disallow_trapping_edge_flaps')),true);
  assert.equal(optionDefault(field('solver.disallow_trapping_edge_flaps'),overrides),false);
  assert.equal(optionDefault(field('packing.enforce_proximity_constraints')),false);
  assert.equal(optionDefault(field('shaping.max_number_of_cps')),1);
  assert.equal(optionDefault(field('solver.max_number_of_cps')),1);
  assert.deepEqual(overrides,{'solver.hinges_from_stick_figure':false});
});

test('数值白名单拒绝非有限数、字符串、错误符号与不安全整数，滑块范围不限制手填',()=>{
  for(const f of optionFields.filter(f=>f.type==='integer'||f.type==='number')){
    for(const value of [NaN,Infinity,-Infinity,-1,true,'1'])invalid({[f.key]:value});
    if(f.key!=='task.extra_grid_size')invalid({[f.key]:0});
    if(f.type==='integer'){
      invalid({[f.key]:1.5});
      invalid({[f.key]:Number.MAX_SAFE_INTEGER+1});
    }else valid({[f.key]:0.000001});
  }
  valid({'task.extra_grid_size':0,'solver.max_steps':1000001,'packing.max_delta_combinations':1000000});
  invalid({'packing.max_delta_combinations':1000001});
  valid({'shaping.max_slope_thresh':1,'shaping.clip_slope_thresh':2});
});

test('禁用未实现或插件专用选项，保留关闭候选预筛的入口',()=>{
  for(const [key,value] of Object.entries({
    'solver.num_workers':2,'solver.use_python_flat_folder':false,'packing.local_tiling_config.use_river_tiling':true,
  })){
    assert.ok(optionReason(field(key)));
    invalid({[key]:value});
    valid({[key]:field(key).default});
  }
  valid({'solver.check_local_flat_foldability':false,'solver.check_global_flat_foldability':false});
  invalid({'solver.solver':'custom'});
  invalid({'task.packer':'__proto__'});
  invalid({'shaping.fold_strategy_3d':'default'});
});

test('简易模式和河道约束按有效默认值校验，提示临时无效的选项但保留覆盖',()=>{
  const easy={'packing.easy_mode':true};
  const hugging={'packing.start_with_hugging_river':true};
  const nearby={'packing.traversal_mode':'proximity'};
  invalid(easy);
  invalid({...easy,...hugging});
  invalid({...easy,...nearby});
  valid({...easy,...nearby,...hugging});
  const noRivers={'packing.include_lshape_rivers':false,'packing.include_straight_rivers':false};
  invalid(noRivers);
  valid({...noRivers,...hugging});
  valid({'packing.include_straight_rivers':false});
  assert.ok(optionReason(field('task.grid_mode'),{},'stack'));
  assert.ok(optionReason(field('packing.traversal_mode'),{},'stack'));
  assert.equal(optionReason(field('solver.max_steps'),{},'stack'),undefined);
  assert.ok(optionReason(field('packing.use_l_shaped_level_shifter')));
  assert.equal(optionReason(field('packing.use_l_shaped_level_shifter'),{'packing.use_level_shifter':true}),undefined);
  const maxDelta=field('packing.max_delta_combinations');
  assert.ok(optionReason(maxDelta,easy));
  assert.ok(optionReason(maxDelta,{'packing.local_tiling_config.search_type':'backtrack'}));
  assert.equal(optionReason(maxDelta),undefined);
  const manual={'shaping.apply_simple_fold_shaping':false};
  assert.ok(optionReason(field('shaping.fold_strategy_3d'),manual));
  for(const key of [...Object.keys(manual),'shaping.cp_tolerance','shaping.timeout_seconds'])
    assert.equal(optionReason(field(key),manual),undefined);
});

test('起始骨枝限规范的稳定键，拒绝名称、合并键及伪造编号',()=>{
  for(const name of ['s0_1','s1_9007199254740991'])valid({'packing.start_stick_name':name});
  for(const name of ['','右腿','s01_2','s2_1','s0_0','s1_2_s2_3','s1_2\n','s0_9007199254740992','s1_2.py'])
    invalid({'packing.start_stick_name':name});
});

test('工程输入只接受普通扁平键值，拒绝扩展参数、原型、隐藏属性和访问器',()=>{
  for(const value of [null,undefined,'{}',[],true,new Date(),{task:{}},{'task.sweep_hparams':{}},
    {'solver.solution_callback':'x'},{'packing.local_tiling_config':{}},{constructor:1},
    JSON.parse('{"__proto__":true}'),Object.create({'task.packer':'builtin'}),{[Symbol('key')]:1},
    Object.defineProperty({},'solver.max_steps',{value:1})])invalid(value);
  let accessed=false;
  invalid({get 'task.use_sweep'(){accessed=true;return true;}});
  assert.equal(accessed,false);
  valid(Object.assign(Object.create(null),{'task.use_sweep':true}));
});
