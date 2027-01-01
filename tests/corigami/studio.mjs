// Each case uses a fresh Playwright context and the real Vite production build.
// node tests/corigami/studio.mjs walk|edit|seam|live|history|reopen|drag|tuning|realtime|material|retarget|invalidManual
import {preview} from 'vite'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.CORIGAMI_PLAYWRIGHT || 'playwright')
const scenario=process.argv[2]||'walk'
const scenarios={walk,edit,seam,live,history,reopen,drag,tuning,realtime,material,retarget,invalidManual}
if(!Object.hasOwn(scenarios,scenario))throw Error('选择用例 '+Object.keys(scenarios).join(', '))
const here=path.resolve(import.meta.dirname,'../..')
const build=path.resolve(here,process.env.CORIGAMI_WEB_DIST||'build/web')
assert.ok(fs.existsSync(path.join(build,'corigami/worker.js')),'请先构建网页版，或设置 CORIGAMI_WEB_DIST。')
const casesDir=path.resolve(here,process.env.CORIGAMI_UI_DIR||'.runtime/corigami-ui')
fs.mkdirSync(casesDir,{recursive:true})
const folder=fs.mkdtempSync(path.join(casesDir,scenario+'-'))
console.log('本轮证据',folder)
const server=await preview({mode:'web',build:{outDir:build},preview:{host:'127.0.0.1',port:0,strictPort:false},logLevel:'error'})
const root=server.resolvedUrls.local[0],origin=new URL(root).origin
const browser=await chromium.launch({channel:'msedge',headless:true})
const p=await browser.newPage({viewport:{width:1460,height:920},acceptDownloads:true})
const err=[],failed=[],log=[],requests=[]
const note=(...args)=>{log.push(args);console.log(...args)}
const shot=async label=>{await p.mouse.move(5,10);await p.waitForTimeout(175);await p.screenshot({path:path.join(folder,label+'.png')});fs.writeFileSync(path.join(folder,label+'.txt'),await p.locator('body').innerText())}
const file=(name,s)=>fs.writeFileSync(path.join(folder,name),typeof s==='string'?s:JSON.stringify(s,null,2))
const app=p.locator('.design-workspace:visible')
const co=app.locator('.co-studio')
const btn=(name,at=app)=>at.getByRole('button',{name,exact:true}).filter({visible:true}).first()
const click=(name,at=app)=>btn(name,at).click()
const sk=app.locator('.co-skeleton svg[aria-label="绘制骨架"]')
const canvas=co.locator('.co-form canvas')
const cp=co.locator('.co-paper svg[aria-label]').first()
const wait=async(ms=160)=>p.waitForTimeout(ms)
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,15)
const point=async (el,x=.5,y=.5)=>{const r=await el.boundingBox();assert(r&&r.width>0&&r.height>0);return [r.x+x*r.width,r.y+y*r.height]}
const hit=async(el,x,y)=>p.mouse.click(...await point(el,x,y))
const finished=async(errOk=false)=>{
 await wait(110)
 await co.locator('.co-loading').waitFor({state:'hidden',timeout:0})
 await wait(150)
 const error=await app.locator('[role=alert]:visible').allInnerTexts()
 if(!errOk)assert.equal(error.join(''),'')
 return error.join('')
}
const exportOne=async(label,matcher=null)=>{
 let event
 if(matcher){
  await click('导出…')
  event=p.waitForEvent('download')
  await p.locator('dialog[open] button').filter({hasText:matcher}).first().click()
 }else{
  event=p.waitForEvent('download')
  await p.keyboard.press('Control+Shift+S')
 }
 const d=await event
 const dest=path.join(folder,label+'-'+d.suggestedFilename())
 await d.saveAs(dest)
 const json=JSON.parse(fs.readFileSync(dest,'utf8'))
 note(label,d.suggestedFilename(),fs.statSync(dest).size)
 return {json,dest,model:json.corigami}
}
const open=async()=>{
 await p.goto(root,{waitUntil:'domcontentloaded'})
 await p.locator('.workspace-tab:visible').filter({hasText:'基础形设计'}).click()
 await app.locator('.co-library-start').waitFor()
}
const draw=async()=>{
 await app.locator('.co-library-start').click()
 await sk.waitFor();await wait(260)
 await hit(sk,.5,.52)
 await p.keyboard.down('Shift')
 for(const [x,y] of [[.22,.25],[.8,.30],[.52,.84]]){await hit(sk,x,y);await wait(90)}
 await p.keyboard.up('Shift')
 assert.equal(await sk.locator('g[data-node]').count(),4)
}
const solve=async()=>{
 const t=Date.now()
 await click('生成基形')
 await finished()
 await canvas.waitFor({timeout:6000})
 note('solved',Date.now()-t,'ms',await co.locator('.co-foot').innerText())
}
const check=async()=>{
 await click('验证平折',co.locator('.co-bar'))
 await finished()
 note('check',(await co.locator('.co-inspection').innerText()).slice(0,220))
}
try{
 p.setDefaultTimeout(30000)
 p.on('pageerror',e=>err.push(e.message))
 p.on('console',e=>{if(['warning','error'].includes(e.type()))note('console',e.type(),e.text().slice(0,220))})
 p.on('requestfailed',e=>failed.push([e.url().slice(0,170),e.failure()?.errorText]))
 await p.route(/^https?:/,route=>{const link=new URL(route.request().url());requests.push(link.pathname);if(link.origin!==origin){err.push('external '+link.origin);return route.abort()}return route.continue()})

 await scenarios[scenario]()
 assert.deepEqual(err,[])
 note('errors',err,'network',failed.slice(0,3))
}catch(error){
 await shot('failure').catch(()=>{})
 console.error(error.message,error.stack?.slice(0,680),err)
 console.log((await p.locator('body').innerText().catch(()=>'' )).slice(-785))
 process.exitCode=1
}finally{
 file('test.json',{err,failed,log,requests})
 await browser.close()
 await new Promise(r=>server.httpServer.close(r))
}

