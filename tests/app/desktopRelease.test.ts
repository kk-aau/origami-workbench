import {test} from 'node:test';
import assert from 'node:assert/strict';
import {desktopRelease} from '../../src/app/desktopRelease';

const current='0.13.53-tauri.129',old='0.13.53-tauri.125';
test('旧调试宿主搭配新前端不参与发行比较，显示前端基线且保留宿主号',()=>{
  const info=desktopRelease(old,undefined,current);
  assert.equal(info.enabled,false);
  assert.equal(info.label,'开发版 · 基于 v'+current);
  assert.ok(info.detail.includes(old)&&info.detail.includes(current));
});
test('开发版及旧服务不能只因版本号相同而检查正式更新',()=>{
  for(const flag of [undefined,false,'true',null,1]){
    const info=desktopRelease(current,flag,current);
    assert.equal(info.enabled,false);
    assert.match(info.reason,/开发版/);
  }
});
test('同版正式宿主保留公开更新，混用资源不能提示错误升级',()=>{
  assert.equal(desktopRelease(old,true,current).enabled,false);
  assert.equal(desktopRelease(current,true,old).enabled,false);
  const info=desktopRelease(current,true,current);
  assert.equal(info.enabled,true);
  assert.equal(info.label,'v'+current);
});
