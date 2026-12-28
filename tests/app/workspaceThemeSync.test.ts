import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as settled} from 'node:timers/promises';
import {createCachedPreferences} from '../../src/app/cachedPreferences';
import {readTheme,saveTheme,THEME_KEY,type Theme} from '../../src/app/theme';
import {workspaceStyleKey,type WorkspaceStyleScope} from '../../src/app/workspaceStyle';
import {createWorkspaceThemeSync} from '../../src/app/workspaceThemeSync';

const key=(scope:WorkspaceStyleScope)=>workspaceStyleKey(THEME_KEY,scope);
const raw=(theme:Theme)=>JSON.stringify({version:1,theme});
function setup(){
  const pending:Array<{key:string;resolve:(value:string|null)=>void;reject:(error:Error)=>void}>=[];
  const disk=new Map<string,string>();
  const store=createCachedPreferences({
    snapshot:async()=>Object.fromEntries(disk),
    read:key=>new Promise((resolve,reject)=>pending.push({key,resolve,reject})),
    write:async()=>{throw Error('unexpected async write');},
    writeSync(key,value,expected){
      if((disk.get(key)??null)!==expected)return false;
      disk.set(key,value);return true;
    },
  });
  const sync=createWorkspaceThemeSync({getItem:store.getItem,getItemAsync:store.getItemAsync!});
  const updates:Array<[WorkspaceStyleScope,Theme]>=[];
  const record=(scope:WorkspaceStyleScope,theme:Theme)=>updates.push([scope,theme]);
  const view=sync.subscribe(record);
  return {sync,view,store,disk,pending,updates,record};
}

test('旧深色在先返回，连续通知只再读取一次并发布最终浅色',async()=>{
  const {view,pending,updates,store}=setup();
  view.refresh('edit');
  for(let i=0;i<12;i++)view.refresh('edit');
  assert.equal(pending.length,1);
  pending[0].resolve(raw('dark'));await settled();
  assert.deepEqual(updates,[]);
  assert.deepEqual(pending.map(item=>item.key),[key('edit'),key('edit')]);
  pending[1].resolve(raw('light'));await settled();
  assert.deepEqual(updates,[['edit','light']]);
  assert.equal(readTheme(store,'edit'),'light');
  view.dispose();
});

test('同一 WebView 的订阅者共用读取，注销其中一个不影响其余窗口接收者',async()=>{
  const {sync,view,pending,updates,record}=setup();
  const another=sync.subscribe(record);
  const shell:Theme[]=[];
  const title=sync.subscribe((_,theme)=>shell.push(theme));
  view.refresh('edit');another.refresh('edit');title.refresh('edit');
  assert.equal(pending.length,1);
  view.dispose();
  pending[0].resolve(raw('dark'));await settled();
  assert.deepEqual(updates,[]);assert.deepEqual(shell,[]);
  pending[1].resolve(raw('light'));await settled();
  assert.deepEqual(updates,[['edit','light']]);assert.deepEqual(shell,['light']);
  another.dispose();title.dispose();
});

test('快速切换工作区再切回时，旧订阅不更新新标题栏，不同键可独立完成',async()=>{
  const {sync,view,pending,updates,record}=setup();
  view.refresh('edit');view.dispose();
  const diagram=sync.subscribe(record);
  diagram.refresh('diagram');diagram.dispose();
  const latest=sync.subscribe(record);
  latest.refresh('edit');latest.refresh('tess');
  assert.deepEqual(pending.map(item=>item.key),[key('edit'),key('diagram'),key('tess')]);
  pending[2].resolve(raw('dark'));pending[1].resolve(raw('light'));pending[0].resolve(raw('light'));
  await settled();
  assert.deepEqual(updates,[['tess','dark']]);
  assert.equal(pending[3].key,key('edit'));
  pending[3].resolve(raw('dark'));await settled();
  assert.deepEqual(updates,[['tess','dark'],['edit','dark']]);
  latest.dispose();
});

test('本地写入撤销当前键的旧通知，其他键与后续外窗通知仍生效',async()=>{
  const {store,view,pending,updates,disk}=setup();
  view.refresh('sim');view.refresh('sim');view.refresh('precrease');
  view.invalidate('sim');saveTheme('dark',store,'sim');
  pending[0].resolve(raw('light'));pending[1].resolve(raw('light'));await settled();
  assert.equal(readTheme(store,'sim'),'dark');assert.equal(pending.length,2);
  assert.deepEqual(updates,[['precrease','light']]);
  disk.set(key('sim'),raw('light'));view.refresh('sim');
  pending[2].resolve(disk.get(key('sim'))!);await settled();
  assert.deepEqual(updates,[['precrease','light'],['sim','light']]);
  view.dispose();
});

test('读取失败仍处理已排队的通知，单次失败不回退主题，后续通知可再试',async()=>{
  const {view,pending,updates}=setup();
  view.refresh('design');view.refresh('design');
  pending[0].reject(Error('离线'));await settled();
  pending[1].resolve(raw('dark'));await settled();
  view.refresh('design');pending[2].reject(Error('暂时无法读取'));await settled();
  assert.deepEqual(updates,[['design','dark']]);
  view.refresh('design');pending[3].resolve(raw('light'));await settled();
  assert.deepEqual(updates,[['design','dark'],['design','light']]);
  view.dispose();
});

test('解绑后丢弃在途回调、排队刷新与晚到通知',async()=>{
  const {view,pending,updates}=setup();
  view.refresh('edit');view.refresh('edit');
  view.dispose();view.refresh('diagram');
  pending[0].resolve(raw('dark'));await settled();
  assert.equal(pending.length,1);assert.deepEqual(updates,[]);
});

test('工作区没有独立键时仍读取旧版全局主题',async()=>{
  const {store,disk,view,pending,updates}=setup();
  disk.set(THEME_KEY,raw('dark'));await store.refresh!();
  view.refresh('diagram');pending[0].resolve(null);await settled();
  assert.deepEqual(updates,[['diagram','dark']]);
  view.dispose();
});

test('创作工具继承旧主题，独立修改后不影响其他工作区',async()=>{
  const {store,disk,view,pending,updates}=setup();
  disk.set(THEME_KEY,raw('dark'));await store.refresh!();
  view.refresh('generate');pending[0].resolve(null);await settled();
  assert.deepEqual(updates,[['generate','dark']]);
  saveTheme('light',store,'generate');
  await store.refresh!();
  assert.equal(disk.get(key('generate')),raw('light'));
  assert.equal(readTheme(store,'generate'),'light');
  assert.equal(readTheme(store,'edit'),'dark');
  assert.equal(disk.get(THEME_KEY),raw('dark'));
  view.dispose();
});