async function walk(){
  await open();await shot('home')
  assert.equal(requests.filter(url=>url.includes('/corigami/runtime/')).length,0)
  await draw();await shot('draw')
  await solve();await shot('generated')
  const base=await exportOne('base')
  note('structure',base.model.solution.base.grid,base.model.solution.base.regions.map(q=>q.sticks))
  await check();await shot('checked')
  assert.equal(await co.locator('.co-flat-thumb').count(),1)
  await click('自动整形')
  await finished()
  await shot('pose');const pose=await exportOne('pose')
  assert(pose.model.solution.shaped)
  await co.locator('select[aria-label="整形部位"]').selectOption('s0_2')
  await shot('selected')
  await click('应用弯折')
  await finished()
  await shot('bent')
  const bent=await exportOne('bent')
  assert.notEqual(hash(pose.model.solution.shaped),hash(bent.model.solution.shaped))
  assert.equal(bent.model.operations.length,2)
  note('shaped',pose.model.solution.shaped.edges.length,bent.model.solution.shaped.edges.length)
  await click('保存设计')
  await wait(330)
  await click('设计文档')
  await shot('library')
  await click('立体骨架',app.locator('.design-library tbody'))
  await canvas.waitFor()
  await shot('reopen')
  const restored=await exportOne('restored')
  assert.deepEqual(restored.model,bent.model)
  await p.setViewportSize({width:1050,height:754})
  await wait();await shot('small')
}

async function edit(){
  await open();await draw()
  await click('生成基形')
  await co.locator('.co-loading').waitFor({state:'visible'})
  await click('停止计算');await wait(450)
  assert.equal(await canvas.count(),0);note('取消首次加载通过')
  await solve()
  await check()
  const before=await exportOne('basis')
  const m=before.model.solution.base
  const idx=m.edges.findIndex((e,i)=>['M','V'].includes(m.assignments[i]))
  const [p0,p1]=m.edges[idx].map(i=>m.xy[i]),el=app.locator('.co-paper-sheet')
  await hit(el,(p0[0]+p1[0])/2,(p0[1]+p1[1])/2);await wait()
  const angle=co.getByLabel('有符号折角',{exact:true})
  await angle.waitFor()
  await shot('choose')
  const a=Number(await angle.inputValue());assert.equal(a,m.angles[idx])
  await click(a<0?'谷折':'山折',co.locator('.co-paper-options').first())
  await finished()
  const good=await exportOne('good')
  assert.equal(good.model.manual.mesh.angles[idx],-a)
  assert.equal(Number(await angle.inputValue()),-a)
  await shot('manual')
  await angle.fill('59');await angle.press('Enter')
  const hint=await finished(true);note('手改不闭合提示',hint)
  assert(hint.includes('未闭合'))
  assert.equal(await canvas.count(),0)
  assert(await btn('送到折痕编辑').isDisabled())
  await shot('bad')
  const bad=await exportOne('bad')
  assert(!bad.model.manual.mesh&&bad.model.manual.issue)
  await click('撤销');await canvas.waitFor()
  const undo=await exportOne('undo')
  assert.deepEqual(undo.model.manual,good.model.manual)
  await click('重做');await wait()
  assert.equal(await canvas.count(),0)
  await click('撤去手改');await wait()
  assert.equal(await canvas.count(),1)
  const reset=await exportOne('reset')
  assert.deepEqual(reset.model.solution,before.model.solution)
  await click('保存设计');await wait(320)
  const full=await exportOne('flat',/二维折痕图/)
  assert.equal(full.json.edges_vertices.length,m.edges.length)
  const pose=await exportOne('space',/三维姿态/)
  assert(pose.json.file_frames[0].frame_inherit)
  await app.locator('input[aria-label="导入立体骨架或三维姿态"]').setInputFiles(pose.dest)
  await co.getByText('导入姿态',{exact:true}).first().waitFor()
  await shot('imported')
  await check()
  await click('送到折痕编辑')
  await wait(450)
  if(await p.locator('dialog[open]').count())await p.locator('dialog[open]').getByRole('button',{name:'继续切换',exact:true}).first().click()
  await p.locator('.fold-dock .fold-run:visible').waitFor()
  await shot('transfer')
}

async function seam(){
  await open()
  await draw()
  const set=(name)=>co.getByLabel(name,{exact:true})
  await set('骨架对象').selectOption('s0_3')
  const length=set('骨长（格）')
  await length.fill('5');await length.press('Enter');await wait()
  await solve()
  const base=await exportOne('base')
  note('seams',base.model.solution.seams)
  await click('纸瓣布局')
  await shot('layout')
  const handle=app.locator('g[data-seam-index]').first()
  await handle.waitFor({timeout:1300})
  const start=await point(handle.locator('rect.co-seam-grip'))
  const from=Number(await handle.getAttribute('aria-valuenow'))
  const min=Number(await handle.getAttribute('aria-valuemin'))
  const dir=from>min?-1:1,axis=await handle.getAttribute('data-axis')
  const rect=await co.locator('.co-paper-sheet').boundingBox(),step=rect.width/base.model.solution.base.grid
  const end=[...start];end[axis==='x'?0:1]+=dir*step
  await p.mouse.move(...start);await p.mouse.down();await p.mouse.move(...end,{steps:7})
  await wait()
  assert.equal(await handle.evaluate(e=>getComputedStyle(e).outlineStyle),'none')
  await p.screenshot({path:path.join(folder,'drag.png')})
  await p.mouse.up();await finished();await shot('moved')
  const moved=await exportOne('moved')
  assert.equal(moved.model.solution.moves.length,1)
  assert.notEqual(hash(moved.model.solution.base),hash(base.model.solution.base))
  await click('撤销');await wait()
  const undo=await exportOne('undo')
  assert.deepEqual(undo.model.solution,base.model.solution)
  await click('重做')
  await wait();const redo=await exportOne('redo')
  assert.deepEqual(redo.model.solution,moved.model.solution)
  await click('保存设计');await wait(320)
  await click('设计文档')
  await click('立体骨架',app.locator('.design-library tbody'))
  await canvas.waitFor()
  const after=await exportOne('reopened')
  assert.deepEqual(after.model,moved.model)
  await click('重置布局')
  await finished()
  const restored=await exportOne('reset')
  assert.deepEqual(restored.model.solution.base,base.model.solution.base)
}

