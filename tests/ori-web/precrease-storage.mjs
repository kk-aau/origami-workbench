// node tests/ori-web/precrease-storage.mjs [web-dist] [all|normal|unload|abort|backup|backup-ok]
// Fresh Edge contexts, a local read-only Vite preview and a synthetic quarter-grid CP.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {preview} from 'vite'

const root=path.resolve(import.meta.dirname,'../..')
const build=path.resolve(root,process.argv[2]||process.env.ORI_WEB_DIST||'build/web')
const cases=['normal','unload','abort','backup','backup-ok']
const chosen=process.argv[3]||'all'
assert(chosen==='all'||cases.includes(chosen))
assert(fs.existsSync(path.join(build,'index.html')))
const out=path.join(root,'.runtime/wio-integrate-0101/review')
fs.mkdirSync(out,{recursive:true})
const folder=fs.mkdtempSync(path.join(out,'storage-'))
process.env.TEMP=process.env.TMP=process.env.TMPDIR=folder
const {chromium}=createRequire(import.meta.url)(process.env.ORI_PLAYWRIGHT||process.env.PW||'playwright')
const server=await preview({configFile:false,root,mode:'web',base:'/origami-workbench/',build:{outDir:build},
  preview:{host:'127.0.0.1',port:0,strictPort:false},logLevel:'error'})
const url=server.resolvedUrls.local[0],report={build,url,cases:{}}
console.log('预折存储验收',folder)
let browser
try{
  browser=await chromium.launch({channel:'msedge',headless:true})
  report.browser=browser.version()
  for(const name of chosen==='all'?cases:[chosen]){
    const context=await browser.newContext({locale:'zh-CN',viewport:{width:1500,height:960},serviceWorkers:'block'})
    const page=await context.newPage(),log=report.cases[name]={errors:[],dialogs:[]}
    page.setDefaultTimeout(12000)
    page.on('pageerror',error=>log.errors.push(error.message))
    page.on('dialog',async dialog=>{log.dialogs.push(dialog.type());await dialog.accept()})
    await context.route(/^https?:/,route=>{
      const req=route.request()
      if(req.method()==='GET'&&req.url().startsWith(url)&&!req.url().includes('/api/'))return route.continue()
      log.errors.push(req.method()+' '+req.url())
      return route.abort()
    })
    try{
      await page.addInitScript(observeStorage)
      await page.goto(url,{waitUntil:'domcontentloaded'})
      await exercise(page,name,log)
      assert.deepEqual(log.errors,[])
      log.passed=true
      console.log(name,'通过')
    }catch(error){
      log.failure=String(error.stack||error)
      console.error(name,log.failure.slice(0,700))
      process.exitCode=1
    }finally{
      log.trace=await page.evaluate(()=>window.storageTrace).catch(()=>null)
      await page.screenshot({path:path.join(folder,name+'.png')}).catch(()=>{})
      await context.close()
      fs.writeFileSync(path.join(folder,'results.json'),JSON.stringify(report,null,2))
    }
  }
}finally{
  await browser?.close()
  await new Promise(resolve=>server.httpServer.close(resolve))
}

// Only abort a real transaction after its precrease put succeeds, before commit.
// Leave the IDB implementation, app responses, clocks and worker results intact.
function observeStorage(){
  const key='preference:zhezhi.precrease-library.v1'
  const trace=window.storageTrace={writes:[],abort:'',input:0,switched:0}
  document.addEventListener('input',e=>{
    if(e.target.closest('.precrease-details'))trace.input=performance.now()
  },true)
  document.addEventListener('click',e=>{
    if(e.target.closest('.workspace-tab')?.textContent.includes('折痕编辑'))trace.switched=performance.now()
  },true)
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(value,...rest){
    const request=put.call(this,value,...rest)
    if(rest[0]!==key||this.name!=='records'||this.transaction.db.name!=='origami-workbench-web-v1')return request
    const tx=this.transaction,plans=JSON.parse(value).entries.map(e=>e.project)
    const write={names:plans.map(p=>p.name),titles:plans.map(p=>p.edits['0:1']?.title),
      steps:plans.map(p=>p.result?.data.sheets[0].sequence.steps.length),at:performance.now()}
    trace.writes.push(write)
    tx.addEventListener('complete',()=>{write.committed=performance.now()})
    tx.addEventListener('abort',()=>{write.aborted=performance.now()})
    if(trace.abort==='next'||trace.abort==='backup'&&plans.some(p=>p.name.endsWith(' · 重算前'))){
      trace.abort=''
      request.addEventListener('success',()=>tx.abort())
    }
    return request
  }
  window.readPlans=async()=>{
    const db=await new Promise((resolve,reject)=>{
      const open=indexedDB.open('origami-workbench-web-v1')
      open.onsuccess=()=>resolve(open.result)
      open.onerror=()=>reject(open.error)
    })
    try{
      return await new Promise((resolve,reject)=>{
        const read=db.transaction('records').objectStore('records').get(key)
        read.onsuccess=()=>resolve(JSON.parse(read.result||'{"entries":[]}').entries)
        read.onerror=()=>reject(read.error)
      })
    }finally{db.close()}
  }
}

