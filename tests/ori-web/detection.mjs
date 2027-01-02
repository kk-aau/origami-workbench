// Use a production web build and an isolated Edge profile.
// CP_DETECT_WEB_DIST=build/web CP_DETECT_PLAYWRIGHT=... node tests/ori-web/detection.mjs [all|oracle|oracle-solve|oracle-supplement|cross|blank|perspective|diagonal|star|grid|diamond|retry] [builtin|original]
// For 'original' set CP_DETECT_ORIGINAL to a user-supplied pixel-vertex-synthetic-20260916 model.onnx.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {preview} from 'vite'
import {drawFixtures,fixtures} from './detection-fixtures.mjs'
import {measure,assertMatch,assertTransferred} from './detection-geometry.mjs'
import {loadOracle,compareOracle,verifyOracleEditor} from './detection-oracle.mjs'
import {solveOracle} from './detection-solve.mjs'

const root=path.resolve(import.meta.dirname,'../..')
const scratch=path.resolve(root,'.runtime/pr2-merge-0102/test-solve')
const build=path.resolve(root,process.env.CP_DETECT_WEB_DIST||'build/web')
const original=process.env.CP_DETECT_ORIGINAL&&path.resolve(root,process.env.CP_DETECT_ORIGINAL)
const [scenario='all',model='builtin']=process.argv.slice(2)
const scenarios=[...Object.keys(fixtures),'retry']
const manual=scenario==='oracle-solve'||scenario==='oracle-supplement'
assert(['builtin','original'].includes(model)&&(manual||['all','oracle',...scenarios].includes(scenario)),'请检查场景及模型参数')
assert(scenario!=='oracle-supplement'||model==='builtin','兼容模型无补线，请用 oracle-solve 验证')
assert(fs.existsSync(path.join(build,'index.html')),'CP_DETECT_WEB_DIST 需要指向网页生产构建')
if(model==='original')assert(original&&fs.statSync(original,{throwIfNoEntry:false})?.isFile(),'请用 CP_DETECT_ORIGINAL 指定原版 ONNX 文件')
const oracle=scenario==='oracle'||manual?loadOracle(root):null
const out=path.join(scratch,'detect-qa')
fs.mkdirSync(out,{recursive:true})
const folder=fs.mkdtempSync(path.join(out,model+'-'+scenario+'-'))
process.env.TMP=process.env.TEMP=process.env.TMPDIR=folder
if(!oracle)drawFixtures(folder)
const {chromium}=createRequire(import.meta.url)(process.env.CP_DETECT_PLAYWRIGHT||'playwright')
const server=await preview({root,configFile:false,base:'/origami-workbench/',mode:'web',build:{outDir:build},preview:{host:'127.0.0.1',port:0,strictPort:false},logLevel:'error'})
const url=server.resolvedUrls.local[0],base=new URL(url)
const report={build,url,model,cases:{}}
const write=(name,data)=>fs.writeFileSync(path.join(folder,name+'.json'),JSON.stringify(data,null,2))
console.log('图像检测验收',folder)
let browser
try{
  assert.notEqual(base.pathname,'/','需要在网页子路径上验证')
  browser=await chromium.launch({channel:'msedge',headless:true})
  report.browser=browser.version()
  for(const name of scenario==='all'?scenarios:[scenario]){
    const context=await browser.newContext({viewport:{width:1480,height:970},acceptDownloads:true,serviceWorkers:'block'})
    const log=report.cases[name]={errors:[],requests:[],workers:[],failed:[]}
    const p=await context.newPage()
    p.setDefaultTimeout(20000)
    p.on('pageerror',error=>log.errors.push(error.message))
    p.on('worker',worker=>log.workers.push(worker.url()))
    context.on('requestfailed',req=>log.failed.push([req.url(),req.failure()?.errorText]))
    context.on('response',r=>{if(r.status()>=400)log.errors.push(r.status()+' '+r.url())})
    await context.routeWebSocket(/.*/,ws=>{log.errors.push('出现 WebSocket 连接 '+ws.url());return ws.close()})
    await context.route(/^https?:/,route=>{
      const req=route.request(),target=new URL(req.url())
      log.requests.push([req.method(),target.pathname,target.search])
      if(target.origin!==base.origin||req.method()!=='GET'||req.postDataBuffer()||target.search){
        log.errors.push('非本地静态资源请求 '+req.method()+' '+target.href)
        return route.abort()
      }
      return route.continue()
    })
    await p.addInitScript(observeDetection,manual)
    const shot=async label=>{
      const prefix=path.join(folder,name+'-'+label)
      await p.screenshot({path:prefix+'.png'})
      fs.writeFileSync(prefix+'.txt',await p.locator('body').innerText())
    }
    try{
      await exercise(p,name,log,shot)
      assert.deepEqual(log.errors,[])
      log.ok=true
      console.log(name,'通过',log.geometry)
    }catch(error){
      log.failure=String(error.stack||error)
      await shot('failure').catch(()=>{})
      console.error(name,log.failure.slice(0,1000))
      process.exitCode=1
    }finally{
      log.trace=await p.evaluate(()=>window.detectionTrace).catch(()=>null)
      await context.close()
      write('report',report)
    }
  }
}finally{
  await browser?.close()
  await new Promise(resolve=>server.httpServer.close(resolve))
}

