// Run with Node and Playwright after the production web build.
// node tests/ori-web/design-precrease.mjs [web-dist] [all|tree|box|third|hot|failure|existing]
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import {preview} from 'vite'

const root=path.resolve(import.meta.dirname,'../..')
const build=path.resolve(root,process.argv[2]||process.env.ORI_WEB_DIST||'build/web')
const cases={tree:u=>design(u,'tree'),box:u=>design(u,'box'),third,hot,failure,existing}
const scenario=process.argv[3]||'all'
assert(scenario==='all'||Object.hasOwn(cases,scenario),'未知场景 '+scenario)
assert(fs.existsSync(path.join(build,'index.html')),'请传入已构建的网页版目录')
const output=path.join(root,'.runtime/wio-integrate-0101/browser-qa')
fs.mkdirSync(output,{recursive:true})
const folder=fs.mkdtempSync(path.join(output,scenario+'-'))
process.env.TEMP=process.env.TMP=process.env.TMPDIR=folder
const {chromium}=createRequire(import.meta.url)(process.env.ORI_PLAYWRIGHT||process.env.PW||'playwright')
const server=await preview({configFile:false,root,mode:'web',base:'/origami-workbench/',build:{outDir:build},
  preview:{host:'127.0.0.1',port:0,strictPort:false},logLevel:'error'})
const url=server.resolvedUrls.local[0],results={url,build,scenarios:{}}
console.log('证据目录',folder)
let browser
try{
  // For the standalone stress run cap each wasm memory at 512 MiB.
  browser=await chromium.launch({channel:'msedge',headless:true,
    args:scenario==='hot'?['--js-flags=--wasm-max-mem-pages=8192']:[]})
  results.browser=browser.version()
  for(const name of scenario==='all'?Object.keys(cases):[scenario]){
    const context=await browser.newContext({locale:'zh-CN',viewport:{width:1500,height:960},acceptDownloads:true,serviceWorkers:'block'})
    const page=await context.newPage()
    const log=results.scenarios[name]={errors:[],workers:[],requests:[],downloads:[]}
    const ui=controls(page,name,log)
    try{
      page.setDefaultTimeout(20000)
      page.on('pageerror',e=>log.errors.push(e.message))
      page.on('worker',w=>log.workers.push(w.url()))
      context.on('response',res=>{
        if(res.status()>=400&&!(res.status()===503&&res.url()===log.injected))log.errors.push(res.status()+' '+res.url())
      })
      await context.route(/^https?:/,route=>{
        const r=route.request()
        log.requests.push(new URL(r.url()).pathname)
        if(!r.url().startsWith(url)||r.method()!=='GET'||r.url().includes('/api/')){
          log.errors.push('非静态请求 '+r.method()+' '+r.url())
          return route.abort()
        }
        return route.continue()
      })
      await page.addInitScript(observeKernels)
      await page.goto(url,{waitUntil:'domcontentloaded'})
      // A broken stop button must not leave the stress fixture running.
      const guard=name==='hot'?setTimeout(()=>void page.close().catch(()=>{}),15000):undefined
      try{await cases[name](ui)}finally{clearTimeout(guard)}
      log.trace=await page.evaluate(()=>window.oriTrace)
      if(name!=='existing'){
        const kind=['tree','box'].includes(name)?'design':'precrease'
        assert(log.workers.some(w=>w.includes(kind+'Kernel.worker')))
        assert(log.requests.some(p=>p.includes('zhezhi_'+kind+'_wasm_bg')&&p.endsWith('.wasm')))
        const jobs=log.trace.jobs.filter(j=>j.kind===kind)
        assert(jobs.every(j=>!j.native))
        const actions=jobs.filter(j=>j.ok).map(j=>j.action)
        for(const action of ({tree:['optimize','build','export','import'],box:['edit','build','import']})[name]||['plan'])
          assert(actions.includes(action),'缺少成功的 Worker 操作 '+action)
        assert.deepEqual(log.trace.mainWasm,[])
        assert.deepEqual(await page.evaluate(()=>performance.getEntriesByType('resource')
          .filter(e=>/zhezhi_(design|precrease)_wasm_bg|\/rf-.*\.wasm/.test(e.name)).map(e=>e.name)),[])
      }
      assert.deepEqual(log.errors,[])
      log.passed=true
      console.log(name,'通过')
    }catch(error){
      log.failure=String(error.stack||error)
      log.trace=await page.evaluate(()=>window.oriTrace).catch(()=>null)
      await ui.shot('failed').catch(()=>{})
      console.error(name,log.failure.slice(0,1000))
      process.exitCode=1
    }finally{
      await context.close()
      fs.writeFileSync(path.join(folder,'results.json'),JSON.stringify(results,null,2))
    }
  }
}finally{
  await browser?.close()
  await new Promise(resolve=>server.httpServer.close(resolve))
}

