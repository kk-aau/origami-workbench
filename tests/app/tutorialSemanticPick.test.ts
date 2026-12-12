import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTarget} from '../../src/tutorial/schema';
import {validateResult} from '../../src/tutorial/author/channel';
import {compatibleUI,semanticLocator} from '../../src/tutorial/targets/semantic';
import {screenShapes} from '../../src/tutorial/overlayGeometry';
import type {Resolution} from '../../src/tutorial/contracts';

const scope={workspaceId:'edit',documentRef:'test-doc',viewportId:'edit-window'};
const ref={...scope,id:'target',kind:'ui',phase:'main',locator:semanticLocator({role:'control',anchor:'edit.tool.line',label:'线段'})};
const request={key:JSON.stringify(['edit','test-doc','edit-window','test-host']),surfaceRevision:'r1',protocol:'semantic-v2',intent:'bind'};
const reply={protocol:'semantic-v2',scope,sourceRevision:'r1',id:'target',rows:[{name:'线段',ref}]};

test('整窗 locator 不能使用选择器、屏幕像素、未知版本或缺少业务键的列表身份',()=>{
 for(const locator of [{...ref.locator,selector:'button'},{...ref.locator,x:4},{...ref.locator,locatorVersion:3},{...ref.locator,role:'list-item'},{...ref.locator,windowId:'doc-a'}])assert.throws(()=>parseTarget({...ref,locator},0));
 const old={...ref,viewportId:'edit-line-tool',locator:{anchor:'edit.tool.line',windowId:'old-doc'}};
 assert.deepEqual(parseTarget(old,0).locator,old.locator);
 const item={role:'list-item' as const,anchor:'diagram.step.overview',itemKey:'stable-step'};
 assert.deepEqual(semanticLocator({...item,label:'原文'}),semanticLocator({...item,label:'另一种显示名称'}));
});
test('整窗回执核验修订、原工作区、文档、重复项、缺失项和路由授权',()=>{
 assert.equal(validateResult('pick',reply,request),reply);
 for(const invalid of [{...reply,sourceRevision:'stale'},{...reply,scope:{...scope,documentRef:'other'}},{...reply,rows:[...reply.rows,...reply.rows]},{...reply,id:'other'},{...reply,rows:[...reply.rows,{name:'unrelated',ref:{...ref,id:'unused'}}]},
  {...reply,extra:JSON.parse('{"__proto__":{}}')},
  {...reply,scope:{...scope,viewportId:'edit-canvas'},routeKey:JSON.stringify(['edit','test-doc','edit-canvas','host']),pickedRevision:'r2'}])assert.throws(()=>validateResult('pick',invalid,request));
});
test('观察容器和参数不获得按钮点击或工具切换能力',()=>{
 for(const role of ['parameter','container','list-item'] as const){
 const visual=parseTarget({...ref,locator:semanticLocator({anchor:'edit.panel.controls',role,label:'参数',itemKey:'item'})},0);
 assert.ok(compatibleUI('core.highlight',visual));assert.equal(compatibleUI('core.clickCheck',visual),false);assert.equal(compatibleUI('core.toolState',visual),false);}
});
test('多个 UI 控件在合并蒙版中仍为各自独立的洞',()=>{
 const outlines=[[[[0,0],[4,0],[4,2],[0,2]]],[[[12,4],[20,4],[20,6],[12,6]]]];
 const group:Resolution={status:'resolved',identity:'controls',kind:'collection',revision:'1',geometry:{space:'client-regions',outlines}};
 assert.deepEqual(screenShapes([group],true),outlines);
});