// Pass through native Worker calls and messages. Keep no raster buffers or ONNX bytes.
function observeDetection(manual){
  const events=window.detectionTrace=[]
  if(manual)window.previewSignature=image=>{
    let hash=2166136261
    for(const pixel of image.data)hash=Math.imul(hash^pixel,16777619)
    return [image.width,image.height,hash]
  }
  function measurement(raw){
    if(!raw)return
    const {vertices,image_evidence:e}=JSON.parse(raw)
    if(e)return {lines:e.lines.length,pixelsPerUnit:e.pixels_per_unit,vertices:vertices.length,
      observed:e.observed_vertices.length,fitted:e.fitted_vertices.length}
  }
  let detected
  let seq=0
  window.Worker=class extends Worker{
    constructor(...args){
      super(...args)
      if(!/cpDetect[.\-]/i.test(String(args[0])))return
      const worker=++seq
      const add=event=>events.push({worker,time:performance.now(),...event})
      add({event:'created',url:String(args[0])})
      this.addEventListener('message',({data:{id,type,op,value,progress,message}})=>{
        const row={event:type,id,op,progress,message}
        if(op==='rectify')Object.assign(row,{quad:value.quad,width:value.rectified.width,height:value.rectified.height})
        if(op==='detect'||op==='solve')Object.assign(row,{
          fold:value.foldJson||value.partialFoldJson,topology:value.topology,canSolve:!!value.solveInput,
          edges:value.edges,ok:value.ok,exact:value.exact,paperOnly:value.paperOnly,text:value.text,
        })
        if(op==='detect'){
          const s=value.supplement
          detected={solveInput:value.solveInput,supplementInput:s?.solveInput}
          row.measurement=measurement(value.solveInput)
          row.measuredLines=value.measuredLines
          if(s)row.supplement={added:s.added,repairSites:s.repairSites,fold:s.foldJson,
            measuredLines:s.measuredLines,measurement:measurement(s.solveInput)}
        }
        if(op==='solve')Object.assign(row,{refitted:value.refitted,imageRefined:value.imageRefined,
          maxMovement:value.maxMovement,movementLimit:value.movementLimit})
        if(manual&&value?.preview)row.preview=window.previewSignature(value.preview)
        add(row)
      })
      const send=this.postMessage.bind(this),end=this.terminate.bind(this)
      this.postMessage=(msg,...rest)=>{
        const row={event:'submit',id:msg.id,op:msg.op,mode:msg.mode,quad:msg.quad,model:msg.model?.name,name:msg.name}
        if(msg.op==='solve'){
          row.originalInput=msg.solveInput===detected.solveInput
          row.supplementInput=msg.solveInput===detected.supplementInput
          row.preserveGraph=msg.preserveGraph
          if(manual)row.sourceFold=msg.sourceFold
        }
        if(msg.op==='review')row.fold=msg.foldJson
        add(row)
        return send(msg,...rest)
      }
      this.terminate=()=>{add({event:'terminate'});return end()}
    }
  }
}