async function live(){
  await open();await draw();await solve()
  const el=name=>app.getByLabel(name,{exact:true})
  const input=async(label,text)=>{const e=el(label);await e.fill(String(text));await e.press('Enter');await wait(90)}
  const editTab=async name=>click(name,co.locator('.co-tabs'))
  const idle=async ()=>{await co.locator('.co-stale').first().waitFor({state:'hidden',timeout:15000});await finished()}
  const start=await exportOne('start')
  await editTab('骨架')
  await el('骨架对象').selectOption('s0_3')
  await input('骨长（格）',5)
  assert(await btn('送到折痕编辑').isDisabled())
  await shot('stale')
  await idle()
  const updated=await exportOne('live')
  assert.equal(updated.json.model.design.tree.edges.find(q=>q.n2===3).length,5)
  assert.notDeepEqual(updated.model.solution.base,start.model.solution.base)
  await click('撤销')
  const undo=await exportOne('undo')
  assert.deepEqual(undo.json,start.json)
  await click('重做');await wait()
  const redo=await exportOne('redo')
  assert.deepEqual(redo.json,updated.json)
  await editTab('骨架')
  await shot('replayed')
  await el('联动重算').uncheck()
  await el('骨架对象').selectOption('s0_3')
  await input('骨长（格）',4)
  await wait(925)
  assert.equal(await co.locator('.co-stale').count(),2)
  await solve()
  const manual=await exportOne('manual')
  assert.equal(manual.json.model.design.tree.edges.find(q=>q.n2===3).length,4)
  await editTab('骨架');await input('纸宽',1000001)
  assert.equal(await el('纸宽').getAttribute('aria-invalid'),'true')
  assert.equal(await canvas.count(),1)
  await input('纸宽',240)
  const next=await exportOne('mm')
  assert.equal(next.model.paperWidth,240)
  await p.setViewportSize({width:1050,height:755});await wait(300);await shot('tablet')
  await p.setViewportSize({width:790,height:710});await wait(300);await shot('small')
  await p.setViewportSize({width:670,height:844});await wait(300);await shot('portrait')
}

async function history(){
  await open();await shot('start')
  await draw()
  await co.locator('select[aria-label="布局策略"]').selectOption('stack')
  await solve()
  const select=co.locator('select[aria-label="整形部位"]')
  await select.selectOption('s0_2')
  await click('应用弯折')
  await finished()
  const bend=await exportOne('bend')
  note('bent',bend.model.operations,bend.model.solution.shaped.edges.length)
  await click('弯折')
  await click('应用弯折')
  const denied=await finished(true)
  if(denied){
  note('不可用时保持',denied)
  await click('关闭计算提示')
  const after=await exportOne('kept')
  assert.deepEqual(after.json,bend.json)
  }else{await click('撤销');await wait()}
  await select.selectOption('s0_2')
  await click('压褶')
  await click('应用压褶')
  await finished();await shot('stack')
  const both=await exportOne('both')
  note('both',both.model.operations,both.model.solution.shaped.edges.length)
  assert.equal(both.model.operations.length,2)
  await click('上移第 2 步')
  await finished();await shot('reorder')
  const reordered=await exportOne('reordered')
  assert.notDeepEqual(reordered.model.solution.shaped,both.model.solution.shaped)
  assert.equal(reordered.model.operations[1].kind,'bend')
  await co.getByLabel('启用第 1 步').click()
  await finished()
  const toggled=await exportOne('toggled')
  assert.deepEqual(toggled.model.solution.shaped,bend.model.solution.shaped)
  await click('删除第 1 步')
  await finished()
  const removed=await exportOne('removed')
  assert.equal(removed.model.operations.length,1)
  await click('编辑第 1 步弯折')
  await co.locator('.co-recipe input[aria-label=角度]').fill('55')
  await click('更新第 1 步')
  await finished()
  const changed=await exportOne('changed')
  assert.notDeepEqual(changed.model.solution.shaped,bend.model.solution.shaped)
  await click('还原基形');await finished()
  const restored=await exportOne('restored')
  assert.equal(restored.model.solution.shaped,undefined)
  assert.equal(restored.model.operations.length,1)
  assert(!restored.model.operations[0].enabled)
  await shot('stack-disabled')
  await click('撤销');await wait()
  const undo=await exportOne('undo')
  assert.deepEqual(undo.model,changed.model)
}

