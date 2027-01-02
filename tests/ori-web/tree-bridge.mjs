// ORI_PLAYWRIGHT points to Playwright. Run against a static web build:
// node tests/ori-web/tree-bridge.mjs [web-dist] [all|example|draw|stop|pack|stack|advanced|manual]
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {preview} from 'vite'

const root=path.resolve(import.meta.dirname,'../..')
const dist=path.resolve(root,process.argv[2]||process.env.ORI_WEB_DIST||'build/web')
const cases=['example','draw','stop','pack','stack','advanced','manual'],which=process.argv[3]||'all'
assert(which==='all'||cases.includes(which))
assert(fs.existsSync(path.join(dist,'index.html')),'请传入网页构建目录')
const output=path.resolve(root,process.env.ORI_TREE_BRIDGE_QA||'.runtime/tree-bridge-qa')
fs.mkdirSync(output,{recursive:true})
const folder=fs.mkdtempSync(path.join(output,'tree-'+which+'-'))
console.log('验证记录',folder)
process.env.TEMP=process.env.TMP=process.env.TMPDIR=folder
const {chromium}=createRequire(import.meta.url)(process.env.ORI_PLAYWRIGHT||process.env.PW||'playwright')
const server=await preview({configFile:false,root,mode:'web',base:'/origami-workbench/',build:{outDir:dist},
  preview:{host:'127.0.0.1',port:0},logLevel:'error'})
const url=server.resolvedUrls.local[0]
const report={url,dist,cases:{}}
const wasm=/\/zhezhi_design_wasm_bg[^/]*\.wasm$/
let browser
try{
  browser=await chromium.launch({channel:'msedge',headless:true})
  report.browser=browser.version()
  for(const name of which==='all'?cases:[which]){
    const context=await browser.newContext({locale:'zh-CN',viewport:{width:1500,height:960},acceptDownloads:true,serviceWorkers:'block'})
    const p=await context.newPage()
    p.setDefaultTimeout(20000)
    const log=report.cases[name]={workers:[],requests:[],errors:[],downloads:[]}
    const shot=async label=>{
      const file=path.join(folder,name+'-'+label)
      await p.screenshot({path:file+'.png'})
      fs.writeFileSync(file+'.txt',await p.locator('body').innerText())
    }
    try{
      p.on('worker',w=>log.workers.push(w.url()))
      p.on('pageerror',e=>log.errors.push(e.message))
      context.on('response',r=>{if(r.status()>=400)log.errors.push(r.status()+' '+r.url())})
      await context.routeWebSocket(/.*/,ws=>{log.errors.push(ws.url());return ws.close()})
      await context.route(/^https?:/,route=>{
        const r=route.request()
        if(!r.url().startsWith(url)||r.url().includes('/api/')||r.method()!=='GET'||r.postDataBuffer()){
          log.errors.push(r.method()+' '+r.url())
          return route.abort()
        }
        log.requests.push(new URL(r.url()).pathname)
        return route.continue()
      })
      await p.addInitScript(observe)
      await p.goto(url,{waitUntil:'domcontentloaded'})
      await run(p,name,log,shot)
      assert.deepEqual(log.errors,[])
      log.ok=true
      console.log(name,'通过',log.result)
    }catch(error){
      log.failure=String(error.stack||error)
      console.error(name,log.failure.slice(0,1100))
      await shot('failed').catch(()=>{})
      process.exitCode=1
    }finally{
      log.jobs=await p.evaluate(()=>window.bridgeJobs).catch(()=>null)
      await context.close()
      fs.writeFileSync(path.join(folder,'report.json'),JSON.stringify(report,null,2))
    }
  }
}finally{
  await browser?.close()
  await server.close()
}