// Observe real worker lifetimes, main-thread frames and wasm instantiation.
// Leave both worker programs and all messages intact.
function observeKernels(){
  const trace=window.oriTrace={jobs:[],mainWasm:[]}
  for(const key of ['instantiate','instantiateStreaming','compile','compileStreaming','Instance','Module']){
    const record=()=>trace.mainWasm.push(key)
    WebAssembly[key]=new Proxy(WebAssembly[key],{
      apply(target,self,args){ record();return Reflect.apply(target,self,args) },
      construct(target,args){ record();return Reflect.construct(target,args) }
    })
  }
  window.Worker=class extends Worker{
    constructor(url,options){
      super(url,options)
      this.kind=String(url).match(/(design|precrease)Kernel\.worker/)?.[1]
      if(!this.kind)return
      this.addEventListener('message',({data})=>{
        const job=this.job
        if(job?.id===data.id){
          job.replies++
          job.ok=data.ok
          job.elapsed=performance.now()-job.started
        }
      })
    }
    postMessage(data,...args){
      if(this.kind){
        const job=this.job={kind:this.kind,id:data.id,action:data.input?.action||'plan',
          native:!!data.native,replies:0,frames:0,started:performance.now()}
        trace.jobs.push(job)
        const tick=()=>{if(!job.stopped&&!job.replies){job.frames++;requestAnimationFrame(tick)}}
        requestAnimationFrame(tick)
      }
      return super.postMessage(data,...args)
    }
    terminate(){
      if(this.job){
        this.job.stopped=true
        this.job.terminatedAfter=performance.now()-this.job.started
      }
      super.terminate()
    }
  }
}

function controls(p,name,log){
  const design=p.locator('.design-workspace:visible'),plan=p.locator('.precrease-workspace:visible')
  const button=(area,label)=>area.getByRole('button',{name:label,exact:true})
  const tab=async label=>{
    const t=p.locator('.workspace-tab:visible').filter({hasText:label})
    await t.waitFor()
    assert(await t.isEnabled(),label+'入口不可用')
    await t.click()
  }
  const shot=async label=>{
    const base=path.join(folder,name+'-'+label)
    await p.screenshot({path:base+'.png'})
    fs.writeFileSync(base+'.txt',await p.locator('body').innerText())
  }
  const open=async (area,label,file)=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),button(area,label).click()])
    await chooser.setFiles(file)
  }
  const save=async (label,target)=>{
    const [download]=await Promise.all([p.waitForEvent('download'),target?target.click():p.keyboard.press('Control+Shift+S')])
    const dest=path.join(folder,name+'-'+label+'-'+path.basename(download.suggestedFilename()))
    await download.saveAs(dest)
    assert(fs.statSync(dest).size>0)
    log.downloads.push(path.basename(dest))
    return {dest,json:()=>JSON.parse(fs.readFileSync(dest,'utf8'))}
  }
  const idle=async area=>{
    await button(area,'停止计算').waitFor({state:'hidden',timeout:0})
    assert.deepEqual(await area.locator('[role=alert]:visible').allInnerTexts(),[])
  }
  return {p,log,design,plan,button,tab,shot,open,save,idle}
}

// Cold wasm requests can finish before the first Playwright click on fast
// machines. Pause only the first request. Every retry uses the real bytes.
async function cancel({p,button,idle,log},area,start,kind){
  const gate=Promise.withResolvers()
  const pattern=new RegExp('/zhezhi_'+kind+'_wasm_bg.*\\.wasm$')
  await p.route(pattern,async route=>{
    await gate.promise
    await route.continue().catch(()=>{}) // Worker may already be terminated.
  },{times:1})
  try{
    await Promise.all([p.waitForRequest(pattern),button(area,start).click()])
    const stop=button(area,'停止计算')
    await stop.waitFor()
    await p.waitForFunction(()=>window.oriTrace.jobs.at(-1)?.frames>=2)
    await stop.click()
    await idle(area)
    log.cancelled=await p.evaluate(()=>window.oriTrace.jobs.at(-1))
    assert.equal(log.cancelled.kind,kind)
    assert(log.cancelled.stopped&&!log.cancelled.replies)
    assert.match(await area.innerText(),/已停止/)
  }finally{gate.resolve()}
}