async function reopen(){
  await open()
  await click('创意骨架')
  const dialog=p.locator('dialog[open]').last()
  await dialog.getByLabel('描述想法').fill('小猫，尾巴长 5 格')
  const aiStatus=await p.evaluate(async()=>{
  try{return await window.LanguageModel?.availability?.({expectedInputs:[{type:'text',languages:['en','zh']}],expectedOutputs:[{type:'text',languages:['en']}]})??'not supported'}
  catch(e){return 'unavailable '+e.message}
  })
  note('本机模型',aiStatus)
  await btn('本机规则预览',dialog).click()
  await wait(230);await shot('words')
  await btn('新建骨架副本',dialog).click()
  await sk.waitFor();await wait()
  await solve();await click('自动整形');await finished()
  const before=await exportOne('example')
  await click('保存设计');await wait(370)
  const name=before.json.name
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('.workspace-tab:visible').filter({hasText:'基础形设计'}).click()
  await app.locator('.design-library tbody tr').first().waitFor()
  await click(name,app.locator('.design-library tbody'))
  await canvas.waitFor()
  const recovered=await exportOne('after-reload')
  assert.deepEqual(recovered.json,before.json)
  await click('设计文档')
  await app.locator('.co-library-start').click()
  await sk.waitFor()
  await hit(sk);await hit(sk,.8,.76);await wait()
  await click('撤销')
  await click('保存设计')
  await click('设计文档')
  await click('立体骨架',app.locator('.design-library tbody'))
  await sk.waitFor()
  await hit(sk);await hit(sk,.22,.76)
  await wait()
  note('new ids',await sk.locator('[data-node]').evaluateAll(g=>g.map(n=>n.dataset.node)))
  assert.equal(await sk.locator('[data-node="1"]').count(),0)
  assert.equal(await sk.locator('[data-node="2"]').count(),1)
  await click('设计文档')
  const chooser=p.waitForEvent('filechooser')
  await click('打开设计');await (await chooser).setFiles(before.dest)
  await canvas.waitFor()
  const disk=await exportOne('from-file')
  assert.deepEqual(before.json,disk.json)
  await shot('after-file')
  await click('验证平折',co.locator('.co-bar'));await finished()
  await co.locator('.co-flat-thumb').waitFor()
  await shot('valid')
}

async function drag(){
  await open()
  await draw()
  await solve()
  const target=co.locator('select[aria-label="整形部位"]')
  await target.selectOption('s0_2')
  const init=await exportOne('before-drag')
  await click('拖动弯折')
  const [x,y]=await point(canvas)
  await p.mouse.move(x,y);await p.mouse.down()
  await p.mouse.move(x+28,y-9,{steps:5});await p.keyboard.press('Escape');await p.mouse.up();await wait()
  assert.equal(await co.locator('.co-recipe ol li').count(),0)
  if(await btn('拖动弯折').getAttribute('aria-pressed')!=='true')await click('拖动弯折')
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+45,y-30,{steps:9});await wait()
  await p.screenshot({path:path.join(folder,'bending.png')})
  await p.mouse.up()
  await finished()
  await shot('result')
  const bent=await exportOne('after-drag')
  assert.equal(bent.model.operations.length,1)
  const op=bent.model.operations[0]
  assert.equal(op.target,'s0_2')
  assert.equal(op.angle,45)
  assert.equal(op.at,.4)
  assert.deepEqual(bent.model.solution.base,init.model.solution.base)
  assert.notDeepEqual(bent.model.solution.shaped.angles,init.model.solution.base.angles)
  assert.notDeepEqual(bent.model.solution.shaped.xyz,init.model.solution.base.xyz)
  await click('撤销');await wait()
  const undo=await exportOne('restored')
  assert.deepEqual(undo.model,init.model)
  await click('重做');await wait()
  const redo=await exportOne('redo')
  assert.deepEqual(redo.model,bent.model)
  note('drag',op,bent.model.solution.shaped.edges.length)
}

// Keep the pointer in place for gesture evidence. The ordinary screenshot
// helper moves it to the corner, which would change the pending calculation.
async function captureTrial(label){
  const state=app.locator('.co-studio:is([data-preview="ready"],[data-preview="error"])')
  await app.locator('.co-studio[data-preview]').waitFor()
  await state.waitFor({timeout:0})
  const status=await co.getAttribute('data-preview')
  const foot=await co.locator('.co-foot').innerText()
  note(label,status,foot)
  assert.equal(status,'ready',await co.innerText())
  assert.match(foot,/试算/)
  assert.equal(await cp.getAttribute('data-preview'),'true')
  assert.equal(await canvas.getAttribute('data-preview'),'true')
  assert(await btn('送到折痕编辑').isDisabled())
  assert(await btn('导出…').isDisabled())
  assert.equal(await cp.locator('path.co-paper-reference').count(),1)
  await p.screenshot({path:path.join(folder,label+'.png')})
  file(label+'.txt',await app.innerText())
  return drawingState()
}

async function drawingState(){
  // Read the rendered SVG paths and pixels, excluding selection overlays.
  // A label change alone cannot satisfy a geometry assertion.
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const paths=selector=>cp.locator(selector).evaluateAll(els=>els.map(el=>el.getAttribute('d')))
  const view={
    folds:hash(await paths('path[data-fold]')),
    layout:hash(await paths('path[data-region]')),
    form:hash(await canvas.evaluate(el=>el.toDataURL())),
  }
  note('三联视图',view)
  return view
}

async function committed(label){
  await p.waitForFunction(()=>{
    const studio=document.querySelector('.design-workspace:not([hidden]) .co-studio')
    return studio&&(studio.querySelector('.co-message.is-issue')||
      !['working','ready','error'].includes(studio.dataset.preview)&&
      !studio.querySelector('.co-stale,.co-loading')&&
      studio.querySelector('.co-form canvas')&&!studio.querySelector('[data-preview="true"]'))
  },null,{timeout:0})
  assert.deepEqual(await app.locator('[role=alert]:visible').allInnerTexts(),[])
  const result=await exportOne(label)
  const toast=p.locator('button[aria-label="关闭操作提示"]:visible')
  if(await toast.count())await toast.click()
  await p.locator('.toast').waitFor({state:'hidden'})
  return result.json
}