// Observe messages and cancellation without replacing a kernel, response or payload.
function observe(){
  const jobs=window.bridgeJobs=[]
  let sequence=0
  window.Worker=class extends Worker{
    constructor(url,opts){
      super(url,opts)
      const kind=/designKernel\.worker/.test(url)?'design':/corigami\/worker\.js/.test(url)?'corigami':null
      if(!kind)return
      const worker=++sequence,send=this.postMessage.bind(this),end=this.terminate.bind(this)
      let job
      this.postMessage=(msg,...rest)=>{
        const {action,strategy}=msg.input
        job={kind,worker,id:msg.id,native:!!msg.native,action,strategy,start:performance.now(),replies:0}
        jobs.push(job)
        return send(msg,...rest)
      }
      this.addEventListener('message',({data})=>{
        if(data.id!==job?.id||data.type==='progress')return
        const r=data.result
        Object.assign(job,{replies:job.replies+1,ok:kind==='design'?data.ok:data.type==='result',
          message:data.message,ms:performance.now()-job.start,feasible:r?.snapshot?.summary?.is_feasible,
          status:r?.snapshot?.cp_status_report?.status,segments:r?.fold?.edges_vertices?.length})
      })
      this.terminate=()=>{if(job)job.terminated=true;return end()}
    }
  }
}

