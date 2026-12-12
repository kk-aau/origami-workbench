import test from 'node:test';
import assert from 'node:assert/strict';
import type {EventEnvelope,Fields,Json,ModuleContext} from '../../src/tutorial/contracts';
import {coreModules} from '../../src/tutorial/modules';
import {coversStroke,segmentState} from '../../src/tutorial/business';
import {line} from '../../src/app/state';

const modules=coreModules();
const a=line([0,0],[100,0],'V'),b=line([200,0],[100,0],'V'),wrong=line([200,0],[100,0],'M');
const config={...modules.registry.get('core.newCrease').defaults!(),x2:200,y2:0,tolerance:0.25};
const event=(type:string,payload:Fields)=>({type,payload} as EventEnvelope);
test('软件模块与核心模块共用注册表及属性协议',()=>{
 assert.equal(modules.definitions.length,12);
 for(const definition of modules.software){const settings=definition.defaults!();definition.validate(settings);assert.deepEqual(Object.keys(settings),Object.keys(definition.properties!));assert.throws(()=>definition.validate({...settings,command:'run'}));}
 assert.throws(()=>modules.registry.get('core.newCrease').validateBindings!({...config,x2:0},[]));
});
test('源线段联合覆盖允许方向互换且拒绝断档、偏移、错误线型与超出端点',()=>{
 const check=(lines:typeof a[])=>coversStroke(segmentState(lines),config);
 assert(check([b,a]));assert(!check([a]));assert(!check([a,wrong]));assert(!check([a,line([101,0],[200,0],'V')]));assert(!check([line([0,1],[200,1],'V')]));assert(!check([line([-2,0],[200,0],'V')]));
});
test('仅新绘制的真实提交可达成；旧对象、改属性、撤销和指针事件不能满足',()=>{
 const state:Record<string,Json>={segments:segmentState([a,b]),priorSegments:[]};
 const ctx={read:(k:string)=>state[k]} as ModuleContext;
 const detector=modules.registry.get('core.newCrease').create(ctx,config);detector.activate();
 const input=(ids:string[])=>detector.event!(event('business.draw',{tool:'line',added:ids}));
 assert.equal(input([a.id,b.id]),false);assert.equal(detector.event!(event('pointer.click',{})),undefined);
 const fresh=line([200,0],[0,0],'V');state.segments=segmentState([fresh]);state.priorSegments=segmentState([a,wrong]);
 assert.equal(input([fresh.id]),false);state.priorSegments=[];assert.equal(input([fresh.id]),true);assert.equal(detector.current!(),true);
 state.segments=[];assert.equal(detector.current!(),false);
});
test('工具必须真实切换，手动继续时再次核对当前工具；折序必须提交指定来源的成功结果',()=>{
 let tool='select';const ctx={read:()=>tool} as unknown as ModuleContext;
 const detector=modules.registry.get('core.toolState').create(ctx,{tool:'line'});detector.activate();tool='line';assert.equal(detector.current!(),false);
 detector.event!(event('business.tool',{tool}));assert(detector.current!());tool='select';assert.equal(detector.current!(),false);
 const solve=modules.registry.get('core.solvedCP').create(ctx,{phase:'before'});solve.activate();assert.equal(solve.event!(event('pointer.click',{})),undefined);assert.equal(solve.event!(event('business.solve',{phase:'before',solved:false})),false);assert.equal(solve.event!(event('business.solve',{phase:'after',solved:true})),false);assert.equal(solve.event!(event('business.solve',{phase:'before',solved:true})),true);
});