async function savedAgain(label,expected){
  await click('保存设计')
  await app.locator('.design-toolbar').getByText('已保存',{exact:true}).waitFor()
  await click('关闭设计 '+expected.name)
  await click(expected.name,app.locator('.design-library tbody'))
  await canvas.waitFor()
  assert.deepEqual(await committed(label+'-reopened'),expected)
  await shot(label+'-reopened')
}

async function tuning(){
  await open();await draw();await solve()
  const original=await committed('default')
  const panel=co.locator('.co-advanced')
  const options=panel.locator('.co-opt-row[data-option]')
  const show=async()=>{
    if(!await panel.isVisible())await click('高级选项',co.locator('.co-bar'))
    await panel.waitFor()
  }
  await show()
  const all=[]
  for(const group of ['任务','紧凑布局','求解','整形']){
    await click(group,panel.getByRole('group',{name:'高级选项分类'}))
    await options.first().waitFor()
    const keys=await options.evaluateAll(rows=>rows.map(row=>({
      key:row.dataset.option,
      visible:row.getClientRects().length>0&&!!row.querySelector('input,select')?.getClientRects().length,
      label:row.querySelector('strong')?.textContent
    })))
    assert(keys.length&&keys.every(k=>k.visible&&k.label))
    all.push(...keys.map(k=>k.key))
    note(group,keys.length)
    await shot('advanced-'+group)
  }
  file('options.json',all)
  assert.equal(all.length,63)
  assert.equal(new Set(all).size,63)
  const search=panel.getByLabel('搜索高级选项')
  const key='task.extra_grid_size'
  await search.fill(key)
  assert.equal(await options.count(),1)
  const row=panel.locator('[data-option="'+key+'"]')
  const extra=row.getByLabel('额外网格数',{exact:true})
  assert.equal(await extra.inputValue(),'0')
  const range=row.getByLabel('额外网格数滑块',{exact:true})
  const before=await drawingState()
  await range.focus()
  await p.keyboard.down('ArrowRight')
  await p.keyboard.press('Escape')
  await p.keyboard.up('ArrowRight')
  assert.equal(await range.inputValue(),'0')
  assert.deepEqual(await committed('cancel-extra'),original)
  await range.focus()
  await p.keyboard.down('ArrowRight')
  const trial=await captureTrial('advanced-trial')
  assert.notEqual(trial.folds,before.folds)
  assert.notEqual(trial.form,before.form)
  assert.equal(await extra.inputValue(),'1')
  await p.keyboard.up('ArrowRight')
  const enlarged=await committed('extra')
  assert.equal((await drawingState()).folds,trial.folds)
  assert.equal(enlarged.corigami.options[key],1)
  assert.deepEqual(enlarged.model.design.tree,original.model.design.tree)
  const a=original.corigami.solution.base,b=enlarged.corigami.solution.base
  assert(b.grid>a.grid)
  assert.notDeepEqual(b.edges,a.edges)
  assert(b.faces.length>1&&b.angles.some(angle=>angle!==0))
  assert.notEqual(original.corigami.solution.sourceKey,enlarged.corigami.solution.sourceKey)
  note('额外网格',a.grid,b.grid)
  await shot('advanced-result')
  await click('撤销')
  assert.deepEqual(await committed('undo-extra'),original)
  await click('重做')
  assert.deepEqual(await committed('redo-extra'),enlarged)
  await savedAgain('advanced',enlarged)
  await show()
  await panel.getByLabel('只看改动').check()
  assert.equal(await options.count(),1)
  assert.equal(await extra.inputValue(),'1')
  await click('全部重置',panel)
  const reset=await committed('reset')
  assert.deepEqual(reset.corigami.options??{},{})
  assert.deepEqual(reset.corigami.solution.base,a)
  await shot('advanced-reset')
}