async function run(p,name,log,shot){
  const app=p.locator('.design-workspace:visible'),studio=app.locator('.co-studio')
  const tabs=app.locator('.design-tab [role=tab]')
  const btn=(text,area=app)=>area.getByRole('button',{name:text,exact:true})
  const select=studio.getByLabel('布局策略',{exact:true})
  const tab=()=>p.locator('.workspace-tab:visible').filter({hasText:'基础形设计'}).click()
  const jobs=()=>p.evaluate(()=>window.bridgeJobs)
  const idle=async()=>{
    await btn('停止计算').waitFor({state:'hidden',timeout:0})
    assert.deepEqual(await app.locator('[role=alert]:visible').allInnerTexts(),[])
  }
  const save=async (label,target)=>{
    const [download]=await Promise.all([p.waitForEvent('download'),target?target.click():p.keyboard.press('Control+Shift+S')])
    const file=path.join(folder,name+'-'+label+'-'+path.basename(download.suggestedFilename()))
    await download.saveAs(file)
    log.downloads.push(path.basename(file))
    return {file,data:JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))}
  }
  await tab()
  await app.locator('.co-library-start').waitFor()
  if(name==='draw')await drawSkeleton(p,app)
  else await app.locator('.co-starters button').filter({hasText:'三叉'}).click()
  await select.waitFor()
  assert.equal(await select.inputValue(),'auto')
  const options=await select.locator('option').evaluateAll(rows=>rows.map(o=>[o.value,o.textContent]))
  log.options=options
  const treeLabel='自动布局（treemaker）'
  assert.deepEqual(options,[['auto','自动布局（COrigami）'],['treemaker',treeLabel],['pack','紧凑布局'],['stack','堆叠布局']])
  const bar=studio.locator('.co-bar')
  const advanced=btn('高级选项',bar)
  assert(await advanced.isVisible()&&await btn('生成基形',bar).isEnabled())
  assert.equal(await tabs.count(),1)
  const legacy=name==='pack'||name==='stack'
  if(legacy||name==='draw'){
    const strategy=legacy?name:'auto'
    if(legacy)await select.selectOption(name)
    assert(await advanced.isEnabled()&&await btn('生成基形',bar).isEnabled())
    await btn('生成基形').click()
    await idle()
    await studio.locator('.co-form canvas').waitFor()
    const {corigami:base}=(await save('base')).data
    assert.equal(base.strategy,strategy)
    assert(base.solution.base.faces.length>1&&base.solution.base.angles.some(a=>a!==0))
    if(legacy)assert.equal(base.solution.strategy,name)
    assert((await jobs()).some(j=>j.kind==='corigami'&&j.strategy===strategy&&j.ok))
    assert.equal(await tabs.count(),1)
    assert(!log.workers.some(w=>w.includes('designKernel.worker')))
    await shot('generated')
    if(legacy){
      log.result={strategy,faces:base.solution.base.faces.length}
      return
    }
    await btn('自动整形').click()
    await idle()
  }
  const original=(await save('source')).data
  assert.equal(original.kind,'box')
  assert.equal(original.corigami.strategy,'auto')
  assert.equal(original.model.design.tree.edges.length,3)
  if(name==='draw'){
    assert.equal(original.corigami.paperWidth,240)
    assert.equal(original.model.design.tree.nodes[1].name,'手绘左枝')
    assert(original.corigami.solution.shaped.faces.length>1)
    assert(original.corigami.operations.some(o=>o.kind==='pose'&&o.enabled))
  }
  const start=(await jobs()).length
  await select.selectOption('treemaker')
  assert.equal(await select.inputValue(),'treemaker')
  assert(await btn('生成基形',bar).isEnabled())
  assert(await advanced.isVisible()&&await advanced.isEnabled())
  assert.deepEqual((await save('selected')).data,original)
  assert.equal((await jobs()).length,start,'选择策略不应立即发起求解')
  await shot('selected')
  if(name==='advanced'||name==='manual'){
    await advanced.click()
    await shot('advanced')
    const settings=studio.getByRole('region',{name:'TreeMaker 高级选项'})
    const retry=settings.getByRole('checkbox',{name:'尝试其他方向'})
    assert(await retry.isChecked())
    const angle=settings.getByRole('spinbutton',{name:'起始角度'})
    const rotation=settings.getByRole('slider',{name:'旋转初始布局'})
    // NumberField mirrors the committed range after a React render. Check
    // both live DOM properties on the same frame before continuing.
    const angleReady=async expected=>{
      const fields={angle:await angle.elementHandle(),slider:await rotation.elementHandle(),expected}
      await p.waitForFunction(({angle,slider,expected})=>angle.value===expected&&slider.value===expected,
        fields,{polling:'raf',timeout:1500})
      assert.equal(await angle.inputValue(),expected)
      assert.equal(await rotation.inputValue(),expected)
    }
    assert.equal(Number(await angle.inputValue()),0)
    const projection=settings.getByRole('combobox',{name:'骨架投影'})
    assert.equal(await projection.inputValue(),'auto')
    assert.deepEqual(await projection.locator('option').evaluateAll(rows=>rows.map(o=>o.value).sort()),['XY','XZ','ZY','auto'])
    if(name==='manual'){
      await rotation.press('ArrowRight')
      await angleReady('1')
      await retry.uncheck()
      await projection.selectOption('ZY')
      await btn('全部重置',settings).click()
      await angleReady('0')
      assert(await retry.isChecked())
      assert.equal(await projection.inputValue(),'auto')
      await projection.selectOption('XZ')
      await btn('手动布局').click()
      await tabs.nth(1).waitFor()
      await idle()
      assert.equal(await tabs.count(),2)
      assert.equal(await app.locator('.design-kind').innerText(),'树形基础形')
      assert(await btn('导出 CP').isDisabled())
      assert(await btn('优化布局').isEnabled())
      const draft=(await save('draft')).data
      verifyTree(original,draft)
      // All tips of the planar example have z=0. The XZ projection preserves
      // their different x coordinates while collapsing the vertical span.
      const tips=draft.model.nodes.slice(1)
      assert(tips.every(n=>Math.abs(n.loc.y-.5)<1e-10))
      assert(Math.abs(tips[1].loc.x-tips[2].loc.x)>.79)
      assert.equal((await jobs()).length,start,'手动布局不能自动发起计算')
      await shot('draft')
      await tabs.first().click()
      assert.deepEqual((await save('retained')).data,original)
      log.result={name:draft.name,branches:draft.model.edges.length}
      return
    }
    // The unrotated fixture optimizes but its CP has multiple interior base polygons.
    // A single-direction failure must leave the original and only tab untouched.
    await retry.uncheck()
    await btn('生成基形',bar).click()
    await btn('停止计算').waitFor({state:'hidden',timeout:0})
    await studio.getByRole('alert').waitFor()
    assert.match(await studio.getByRole('alert').innerText(),/未找到完整 CP/)
    const failed=(await jobs()).slice(start)
    assert.deepEqual(failed.map(j=>j.action),['optimize','build'])
    assert.equal(failed[1].status,'polys_multiple_ibps')
    assert.equal(await tabs.count(),1)
    assert.deepEqual((await save('single')).data,original)
    await shot('incomplete')
    if(!await angle.isVisible())await advanced.click()
    await angle.fill('15')
    await angle.press('Enter')
    await angleReady('15')
    assert(!await retry.isChecked())
    await shot('angle15')
  }
  if(name==='stop'){
    await stopColdWorker(p,btn,app,log)
    await idle()
    assert.equal(await tabs.count(),1)
    assert.deepEqual((await save('stopped')).data,original)
    await shot('stopped')
    await btn('设计文档').click()
    await app.locator('.design-library tbody tr').first().waitFor()
    assert.equal(await app.locator('.design-library tbody tr').count(),1,'中止后设计库残留副本')
    await tabs.first().click()
    await select.selectOption('treemaker')
  }

  await btn('生成基形').click()
  await idle()
  await tabs.nth(1).waitFor()
  assert.equal(await tabs.count(),2)
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true')
  assert.equal(await app.locator('.design-kind').innerText(),'树形基础形')
  assert.equal(await btn('折痕图').getAttribute('aria-pressed'),'true')
  assert.match(await app.locator('.design-result').innerText(),/完整折痕图已生成/)
  assert(await btn('导出 CP').isEnabled())
  const bridge=(await jobs()).slice(start)
  assert(bridge.length&&bridge.every(j=>j.kind==='design'&&!j.native))
  assert(bridge.some(j=>j.action==='optimize'&&j.ok))
  if(name==='advanced')assert.deepEqual(bridge.map(j=>j.action),['optimize','build','optimize','build'])
  const build=bridge.findLast(j=>j.action==='build'&&j.ok&&j.status==='has_full_cp')
  assert(build?.feasible,'首次生成必须取得可行且完整的树形 CP')
  if(name==='stop'){
    assert(bridge[0].terminated&&bridge[0].replies===0)
    assert.notEqual(bridge[0].worker,build.worker)
  }
  assert(log.workers.some(w=>w.includes('designKernel.worker')))
  assert(log.requests.some(path=>wasm.test(path)))
  assert.deepEqual(await p.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('zhezhi_design_wasm_bg'))),[])
  await shot('tree')
  const {file,data:copy}=await save('copy')
  const {data:cp}=await save('export',btn('导出 CP'))
  verifyCopy(original,copy,cp)
  assert.equal(cp.segments.length,build.segments)
  const svg=app.getByRole('img',{name:'生成的折痕图',exact:true})
  const lines=await svg.locator('line').evaluateAll(rows=>rows.map(line=>
    ['x1','y1','x2','y2'].map(k=>Number(line.getAttribute(k)))))
  assert.deepEqual(lines,cp.segments.map(s=>[...s.a,...s.b]),'自动显示的 CP 与导出坐标不符')
  log.result={source:original.name,name:copy.name,width:cp.paper.width,segments:cp.segments.length,pose:!!original.corigami.solution?.shaped}
  await tabs.first().click()
  await select.waitFor()
  if(name==='draw')await studio.locator('.co-form canvas').waitFor()
  assert.deepEqual((await save('untouched')).data,original)
  await tabs.nth(1).click()
  assert.deepEqual((await save('cached',btn('导出 CP'))).data,cp)
  await btn('送到折痕编辑 →').click()
  await p.locator('.document-name input[aria-label="工程名称"]:visible:not([readonly])').waitFor()
  const editor=(await save('editor',btn('另存为',p))).data
  assert.deepEqual(editor.segments,cp.segments)
  assert.deepEqual(editor.paper,cp.paper)
  assert.deepEqual(editor.metadata.baseDesign,copy)
  await shot('editor')
  await tab()
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),btn('打开设计').click()])
  await chooser.setFiles(file)
  await tabs.nth(2).waitFor()
  await idle()
  assert.equal(await tabs.nth(2).getAttribute('aria-selected'),'true')
  assert.deepEqual((await save('reopened')).data,copy)
  // Millimetres are a TreeMaker export setting. The .design.json stores a unit sheet.
  const width=app.getByLabel('CP 纸张宽',{exact:true})
  if(Number(await width.inputValue())!==cp.paper.width){
    await width.fill(String(cp.paper.width))
    await width.press('Enter')
  }
  await btn('生成折痕图').click()
  await idle()
  assert.deepEqual((await save('rebuilt',btn('导出 CP'))).data.segments,cp.segments)
  await app.locator('.design-node-list button').nth(1).click()
  const field=app.locator('.design-node-name input')
  await field.fill('副本枝尖')
  await field.press('Enter')
  await idle()
  assert.equal((await save('edited')).data.model.nodes[1].label,'副本枝尖')
  await btn('撤销').click()
  assert.deepEqual((await save('undo')).data,copy)
  await tabs.first().click()
  assert.deepEqual((await save('retained')).data,original)
}