async function design(ui,kind){
  const {p,design:app,button,tab,shot,save,idle,open,log}=ui
  const tree=kind==='tree',btn=label=>button(app,label)
  const node=app.locator('.design-node-list button').nth(1)
  await tab('基础形设计')
  await app.locator('.co-library-start').waitFor()
  assert(await app.locator('.design-methods button').filter({hasText:tree?'TreeMaker':'Box Pleating'}).isVisible())
  await btn(tree?'树形示例':'方格示例').click()
  await node.waitFor()
  const label=tree?'树形测试':'方格测试'
  await app.getByLabel('设计工程名称').fill(label)
  const first=(await save('initial')).json()
  assert.equal(first.kind,kind)
  assert.equal(first.name,label)
  assert.equal(first.format,'zhezhi-base-design')
  if(tree){
    await cancel(ui,app,'优化布局','design')
    assert.deepEqual((await save('cancelled')).json(),first)
  }
  await node.click()
  const field=app.locator('.design-node-name input')
  const old=await field.inputValue()
  await field.fill('翼尖')
  await field.press('Enter')
  await idle(app)
  assert.match(await node.innerText(),/翼尖/)
  await btn('撤销').click()
  assert((await node.innerText()).includes(old))
  await btn('重做').click()
  assert.match(await node.innerText(),/翼尖/)
  await btn(tree?'优化布局':'旋转布局').click()
  await idle(app)
  await btn('生成折痕图').click()
  await idle(app)
  assert.equal(await btn('折痕图').getAttribute('aria-pressed'),'true')
  assert(await btn('导出 CP').isEnabled())
  await shot('cp')
  const project=(await save('built')).json()
  if(tree){
    assert(project.model.paper.scale>.4)
    assert.equal(project.model.nodes[1].label,'翼尖')
  }else{
    assert.notDeepEqual(project.model.design.layout.flaps,first.model.design.layout.flaps)
    assert.equal(project.model.design.tree.nodes[1].name,'翼尖')
  }
  const cp=(await save('cp',btn('导出 CP'))).json()
  assert.deepEqual(cp.metadata.baseDesign,project)
  log.segments=cp.segments.length
  assert(log.segments>(tree?8:20))
  assert(cp.segments.some(s=>s.assignment==='B'))
  assert(cp.segments.some(s=>s.assignment==='M'||s.assignment==='V'))
  for(const s of cp.segments){
    assert.equal(s.angle,s.assignment==='M'?-180:s.assignment==='V'?180:0)
    assert([...s.a,...s.b].every(Number.isFinite))
    assert.notDeepEqual(s.a,s.b)
  }
  const native=await save('native',btn(tree?'导出 TreeMaker .tmd5 源文件':'导出 BPS .bps 源文件'))
  if(tree)assert.match(fs.readFileSync(native.dest,'utf8'),/^tree\s/)
  else assert.deepEqual(native.json(),project.model)
  await open(app,'打开设计',native.dest)
  await app.locator('.design-tab [role=tab]').nth(1).waitFor()
  await idle(app)
  const restored=(await save('restored')).json()
  if(tree){
    assert.deepEqual(restored.model.edges,project.model.edges)
    assert.deepEqual(restored.model.nodes.map(n=>n.label),project.model.nodes.map(n=>n.label))
  }else assert.deepEqual(restored.model.design,project.model.design)
  await btn('生成折痕图').click()
  await idle(app)
  assert.equal((await save('rebuilt',btn('导出 CP'))).json().segments.length,log.segments)
  await app.locator('.design-tab [role=tab]').first().click()
  assert.deepEqual((await save('original')).json(),project)
  if(!tree){
    await btn('转为立体骨架副本').click()
    await app.locator('.co-studio').waitFor()
    assert((await save('converted')).json().corigami)
    await app.locator('.design-tab [role=tab]').first().click()
    assert.deepEqual((await save('after-conversion')).json(),project)
  }
}

async function openThird({plan,tab,open}){
  await tab('自动预折')
  await open(plan,'打开 CP 文件',cpFile('third','3 100 0 100 300'))
  await plan.locator('.precrease-run').waitFor()
}

function cpFile(name,lines){
  const border='1 0 0 300 0\n1 300 0 300 300\n1 300 300 0 300\n1 0 300 0 0\n'
  return {name:name+'.cp',mimeType:'text/plain',buffer:Buffer.from(border+lines+'\n')}
}