async function realtime(){
  await open();await draw();await solve()
  const baseline=await committed('baseline')
  const select=co.getByLabel('整形部位',{exact:true})
  const applyBranch=async()=>{
    await click('整形',co.locator('.co-tabs'))
    await select.selectOption('s0_2')
  }
  const down=async([x,y])=>{await p.mouse.move(x,y);await p.mouse.down()}
  const undo=async(label,expected)=>{
    await click('撤销')
    assert.deepEqual(await committed(label+'-undo'),expected)
  }
  const cancel=async(label)=>{
    await p.keyboard.press('Escape')
    await p.mouse.up()
    assert.deepEqual(await committed(label+'-cancel'),baseline)
    assert.equal(await co.locator('.co-recipe li').count(),0)
  }
  await applyBranch()
  const before=await drawingState()
  const [x,y]=await point(canvas)
  const bend=async()=>{
    if(await btn('拖动弯折').getAttribute('aria-pressed')!=='true')await click('拖动弯折')
    await down([x,y])
    await p.mouse.move(x+28,y-9,{steps:6})
    await p.mouse.move(x+45,y-30,{steps:9})
  }
  await bend()
  const first=await captureTrial('cancel-bend')
  assert.notEqual(first.folds,before.folds)
  assert.notEqual(first.form,before.form)
  await cancel('bend')
  await applyBranch();await bend()
  const last=await captureTrial('bend')
  assert.equal(last.folds,first.folds)
  assert.equal(await co.locator('.co-recipe li').count(),0)
  await p.mouse.up()
  const bent=await committed('bend')
  assert.equal(bent.corigami.operations.length,1)
  const op=bent.corigami.operations[0]
  assert.deepEqual([op.target,op.angle,op.at],['s0_2',45,.4])
  assert.equal((await drawingState()).folds,last.folds)
  assert.deepEqual(bent.corigami.solution.base,baseline.corigami.solution.base)
  await undo('bend',baseline)

  // A held key emits many slider updates. Only keyup should accept a step.
  await applyBranch()
  const slider=co.getByLabel('角度滑块',{exact:true})
  await slider.focus()
  for(let i=0;i<10;i++)await p.keyboard.down('ArrowRight')
  assert.equal(await slider.inputValue(),'55')
  const side=await captureTrial('recipe')
  assert.notEqual(side.folds,before.folds)
  assert.notEqual(side.form,before.form)
  assert.equal(await co.locator('.co-recipe li').count(),0)
  await p.keyboard.up('ArrowRight')
  const recipe=await committed('recipe')
  assert.equal(recipe.corigami.operations.length,1)
  assert.equal(recipe.corigami.operations[0].angle,55)
  assert.equal((await drawingState()).folds,side.folds)
  // Moving the same slider again must edit the accepted operation instead of
  // appending another bend to the already folded paper.
  await slider.focus()
  for(let i=0;i<10;i++)await p.keyboard.down('ArrowLeft')
  assert.equal(await slider.inputValue(),'45')
  const adjusted=await captureTrial('recipe-adjust')
  assert.notEqual(adjusted.folds,side.folds)
  await p.keyboard.up('ArrowLeft')
  const changed=await committed('recipe-adjust')
  assert.equal(changed.corigami.operations.length,1)
  assert.equal(changed.corigami.operations[0].angle,45)
  assert.equal(changed.corigami.operations[0].id,recipe.corigami.operations[0].id)
  assert.equal((await drawingState()).folds,adjusted.folds)
  await undo('recipe-adjust',recipe)
  await undo('recipe',baseline)

  // Move the third branch from 3 to 5 grid units, then adjust one actual
  // crease-pattern seam. Derive the drag distance from the visible paper.
  await click('骨架',co.locator('.co-tabs'))
  await co.getByLabel('骨架对象',{exact:true}).selectOption('s0_3')
  const length=co.getByLabel('骨长（格）滑块',{exact:true})
  await length.scrollIntoViewIfNeeded()
  const box=await length.boundingBox()
  const min=Number(await length.getAttribute('min')),max=Number(await length.getAttribute('max'))
  const track=n=>[box.x+6+(box.width-12)*(n-min)/(max-min),box.y+box.height/2]
  await down(track(3))
  await p.mouse.move(...track(5),{steps:10})
  assert.equal(await length.inputValue(),'5')
  const tree=await captureTrial('branch')
  assert.notEqual(tree.folds,before.folds)
  assert.notEqual(tree.form,before.form)
  await p.mouse.up()
  const longer=await committed('longer')
  assert.equal(longer.model.design.tree.edges.find(e=>e.n2===3).length,5)
  assert.equal((await drawingState()).folds,tree.folds)
  await undo('branch',baseline)
  await click('重做')
  assert.deepEqual(await committed('longer-redo'),longer)
  await click('纸瓣布局')
  const handle=co.locator('g[data-seam-index]').first()
  await handle.waitFor()
  const initial=await drawingState()
  const start=await point(handle.locator('rect.co-seam-grip')),end=[...start]
  const from=Number(await handle.getAttribute('aria-valuenow'))
  const delta=from>Number(await handle.getAttribute('aria-valuemin'))?-1:1
  const sheet=await co.locator('.co-paper-sheet').boundingBox()
  end[await handle.getAttribute('data-axis')==='x'?0:1]+=delta*sheet.width/longer.corigami.solution.base.grid
  await down(start)
  await p.mouse.move(...end,{steps:10})
  await captureTrial('seam-cancel')
  await p.keyboard.press('Escape')
  await p.mouse.up()
  assert.deepEqual(await committed('seam-cancel'),longer)
  assert.equal(Number(await handle.getAttribute('aria-valuenow')),from)
  await down(start)
  await p.mouse.move(...end,{steps:10})
  const seam=await captureTrial('seam')
  assert.notEqual(seam.layout,initial.layout)
  assert.notEqual(seam.form,initial.form)
  assert.equal(Number(await handle.getAttribute('aria-valuenow')),from+delta)
  assert.match(await co.locator('.co-paper-fields').innerText(),/试算/)
  await p.mouse.up()
  const moved=await committed('seam')
  assert.equal(moved.corigami.solution.moves.length,1)
  assert.equal(moved.corigami.solution.moves[0].delta,delta)
  assert.notDeepEqual(moved.corigami.solution.base,longer.corigami.solution.base)
  await undo('seam',longer)
  await click('重做')
  assert.deepEqual(await committed('seam-redo'),moved)
  await savedAgain('realtime',moved)
}

// Recover elevations independently from folded vertices. The unshaped base
// is planar, so the signed distance from the zero line determines its level.
function measureRegion({base,contours},region){
  const {grid,xyz,faces,faceRegions,edges,assignments}=base
  const vec=(a,b)=>a.map((x,i)=>x-b[i])
  const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0)
  const unit=a=>a.map(x=>x/Math.hypot(...a))
  const [u,v]=contours.find(([, ,h])=>h===0)
  const [w]=contours.find(([, ,h])=>h===1)
  const axis=unit(vec(xyz[v],xyz[u]))
  const side=vec(xyz[w],xyz[u])
  const normal=unit(vec(side,axis.map(x=>x*dot(axis,side))))
  const elevation=xyz.map(point=>grid*dot(vec(point,xyz[u]),normal))
  for(const [a,b,h] of contours){
    const i=edges.findIndex(([m,n])=>m===a&&n===b||m===b&&n===a)
    assert(i>=0&&['M','V'].includes(assignments[i]))
    assert(Math.abs(elevation[a]-h)<1e-8&&Math.abs(elevation[b]-h)<1e-8)
  }
  const ids=faces.flatMap((f,i)=>faceRegions[i]===region?f:[])
  assert(ids.length>0)
  const levels=ids.map(i=>elevation[i])
  return Math.max(...levels)-Math.min(...levels)
}