async function drawSkeleton(p,app){
  await app.locator('.co-library-start').click()
  const svg=app.locator('.co-skeleton svg[aria-label="绘制骨架"]')
  await svg.waitFor()
  const hit=async(x,y)=>{
    const box=await svg.boundingBox()
    assert(box?.width&&box.height)
    await p.mouse.click(box.x+x*box.width,box.y+y*box.height)
  }
  await hit(.5,.52)
  await p.keyboard.down('Shift')
  try{for(const [x,y] of [[.22,.25],[.8,.30],[.52,.84]])await hit(x,y)}
  finally{await p.keyboard.up('Shift')}
  assert.equal(await svg.locator('g[data-node]').count(),4)
  await app.getByLabel('骨架对象',{exact:true}).selectOption('#1')
  const label=app.getByLabel('节点名称',{exact:true})
  await label.fill('手绘左枝')
  await label.press('Enter')
  const width=app.getByLabel('纸宽',{exact:true})
  await width.fill('240')
  await width.press('Enter')
}

// Delay just the first real wasm fetch so the stop click cannot lose a race
// to a fast optimizer. A fresh worker must retry with the original asset.
async function stopColdWorker(p,btn,app,log){
  const gate=Promise.withResolvers()
  await p.route(wasm,async route=>{
    const req=route.request()
    if(!req.url().startsWith(url)||req.method()!=='GET'||req.postDataBuffer())return route.fallback()
    log.requests.push(new URL(req.url()).pathname)
    await gate.promise
    await route.continue().catch(()=>{}) // This request belonged to the worker we closed.
  },{times:1})
  try{
    await Promise.all([p.waitForRequest(wasm),btn('生成基形').click()])
    const worker=p.workers().find(w=>w.url().includes('designKernel.worker'))
    assert(worker)
    await Promise.all([worker.waitForEvent('close'),btn('停止计算').click()])
    await btn('停止计算').waitFor({state:'hidden'})
    assert.match(await app.locator('.co-message').innerText(),/TreeMaker 将用当前骨架和枝长新建二维树形副本/)
    assert(await btn('生成基形').isEnabled())
    log.cancelled=await p.evaluate(()=>window.bridgeJobs.at(-1))
    assert(log.cancelled.terminated&&log.cancelled.replies===0)
  }finally{gate.resolve()}
}