// No interception or delays here. Reuse a worker which has just completed a
// real reference search, stop a larger search, then solve a distinct input.
async function hot(ui){
  const {p,plan,button,open,save,shot,log}=ui
  const btn=label=>button(plan,label)
  const solve=async label=>{
    await btn('开始规划').click()
    await plan.locator('.precrease-list-heading').waitFor()
    const snapshot=(await save(label)).json()
    assert.equal(snapshot.result.data.sheets[0].stopReason,'complete')
    return snapshot.result.data.sheets[0].sequence.steps
  }
  await openThird(ui)
  assert.deepEqual((await solve('warm')).map(s=>s.kind),['aux','aux','aux','cp'])
  const worker=p.workers().find(w=>w.url().includes('precreaseKernel.worker'))
  assert(worker)
  const xs=[17,37,59,83,103,127,149,173,197,223,251,277]
  const heavy=cpFile('irregular',xs.map((x,i)=>(2+i%2)+' '+x+' 0 '+x+' 300').join('\n'))
  fs.writeFileSync(path.join(folder,heavy.name),heavy.buffer)
  await open(plan,'打开 CP / 方案',heavy)
  await btn('开始规划').waitFor()
  const before=(await save('before')).json()
  assert.equal(before.source.segments.length,4+xs.length)
  assert.equal(before.result,null)
  const requests=log.requests.length
  await btn('开始规划').click()
  await p.waitForFunction(()=>{
    const job=window.oriTrace.jobs[1]
    return job&&(job.replies||(job.frames>=5&&performance.now()-job.started>=120))
  })
  const running=await p.evaluate(()=>window.oriTrace.jobs[1])
  assert.equal(running.replies,0,'测试 CP 已完成，未覆盖计算中途停止')
  assert.equal(log.workers.filter(w=>w.includes('precreaseKernel.worker')).length,1)
  assert(p.workers().includes(worker))
  // DevTools can report a worker's close after the UI has already recovered.
  // Retry without waiting for that event, and independently require both.
  const start=performance.now()
  async function stopAndRecover(){
    await btn('停止计算').click({timeout:3000})
    await plan.getByText(/已停止计算/).waitFor()
    log.stopUiMs=performance.now()-start
    log.cancelled=await p.evaluate(()=>window.oriTrace.jobs[1])
    assert(log.cancelled.stopped&&log.cancelled.replies===0&&log.cancelled.frames>=5)
    assert(!log.requests.slice(requests).some(r=>r.endsWith('.wasm')))
    assert(await btn('转为折序草稿').isDisabled())
    assert.deepEqual((await save('stopped')).json(),before)
    await shot('stopped')
    await open(plan,'打开 CP / 方案',cpFile('cross','3 150 0 150 300\n2 0 150 300 150'))
    await plan.locator('.precrease-source').filter({hasText:'cross'}).waitFor()
    const restored=await solve('recovered')
    log.recoveredMs=performance.now()-start
    assert.deepEqual(restored.map(s=>s.kind),['cp','cp'])
  }
  await Promise.all([
    worker.waitForEvent('close',{timeout:6000}).then(()=>{log.closeEventMs=performance.now()-start}),
    stopAndRecover()
  ])
  assert(!p.workers().includes(worker))
  assert.equal(log.workers.filter(w=>w.includes('precreaseKernel.worker')).length,2)
  assert.deepEqual(await p.evaluate(()=>window.oriTrace.jobs.map(j=>j.replies)),[1,0,1])
  assert(await btn('转为折序草稿').isEnabled())
  await shot('recovered')
}