async function exercise(p,name,log){
  const tab=label=>p.locator('.workspace-tab:visible').filter({hasText:label})
  const plan=p.locator('.precrease-workspace:visible')
  const btn=label=>plan.getByRole('button',{name:label,exact:true})
  const title=plan.getByLabel('步骤标题')
  const grid=['1 0 0 200 0','1 200 0 200 200','1 200 200 0 200','1 0 200 0 0']
  for(const n of [50,100,150])grid.push(`3 ${n} 0 ${n} 200`,`3 0 ${n} 200 ${n}`)
  await tab('自动预折').click()
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),btn('打开 CP 文件').click()])
  await chooser.setFiles({name:'isolation.cp',mimeType:'text/plain',buffer:Buffer.from(grid.join('\n')+'\n')})
  await plan.getByLabel('定位搜索深度').selectOption('3')
  await btn('开始规划').click()
  await title.waitFor()
  assert.equal(await plan.locator('.precrease-step-list li').count(),2)
  await title.fill('原说明')
  await p.waitForFunction(()=>window.storageTrace.writes.some(w=>w.committed&&w.titles.includes('原说明')))
  const original=await p.evaluate(()=>window.readPlans())
  assert.equal(original.length,1)
  const first=original[0].project
  log.original={id:first.id,revision:original[0].revision,steps:first.result.data.sheets[0].sequence.steps.length}
  const reload=async()=>{
    log.beforeReload=await p.evaluate(()=>window.storageTrace)
    await p.reload({waitUntil:'domcontentloaded'})
    await tab('自动预折').click()
    await btn('方案库').click()
    await plan.locator('.precrease-library-item').first().waitFor()
  }
  if(name.startsWith('backup')){
    await plan.getByLabel('优先预折需要的网格').uncheck()
    await btn('重新规划').click()
    const dialog=p.getByRole('dialog',{name:'核对重新规划的结果'})
    await dialog.waitFor()
    const before=await p.evaluate(()=>window.readPlans())
    assert.equal(before[0].project.options.grid,false)
    if(name==='backup')await p.evaluate(()=>{window.storageTrace.abort='backup'})
    await dialog.getByRole('button',{name:'备份原方案并采用新方案'}).click()
    if(name==='backup'){
      await p.waitForFunction(()=>window.storageTrace.writes.some(w=>w.aborted))
      await p.locator('.precrease-review [role=alert],.precrease-message:not(.error)').first().waitFor()
      log.result=await p.locator('.precrease-review [role=alert],.precrease-message').allInnerTexts()
      assert.deepEqual(await p.evaluate(()=>window.readPlans()),before)
      assert(await dialog.isVisible(),'备份被中止却仍采用重算结果')
      assert.equal(await title.inputValue(),'原说明')
      assert.equal(await plan.locator('.precrease-step-list li').count(),2)
      await dialog.getByRole('button',{name:'取消，保留原方案'}).click()
      await reload()
      await plan.locator('.precrease-library-item').click()
      assert.equal(await title.inputValue(),'原说明')
    }else{
      await dialog.waitFor({state:'hidden'})
      await p.waitForFunction(()=>window.storageTrace.writes.some(w=>w.committed&&w.steps.includes(6)))
      const records=await p.evaluate(()=>window.readPlans())
      assert.equal(records.length,2)
      const backup=records.find(r=>r.project.id!==first.id).project
      assert.deepEqual({...backup,id:first.id,name:first.name},first)
      assert.equal(records.find(r=>r.project.id===first.id).project.result.data.sheets[0].sequence.steps.length,6)
      await reload()
      await plan.locator('.precrease-library-item').filter({hasText:'重算前'}).click()
      assert.equal(await title.inputValue(),'原说明')
      assert.equal(await plan.locator('.precrease-step-list li').count(),2)
    }
    return
  }
  if(name==='abort')await p.evaluate(()=>{window.storageTrace.abort='next'})
  await title.fill('末次修改')
  if(name==='unload'){
    await p.reload({waitUntil:'domcontentloaded'})
    assert.deepEqual(log.dialogs,['beforeunload'],'300 ms 暂存前直接刷新未触发浏览器离开确认')
    return
  }
  await tab('折痕编辑').click()
  log.switchMs=await p.evaluate(()=>window.storageTrace.switched-window.storageTrace.input)
  assert(log.switchMs>0&&log.switchMs<300,'未覆盖 300 ms 自动暂存前切换')
  if(name==='abort'){
    await p.waitForFunction(()=>window.storageTrace.writes.some(w=>w.aborted))
    assert.deepEqual(await p.evaluate(()=>window.readPlans()),original)
    assert(await plan.isVisible(),'预折暂存失败后仍切换工作区')
    await plan.getByRole('alert').first().waitFor()
    assert.equal(await title.inputValue(),'末次修改')
    await reload()
    await plan.locator('.precrease-library-item').click()
    assert.equal(await title.inputValue(),'原说明')
    return
  }
  await p.locator('.workspace-tab[aria-pressed=true]').filter({hasText:'折痕编辑'}).waitFor()
  const after=await p.evaluate(()=>window.readPlans())
  assert.equal(after[0].project.id,first.id)
  assert.equal(after[0].project.edits['0:1'].title,'末次修改','切换后未提交最新预折修改')
  await reload()
  await plan.locator('.precrease-library-item').click()
  assert.equal(await title.inputValue(),'末次修改')
  assert.deepEqual(await p.evaluate(()=>window.readPlans()),after)
}