function verifyTree(original,copy){
  assert.equal(copy.format,'zhezhi-base-design')
  assert.equal(copy.kind,'tree')
  assert.match(copy.name,/TreeMaker/)
  assert(!Object.hasOwn(copy,'corigami'))
  const {nodes,edges}=original.model.design.tree
  const ids=new Map(nodes.map((n,i)=>[n.id,i+1]))
  assert.deepEqual(copy.model.nodes.map(n=>[n.id,n.label]),nodes.map((n,i)=>[i+1,n.name]))
  assert.deepEqual(copy.model.edges.map(e=>[...e.nodes,e.length]),
    edges.map(e=>[ids.get(e.n1),ids.get(e.n2),e.length]))
  assert(copy.model.paper.scale>0)
}

function verifyCopy(original,copy,cp){
  verifyTree(original,copy)
  assert.deepEqual(cp.metadata.baseDesign,copy)
  assert.equal(cp.paper.width,original.corigami.paperWidth)
  assert.equal(cp.paper.height,cp.paper.width)
  assert(cp.segments.some(s=>s.assignment==='B'))
  assert(cp.segments.some(s=>s.assignment==='M'||s.assignment==='V'))
  for(const s of cp.segments){
    assert([...s.a,...s.b].every(Number.isFinite))
    assert.notDeepEqual(s.a,s.b)
    assert.equal(s.angle,s.assignment==='M'?-180:s.assignment==='V'?180:0)
  }
}