async function exercise(p,name,log,shot){
  const dialog=p.getByRole('dialog',{name:'从图像检测 CP · 测试版',exact:true})
  const button=(label,inElement=dialog)=>inElement.getByRole('button',{name:label,exact:true})
  const click=(label,inElement)=>button(label,inElement).click()
  const editor=p.locator('.document-name input[aria-label="工程名称"]:visible')
  const entry=button('从图像检测 CP',p)
  const trace=()=>p.evaluate(()=>window.detectionTrace)
  const ready=async()=>{
    await p.locator('dialog.cp-detect[open][aria-busy=false]').waitFor({timeout:0})
    assert.deepEqual(await dialog.getByRole('alert').allInnerTexts(),[])
  }
  const choose=async(label,file)=>{
    const pending=p.waitForEvent('filechooser')
    await click(label)
    await (await pending).setFiles(file)
  }
  const save=async label=>{
    const pending=p.waitForEvent('download')
    await click('另存为',p)
    const saved=await pending
    const dest=path.join(folder,name+'-'+label+'.zcp')
    await saved.saveAs(dest)
    return JSON.parse(fs.readFileSync(dest,'utf8').replace(/^\uFEFF/,''))
  }
  const home=()=>p.locator('.workspace-tab:visible').filter({hasText:'折痕编辑'}).click()
  const sample=name==='retry'?'cross':name
  const file=oracle?.image||path.join(folder,sample+'.png')
  const submit=async drag=>{
    const start=(await trace()).length
    if(drag){
      await dialog.locator('.cp-detect-drop').evaluate((target,{bytes,fileName})=>{
        const transfer=new DataTransfer()
        transfer.items.add(new File([Uint8Array.fromBase64(bytes)],fileName,{type:'image/png'}))
        for(const kind of ['dragover','drop'])target.dispatchEvent(new DragEvent(kind,{dataTransfer:transfer,bubbles:true,cancelable:true}))
      },{bytes:fs.readFileSync(file,'base64'),fileName:path.basename(file)})
    }else await choose('选择图像…',file)
    const check=dialog.getByRole('checkbox')
    await check.waitFor()
    assert(!await check.isChecked()&&await button('继续').isDisabled())
    assert.deepEqual((await trace()).slice(start).filter(e=>e.event==='submit').map(e=>e.op),['decode'])
    assert(!log.requests.some(([,url])=>/cp-detector|cp_detect.*wasm|ort-wasm/.test(url)),'确认前加载了计算资源')
    await check.check()
    await click('继续')
    await ready()
    await button('调整裁剪').waitFor()
  }
  const localModel=async file=>{
    const details=dialog.locator('.cp-detect-model')
    if(!await details.evaluate(el=>el.open))await details.locator('summary').click()
    await choose('选择本地模型…',file)
  }
  await p.goto(url,{waitUntil:'domcontentloaded'})
  await entry.waitFor()
  let old
  if(name==='cross'||manual){
    await p.locator('summary[aria-label="新建示例工程"]').click()
    await click('手风琴折',p)
    await editor.waitFor({state:'visible'})
    await p.locator('.document-name input:not([readonly]):visible').fill('原稿-保持独立')
    old=await save('source')
    assert.equal(old.name,'原稿-保持独立')
    assert(old.segments.some(s=>s.assignment!=='B'))
    await home()
  }
  await entry.click()
  await dialog.waitFor()
  if(name==='retry'){
    const bad=async(name,mimeType)=>{
      await choose('选择图像…',{name,mimeType,buffer:Buffer.from('bad file')})
      await dialog.getByRole('alert').waitFor()
      await button('选择图像…').waitFor()
    }
    await bad('bad.png','image/png')
    assert((await trace()).some(e=>e.event==='error'),'损坏位图未进入解码失败流程')
    await bad('bad.txt','text/plain')
    assert.match(await dialog.getByRole('alert').innerText(),/PNG/)
  }
  await submit(name==='perspective')
  if(name==='perspective')await crop(p,dialog,button,click,shot,ready)
  if(name==='retry'){
    // Reject same-size invalid bytes too. No inference may occur with this model.
    await localModel({name:'wrong.onnx',mimeType:'application/octet-stream',buffer:Buffer.alloc(1553712)})
    await click('开始检测')
    await dialog.getByRole('alert').waitFor()
    assert.match(await dialog.getByRole('alert').innerText(),/SHA-256/)
    assert(!(await trace()).some(e=>e.progress?.stage==='inference'))
    await click('恢复内置模型')
  }
  if(model==='original')await localModel(original)
  if(name==='retry'){
    await click('开始检测')
    // Stop during real ONNX execution, after at least one tile has returned.
    await p.waitForFunction(()=>window.detectionTrace.some(e=>e.progress?.stage==='inference'&&e.progress.loaded>0))
    await click('停止')
    await ready()
    const stopped=(await trace()).at(-1)
    assert.equal(stopped.event,'terminate')
    await click('关闭窗口')
    await dialog.waitFor({state:'hidden'})
    await entry.click()
    await dialog.locator('.cp-detect-drop').waitFor()
    await choose('选择图像…',file)
    await dialog.getByRole('checkbox').waitFor()
    assert(await button('继续').isDisabled())
    await dialog.getByRole('checkbox').check()
    await click('继续')
    await ready()
    assert(!(await trace()).some(e=>e.worker===stopped.worker&&e.time>stopped.time),'停止后仍有旧线程消息')
    assert.match(await dialog.locator('.cp-detect-model summary').innerText(),/内置模型/)
    if(model==='original')await localModel(original)
  }
  const first=(await trace()).length
  await click('开始检测')
  await ready()
  await button('检查并修复').waitFor()
  const detected=(await trace()).slice(first).find(e=>e.event==='result'&&e.op==='detect')
  assert(detected,'没有来自检测线程的识别结果')
  const {blocked,repairSites}=detected.topology
  assert(typeof blocked==='boolean'&&Number.isInteger(repairSites)&&repairSites>=0)
  log.topology=detected.topology
  const solveExpected=!detected.paperOnly&&!blocked&&repairSites===0&&detected.canSolve
  assert.equal((await trace()).slice(first).some(e=>e.mode==='auto'),solveExpected)
  if(blocked)assert.equal(await button('精确求解').count(),0)
  if(!oracle&&!blocked&&await button('精确求解').isVisible()){
    await click('精确求解')
    await ready()
    assert((await trace()).slice(first).some(e=>e.mode==='manual'))
  }
  const events=(await trace()).slice(first)
  assert(events.some(e=>e.progress?.stage==='inference'&&e.progress.total>0&&e.progress.loaded===e.progress.total))
  assert(events.some(e=>e.progress?.stage==='compile'))
  assert(log.workers.some(u=>u.includes('cpDetect')),'浏览器没有创建独立检测线程')
  const resources=log.requests.map(([,path])=>path).filter(path=>/cpDetect|cp_detect|cp-detector|ort-wasm/.test(path))
  assert(resources.every(path=>path.startsWith(base.pathname)),resources.join(', '))
  assert(resources.some(r=>/ort-wasm.*\.wasm$/.test(r))&&resources.some(r=>/cp_detect.*\.wasm$/.test(r)))
  assert.equal(resources.some(r=>/model\.onnx$/.test(r)),model==='builtin')
  if(name==='blank'){
    const fold=JSON.parse(detected.fold)
    assert.equal(detected.paperOnly,true)
    assert.deepEqual(fold.edges_assignment,['B','B','B','B'])
    assert(!events.some(e=>e.op==='solve'))
    assert.match(await dialog.locator('.cp-detect-solve').innerText(),/只检测到纸边/)
    log.geometry={edges:4,paperOnly:true}
    await shot('detected')
    return
  }
  if(oracle){
    const fold=JSON.parse(detected.fold)
    log.geometry=compareOracle(oracle,fold)
    if(model==='builtin'){
      const score=log.geometry.agreement.find(s=>s.px===4)
      assert(score.referenceCovered>.97&&score.assignedReferenceCovered>.97&&score.candidateCovered>.9)
      assert(events.some(e=>e.progress?.stage==='boundary'&&e.progress.loaded===3))
    }
    log.oracle={...oracle.source,autoSolve:events.some(e=>e.mode==='auto'),status:await dialog.locator('.cp-detect-solve').innerText()}
    if(!blocked&&repairSites)assert(log.oracle.status.includes(repairSites+' 处拓扑问题'))
    assert.equal(detected.edges,fold.edges_vertices.length)
    write('oracle-detected',fold)
  }else log.geometry=measure(JSON.parse(detected.fold),sample)
  await shot('detected')
  const solutions=events.filter(e=>e.op==='solve'&&e.event==='result'&&e.fold)
  let solve=solutions.findLast(e=>e.ok)||solutions.at(-1)
  if(manual){
    const {chosen,summary}=await solveOracle({dialog,button,click,ready,trace,shot,detected,events,model,
      supplement:name==='oracle-supplement'})
    solve=chosen
    log.oracle.manual=summary
  }
  const review=name==='oracle'||name==='perspective'||name==='grid'
  const importSolution=manual||name==='cross'&&solve?.ok
  if(['cross','diagonal'].includes(name))assert(solve?.exact,'规则十字折痕应有通过校验的精确解')
  if(!manual&&solve?.fold){
    const raw=dialog.getByRole('radio',{name:'原始识别'})
    await raw.check()
    assert(await button('导入原始识别').isVisible())
    if(importSolution)await dialog.getByRole('radio',{name:solve.exact?'精确求解结果':'近似求解结果',exact:true}).check()
  }
  const selected=JSON.parse(importSolution?solve.fold:detected.fold)
  if(!manual&&!['cross','diagonal'].includes(name)&&!review){
    assertMatch(log.geometry)
    await click('关闭窗口')
    return
  }
  const title='独立识别-'+name
  await dialog.getByLabel('工程名称').fill(title)
  const width=dialog.getByLabel(/纸张边长/)
  assert.equal(Number(await width.inputValue()),300)
  const side=name==='perspective'||name==='cross'?240:300
  if(side!==300)await width.fill(String(side))
  const adopt=()=>review?click('检查并修复'):dialog.getByRole('button',{name:/^导入/}).click()
  if(manual)await click('检查并修复')
  else await adopt()
  if(old){
    await p.getByText('切换未保存的工程？',{exact:true}).waitFor()
    await click('取消',p)
    await button('检查并修复').waitFor()
    assert.equal(await editor.inputValue(),old.name)
    await adopt()
    await click('继续切换',p)
  }
  await dialog.waitFor({state:'hidden'})
  await p.locator('.document-name input:not([readonly]):visible').waitFor()
  assert.equal(await editor.inputValue(),title)
  const project=await save('editor')
  assert.equal(project.name,title)
  assert.deepEqual([project.paper.width,project.paper.height],[side,side])
  const normalized={segments:project.segments.map(({a,b,assignment})=>({a:a.map(v=>v/side),b:b.map(v=>v/side),assignment}))}
  assertTransferred(selected,normalized)
  if(oracle){
    const mm=i=>selected.vertices_coords[i].map(x=>x*side)
    const expected=selected.edges_vertices.map(([a,b],i)=>[mm(a),mm(b),selected.edges_assignment[i],selected.edges_foldAngle[i]])
    assert.deepEqual(project.segments.map(({a,b,assignment,angle})=>[a,b,assignment,angle]),expected)
  }
  if(manual){
    const submitted=(await trace()).filter(e=>e.event==='submit'&&e.op==='review')
    assert.deepEqual(submitted.map(e=>e.fold),[solve.fold,solve.fold],'检查副本和直接导入必须使用所选版本')
    assert.equal(project.segments.length,solve.edges)
  }
  assert((await trace()).some(e=>e.event==='result'&&e.op==='review'))
  log.adoption={title,side,review,version:name==='oracle-supplement'?'supplement':importSolution?'solution':'raw'}
  if(review){
    const bg=project.background
    assert(bg.visible&&bg.opacity===.5&&bg.dataUrl.startsWith('data:image/'))
    assert.deepEqual([bg.width,bg.height],[1024,1024])
    assert.deepEqual(bg.placement.axis,[side/960,0])
    assert.deepEqual(bg.placement.origin,[-side/30,-side/30])
  }else assert(!project.background)
  await shot('editor')
  if(old){
    await click('保存工程',p)
    await p.locator('.document-name .save-dot.saved').waitFor()
    await home()
    await button('打开折痕：'+title,p).waitFor()
    await click('打开折痕：'+old.name,p)
    await p.locator('.document-name input:not([readonly]):visible').waitFor()
    const restored=await save('restored')
    assert.equal(restored.name,old.name)
    assert.deepEqual(restored.segments,old.segments)
    assert.deepEqual(restored.paper,old.paper)
    assert.deepEqual(restored.background,old.background)
    await home()
    await click('打开折痕：'+title,p)
    await p.locator('.document-name input:not([readonly]):visible').waitFor()
    const reopened=await save('reopened')
    assert.equal(reopened.name,title)
    assert.deepEqual(reopened.segments,project.segments)
    assert.deepEqual(reopened.paper,project.paper)
    log.protected=true
  }
  if(oracle){
    log.oracle.editor=await verifyOracleEditor(p,project,review)
    // Wio's published browser smoke test is distinct from the older Python FOLD.
    log.oracle.matchesWio=detected.edges===95&&repairSites===6&&!log.oracle.autoSolve&&log.oracle.editor.visible===95
    write('oracle-summary',{model,geometry:log.geometry,topology:log.topology,...log.oracle})
    if(model==='original')assert(log.oracle.matchesWio,'兼容模型与上游的 95 条边 / 6 处修复点基准不一致')
  }else assertMatch(log.geometry)
}