async function material(){
  await open();await draw()
  const field=name=>co.getByLabel(name,{exact:true})
  const put=async(name,value)=>{
    const input=field(name)
    await input.fill(String(value));await input.press('Enter')
  }
  // The drawing sets connectivity. Enter the audit fixture's exact coordinates
  // through the property panel, independent of screen size and pointer rounding.
  const points=[[0,0],[0,-9],[-12,7],[12,7]]
  for(const [i,[x,y]] of points.entries()){
    await field('骨架对象').selectOption('#'+i)
    await put('X',x);await put('Y',y)
  }
  await put('纸宽',180)
  await click('适配',co.locator('.co-skeleton'))
  await solve()
  const tabs=co.locator('.co-tabs')
  const section=co.locator('.co-material')
  const levels=section.getByRole('group',{name:'突出等高线'})
  const contour=cp.locator('path.co-contour')
  const inspect=async(doc,label,width,span,rect)=>{
    const {base,contours}=doc.corigami.solution
    const {regions,grid}=base
    const id=regions.findIndex(r=>r.sticks.includes('s0_3'))
    assert(id>=0)
    assert.deepEqual(regions[id].rects,[rect])
    assert.equal(regions[id].kind,'flap')
    assert.equal(regions.filter(r=>r.kind==='flap').length,3)
    const actual=measureRegion(doc.corigami.solution,id)
    assert(Math.abs(actual-span)<1e-8)
    await click('配纸',tabs)
    const region=field('配纸区域')
    await region.selectOption(String(id))
    assert.equal(await sk.locator('g[data-stick="s0_3"]').getAttribute('data-selected'),'true')
    assert.equal(await cp.locator('path[data-region="'+id+'"]').getAttribute('data-marked'),'true')
    assert.match(await section.locator('.co-material-summary').innerText(),/3 个末端 · 3 个纸瓣/)
    const facts=await section.locator('dt').evaluateAll(rows=>Object.fromEntries(rows.map(dt=>[dt.textContent,dt.nextElementSibling.textContent])))
    assert.equal(facts['请求枝宽'],width+' 格')
    assert.equal(facts['名义枝长'],'3 格 · '+(3*180/grid)+' mm')
    assert.equal(facts['布局占纸'],rect[2]*rect[3]+' 格²')
    assert.equal(facts['基形横跨'],span+' 格 · '+(span*180/grid)+' mm')
    assert.equal(await section.locator('.co-width-note').count(),Number(width>span))
    note(label,grid,base.faces.length,id,actual,facts)
    await shot(label+'-allocation')
    for(const h of span===2?[0,1,-1]:[0,1]){
      const button=btn(h+' 格',levels)
      await button.click()
      assert.equal(await button.getAttribute('aria-pressed'),'true')
      assert.equal(await cp.getAttribute('aria-label'),'二维折痕编辑')
      const path=await contour.getAttribute('d')
      const pair=(a,b)=>[a,b].map(p=>p.map(c=>Math.round(c*grid*1e8)/1e8).join(',')).sort().join('/')
      const actual=path.split('M').slice(1).map(segment=>pair(...segment.split('L').map(s=>s.split(',').map(Number)))).sort()
      const expected=contours.filter(([,,height])=>height===h).map(([a,b])=>pair(base.xy[a],base.xy[b])).sort()
      assert(expected.length>0)
      assert.deepEqual(actual,expected)
      if(h===-1)assert.deepEqual(actual,['7,7/9,7','9,5/9,7'])
      note(label,'高程',h,actual)
      await shot(label+'-level-'+h)
    }
    await click('关闭',levels)
    assert.equal(await contour.count(),0)
    assert.equal(await cp.getAttribute('aria-label'),'纸瓣与河道布局')
    assert.equal(await region.inputValue(),String(id))
  }
  const plain=await committed('plain')
  assert.deepEqual(plain.model.design.tree.nodes.map(n=>[n.x,n.y]),points)
  assert.deepEqual(plain.model.design.tree.edges.map(e=>e.length),[3,3,3])
  assert.equal(plain.corigami.solution.base.grid,6)
  await inspect(plain,'plain',1,1,[3,3,3,3])
  await savedAgain('plain',plain)

  await click('骨架',tabs)
  await field('骨架对象').selectOption('s0_3')
  await put('枝宽（格）',2)
  const wide=await committed('wide')
  assert.equal(wide.corigami.width.s0_3,2)
  assert.deepEqual(wide.corigami.solution.base,plain.corigami.solution.base)
  await inspect(wide,'wide',2,1,[3,3,3,3])
  await click('高级选项',co.locator('.co-bar'))
  await field('搜索高级选项').fill('packing.use_level_shifter')
  // The checkbox is controlled by the last accepted solution, even while
  // the pending layout runs. Inspect its state after the calculation.
  const shifter=field('启用层移结构')
  assert(!await shifter.isChecked())
  await shifter.click()
  const shifted=await committed('shifted')
  assert(await shifter.isChecked())
  assert.equal(shifted.corigami.options['packing.use_level_shifter'],true)
  const {base}=shifted.corigami.solution
  assert.equal(base.grid,10)
  assert.equal(base.faces.length,46)
  const reserve=base.regions.findIndex(r=>r.kind==='reserved')
  assert.deepEqual(base.regions[reserve],{kind:'reserved',sticks:[],rects:[[5,3,5,2],[5,5,2,5]]})
  await click('关闭高级选项')
  await inspect(shifted,'shifted',2,2,[7,5,3,5])
  await field('配纸区域').selectOption(String(reserve))
  assert.match(await section.innerText(),/20 格²/)
  assert.equal(await sk.locator('g[data-stick][data-selected=true]').count(),0)
  await shot('reserve')
  await savedAgain('shifted',shifted)
  await inspect(shifted,'restored',2,2,[7,5,3,5])
  await click('-1 格',levels)
  await click('纸瓣布局')
  assert.equal(await contour.count(),0)
  assert.equal(await btn('关闭',levels).getAttribute('aria-pressed'),'true')
}