async function third(ui){
  const {p,plan,button,idle,log,shot,open,save,tab}=ui
  const btn=label=>button(plan,label),title=plan.getByLabel('步骤标题')
  const savePlan=label=>save(label,plan.locator('header button').filter({hasText:'保存工程'}))
  await openThird(ui)
  await cancel(ui,plan,'开始规划','precrease')
  assert(await btn('转为折序草稿').isDisabled())
  await btn('开始规划').click()
  await idle(plan)
  await plan.locator('.precrease-list-heading').waitFor()
  assert(log.requests.some(path=>/\/rf-.*\.wasm$/.test(path)))
  log.completed=await p.evaluate(()=>window.oriTrace.jobs.at(-1))
  assert(log.completed.replies&&log.completed.frames>=2)
  assert.equal(await plan.locator('.precrease-step-list li').count(),4)
  await title.fill('三等分起点')
  await plan.getByLabel('图解说明').fill('先定位再展开')
  await btn('重新规划').click()
  await idle(plan)
  assert.equal(await title.inputValue(),'三等分起点')
  for(let i=1;i<4;i++)await btn('下一步').click()
  assert.equal(await plan.locator('.precrease-step-navigation span').innerText(),'4 / 4')
  assert(await plan.locator('.precrease-existing').count()>=3)
  assert(await plan.locator('.precrease-current').count())
  await shot('target')
  const original=await savePlan('plan'),source=original.json()
  assert.equal(source.format,'zhezhi-precrease')
  const data=source.result.data,sheet=data.sheets[0],steps=sheet.sequence.steps
  log.engine=data.engine
  assert.equal(sheet.stopReason,'complete')
  assert.deepEqual(sheet.sequence.findings,[])
  assert.deepEqual(steps.map(s=>s.kind),['aux','aux','aux','cp'])
  assert(steps.every(s=>s.exact))
  for(const [x] of steps[3].segment)assert(Math.abs(x-1/3)<1e-9)
  await open(plan,'打开 CP / 方案',original.dest)
  await plan.locator('.precrease-step-navigation span').filter({hasText:'1 / 4'}).waitFor()
  assert.equal(await title.inputValue(),'三等分起点')
  const reopened=(await savePlan('reopened')).json()
  assert.notEqual(reopened.id,source.id)
  assert.deepEqual(reopened.result,source.result)
  assert.deepEqual(reopened.edits,source.edits)
  await btn('转为折序草稿').click()
  await p.locator('.diagram-workspace:visible .diagram-step-readout').filter({hasText:'1 / 4'}).waitFor()
  await shot('draft')
  const draft=await save('draft')
  const saved=p.getByRole('dialog').filter({hasText:'保存结果'})
  await button(saved,'关闭').click()
  const {tsImport}=await import('tsx/esm/api')
  const {readIndexedDiagram,isIndexedDiagramFile}=await tsImport('../../src/app/diagramIndexedFile.ts',import.meta.url)
  const blob=new Blob([fs.readFileSync(draft.dest)])
  const doc=await isIndexedDiagramFile(blob)?(await readIndexedDiagram(blob)).project:draft.json()
  assert.equal(doc.steps.length,4)
  assert.equal(doc.states.length,5)
  assert.equal(doc.steps[0].title,'三等分起点')
  assert.match(doc.steps[0].description,/先定位再展开/)
  assert.deepEqual(doc.states[0].doc.metadata.precreaseSource,reopened)
  for(const [i,step] of doc.steps.entries()){
    const before=doc.states[i],after=doc.states[i+1]
    assert.equal(step.beforeId,before.id)
    assert.equal(step.afterId,after.id)
    const intents=step.foldLink.precreases
    assert(intents.length>0)
    assert(intents.every(s=>s.assignment==='M'?s.angle===-180:s.assignment==='V'&&s.angle===180))
    assert.deepEqual(after.doc.segments,[...before.doc.segments,...intents.map(s=>({...s,assignment:'F',angle:0}))])
  }
  await tab('自动预折')
  assert.deepEqual((await savePlan('after-draft')).json(),reopened)
}

async function failure(ui){
  const {p,plan,button,idle,log,shot,open,save}=ui
  await openThird(ui)
  const btn=label=>button(plan,label)
  const before=(await save('before')).json()
  await p.route(/\/zhezhi_precrease_wasm_bg.*\.wasm$/,route=>{
    log.injected=route.request().url()
    return route.fulfill({status:503,contentType:'application/wasm',body:''})
  },{times:1})
  await btn('开始规划').click()
  await plan.getByRole('alert').waitFor()
  assert(log.injected)
  assert(await btn('转为折序草稿').isDisabled())
  await shot('load-failed')
  assert.deepEqual((await save('after')).json(),before)
  await btn('开始规划').click()
  await idle(plan)
  await plan.locator('.precrease-list-heading').waitFor()
  await plan.getByLabel('步骤标题').fill('保留原方案')
  const good=(await save('good')).json()
  await open(plan,'打开 CP / 方案',{name:'bad.precrease.json',mimeType:'application/json',buffer:Buffer.from('{"format":"zhezhi-precrease"}')})
  await plan.getByRole('alert').waitFor()
  assert.deepEqual((await save('preserved')).json(),good)
}

async function existing({p,design:app,tab,save,shot,log}){
  await tab('基础形设计')
  await app.locator('.co-starters button').filter({hasText:'三叉'}).click()
  await app.locator('.co-studio').waitFor()
  const source=(await save('corigami')).json()
  assert(source.corigami)
  await tab('创作工具')
  await p.locator('[data-launch=explori]').click()
  const board=p.locator('.ex-board:visible')
  await board.locator('.ex-choice .ex-check').waitFor()
  assert.equal(await board.locator('.ex-shelf button').count(),8)
  assert(log.requests.some(r=>r.includes('/explori/patterns-')))
  await shot('explori')
  await tab('基础形设计')
  await app.locator('.co-studio').waitFor()
  assert.deepEqual((await save('returned')).json(),source)
}