async function crop(p,dialog,button,click,shot,ready){
  await click('调整裁剪')
  const {quad,width,height}=fixtures.perspective
  const pane=dialog.getByRole('img',{name:'原图'})
  await pane.scrollIntoViewIfNeeded()
  const loupe=p.getByTestId('cp-detect-crop-loupe')
  const labels=['左上角','右上角','右下角','左下角']
  const drag=async(index,x,y,inspect=false)=>{
    // The warning for a self-intersecting quad changes the modal's height.
    const rect=await pane.boundingBox()
    const handle=button(labels[index])
    const box=await handle.boundingBox()
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await p.mouse.down()
    await p.mouse.move(rect.x+rect.width*x/width,rect.y+rect.height*y/height,{steps:6})
    if(inspect){
      await loupe.waitFor()
      assert(await loupe.evaluate(canvas=>{
        const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
        return data.some((v,i)=>i%4===0&&v<140)
      }))
      await shot('loupe')
    }
    await p.mouse.up()
    await loupe.waitFor({state:'hidden'})
  }
  await drag(0,width*.75,height*.75)
  assert(await button('应用裁剪').isDisabled(),'交叉的四角不能提交')
  for(const [i,[x,y]] of quad.entries())await drag(i,x,y,i===0)
  const pts=()=>dialog.locator('.cp-detect-crop polygon').evaluate(el=>Array.from(el.points,p=>[p.x,p.y]))
  const initial=await pts()
  for(const [i,[x,y]] of initial.entries())assert(Math.hypot(x-quad[i][0],y-quad[i][1])<4,JSON.stringify(initial))
  await button(labels[0]).press('ArrowRight')
  assert(Math.abs((await pts())[0][0]-initial[0][0]-1)<.01)
  await button(labels[0]).press('ArrowLeft')
  await click('应用裁剪')
  await ready()
  const corrected=dialog.getByRole('img',{name:'矫正后的折痕图像预览'})
  assert(await corrected.evaluate(canvas=>{
    const ctx=canvas.getContext('2d')
    if(canvas.width!==1024||canvas.height!==1024)return false
    // Red horizontal, blue upper vertical, red lower vertical.
    return [[180,512,0],[812,512,0],[512,180,2],[512,812,0]].every(([x,y,channel])=>{
      const {data}=ctx.getImageData(x-6,y-6,13,13)
      return data.some((v,i)=>i%4===channel&&v>data[i+2-2*channel]+75)
    })
  }),'矫正图未还原横竖线')
  await shot('rectified')
}