async function retarget(){
 await open(); await draw(); await solve();
 const select=co.getByLabel('整形部位',{exact:true}),angle=co.getByLabel('角度',{exact:true}),field=co.locator('.co-recipe');
 const footer=co.locator('.co-foot'),stick=sk.locator('[data-stick][data-selected="true"]');
 await select.selectOption('s0_2'); await click('应用弯折'); await finished();
 await click('编辑第 1 步弯折');
 await select.selectOption('s0_1'); await angle.fill('54'); await app.locator('.co-studio[data-preview=ready]').waitFor()
 note('before',await footer.innerText(),await select.inputValue());
 await angle.press('Escape'); await wait();
 const after={footer:await footer.innerText(),selection:await select.inputValue(),stick:await stick.getAttribute('data-stick'),angle:await angle.inputValue()};
 note('after escape',after);await shot('escape');
 await angle.fill('61'); await angle.press('Enter'); await finished();
 const saved=await exportOne('escaped-target');
 note('after submit',saved.model.operations);
 await co.getByLabel('启用第 1 步').uncheck(); await finished();
 await click('编辑第 1 步弯折');
 await co.evaluate(el=>{
   window.seenTrials=0;
   const observer=window.trialObserver=new MutationObserver(records=>window.seenTrials+=records.length);
   observer.observe(el,{attributes:true,attributeFilter:['data-preview']});
 });
 await angle.fill('39'); await wait(700);
 const muted={footer:await footer.innerText(),hint:await field.locator('.co-recipe-tip[aria-live]').innerText(),previewCount:await co.evaluate(()=>{window.trialObserver.disconnect();return window.seenTrials})};
 note('muted',muted); await shot('muted');
 await angle.press('Enter'); await finished();
 const dormant=await exportOne('dormant');
 await click('编辑第 1 步弯折');
 await click('收窄',field.locator('.co-recipe-tools'));await shot('change-kind');
 const label=await field.locator('.co-recipe-apply').innerText();
 await field.locator('.co-recipe-apply').click();await finished();
 const changed=await exportOne('kind-switch');
 note('changed',label,changed.model.operations);
 await click('撤销');await finished();
 const restored=await exportOne('kind-undo');
 note('restored',restored.model.operations);
 assert.equal(after.stick,'s0_1');
 assert.equal(after.selection,after.stick);
 assert.ok(after.footer.includes(after.stick));assert.equal(after.angle,'45');
 assert.equal(saved.model.operations[0].target,after.stick);
 assert.equal(saved.model.operations[0].angle,61);
 assert.equal(muted.previewCount,0);
 assert.ok(muted.hint.includes('停用'));
 assert.ok(!muted.footer.includes('试算'));
 assert.equal(dormant.model.operations[0].angle,39);
 assert.equal(dormant.model.operations[0].enabled,false);
 assert.ok(label.includes('更新第 1 步'));
 assert.deepEqual(changed.model.operations,[{...dormant.model.operations[0],kind:'narrow',at:0,angle:45}]);
 assert.deepEqual(restored.model.operations,dormant.model.operations);
}

async function invalidManual(){
  await open();await draw();await solve()
  const tabs=co.locator('.co-tabs')
  await click('配纸',tabs)
  const levels=co.locator('.co-levels button'),highlight=cp.locator('.co-contour')
  await levels.nth(1).click()
  assert.equal(await highlight.count(),1)
  await cp.focus()
  const selected=co.locator('.co-paper-selection + path')
  for(let i=0;i<24;i++){
    await p.keyboard.press('PageDown')
    if(await selected.count()&&await selected.getAttribute('data-fold')!=='B')break
  }
  assert.notEqual(await selected.getAttribute('data-fold'),'B')
  await p.keyboard.press('Delete');await finished(true)
  const original=await exportOne('invalid-manual')
  assert.ok(original.model.manual.issue)
  assert.equal(await co.locator('.co-material').count(),0)
  assert.equal(await highlight.count(),0)
  assert.equal(await canvas.count(),0)
  await click('高级选项',co.locator('.co-bar'))
  const panel=co.locator('.co-advanced')
  await panel.getByLabel('搜索高级选项').fill('task.extra_grid_size')
  const range=panel.getByLabel('额外网格数滑块',{exact:true})
  await range.focus();await p.keyboard.down('ArrowRight')
  await app.locator('.co-studio[data-preview=ready]').waitFor()
  assert.equal(await cp.getAttribute('data-preview'),'true')
  assert.equal(await canvas.getAttribute('data-preview'),'true')
  await shot('manual-replacement-preview')
  await p.keyboard.up('ArrowRight')
  await click('取消',p.locator('dialog[open]'));await wait()
  assert.equal(await canvas.count(),0)
  assert.deepEqual((await exportOne('manual-preserved')).json,original.json)
  await click('关闭高级选项');await click('撤销');await wait()
  await click('配纸',tabs);await levels.nth(1).click()
  await click('自动整形');await finished()
  assert.equal(await co.locator('.co-material').count(),0)
  assert.equal(await highlight.count(),0)
}


