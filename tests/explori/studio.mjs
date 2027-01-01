// Run after the production web build: node tests/explori/studio.mjs [search|draw|repair|switch|simulation|interrupt|all]
import {preview} from 'vite'
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

const here=path.resolve(import.meta.dirname,'../..')
const build=path.resolve(here,process.env.EXPLORI_WEB_DIST||'build/web')
const output=path.resolve(here,process.env.EXPLORI_UI_DIR||'.runtime/explori-ui')
const tasks={search,draw,repair,switch:switchTools,simulation,interrupt}
const scenario=process.argv[2]||'all'
assert(scenario==='all'||Object.hasOwn(tasks,scenario),'未知场景 '+scenario)
assert(fs.existsSync(path.join(build,'explori/catalog.json')),'请设置 EXPLORI_WEB_DIST 指向带检索库的生产构建')
fs.mkdirSync(output,{recursive:true})
const folder=fs.mkdtempSync(path.join(output,scenario+'-'))
process.env.TMP=process.env.TEMP=process.env.TMPDIR=folder
const {chromium}=createRequire(import.meta.url)(process.env.EXPLORI_PLAYWRIGHT||'playwright')
const server=await preview({mode:'web',build:{outDir:build},preview:{host:'127.0.0.1',port:0,strictPort:false},logLevel:'error'})
const url=server.resolvedUrls.local[0],origin=new URL(url).origin
const results={url,build,scenarios:{}}
console.log('证据目录',folder)
let browser
try{
  browser=await chromium.launch({channel:'msedge',headless:true})
  results.browser=browser.version()
  for(const name of scenario==='all'?Object.keys(tasks):[scenario]){
    const context=await browser.newContext({viewport:{width:1500,height:960},acceptDownloads:true})
    const log=results.scenarios[name]={events:[],errors:[],requests:[],failed:[],warnings:[]}
    const page=await context.newPage()
    const ui=workspace(page,name,log)
    try{
      page.setDefaultTimeout(20000)
      page.on('pageerror',e=>log.errors.push(e.message))
      page.on('console',e=>{if(['warning','error'].includes(e.type()))log.warnings.push(e.text().slice(0,300))})
      context.on('requestfailed',r=>log.failed.push([r.url(),r.failure()?.errorText]))
      context.on('response',r=>{if(r.status()>=400)log.errors.push(r.status()+' '+r.url())})
      await context.route(/^https?:/,route=>{
        const address=new URL(route.request().url())
        log.requests.push(address.pathname)
        if(address.origin!==origin){log.errors.push('外部请求 '+address.origin);return route.abort()}
        return route.continue()
      })
      await ui.enter()
      await tasks[name](ui)
      assert.deepEqual(log.errors,[])
      log.passed=true
    }catch(e){
      await ui.shot('failure').catch(()=>{})
      log.failure=String(e.stack??e)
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

function workspace(p,name,log){
  const board=p.locator('.ex-board:visible'),actions=p.locator('.ex-actions:visible')
  const sk=board.locator('svg[aria-label="树形图编辑器"]')
  const shelf=board.locator('.ex-shelf button')
  const modes=board.getByRole('group',{name:'候选视图'})
  const detail=board.locator('.ex22-board svg[aria-label]')
  const get=(label,at=board)=>at.getByRole('button',{name:label,exact:true}).filter({visible:true})
  const click=(label,at)=>get(label,at).click()
  const tab=label=>p.locator('.workspace-tab:visible').filter({hasText:label}).click()
  const note=(...parts)=>{log.events.push(parts);console.log(name,...parts)}
  const shot=async label=>{
    const toast=p.locator('.toast button:visible').first()
    if(await toast.isVisible())await toast.click({timeout:700}).catch(()=>{})
    await p.mouse.move(7,7)
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    const base=path.join(folder,name+'-'+label)
    await p.screenshot({path:base+'.png'})
    fs.writeFileSync(base+'.txt',await p.locator('body').innerText())
  }
  const ready=async()=>{
    await shelf.first().or(board.locator('.ex-status[data-error=true]')).first().waitFor({timeout:0})
    assert.equal(await board.locator('.ex-status[data-error=true]').count(),0,await board.locator('.ex-status').innerText())
    await board.locator('.ex-choice .ex-check').waitFor()
    const header=await board.locator('.ex-results header').innerText()
    const ids=await shelf.evaluateAll(els=>els.map(el=>el.title.split(' ')[0]))
    note('检索完成',header,ids)
    return ids
  }
  const enter=async()=>{
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await tab('创作工具')
    await p.locator('[data-launch=explori]').click()
    await board.waitFor()
    const t=Date.now(),ids=await ready()
    note('默认检索耗时',Date.now()-t)
    assert.equal(ids.length,8)
    assert.equal(new Set(ids).size,8)
    assert.equal(await sk.locator('[data-node]').count(),5)
    assert(log.requests.some(r=>r.endsWith('/explori/catalog.json')))
    assert(log.requests.some(r=>r.endsWith('/explori/vectors.bin')))
    assert(log.requests.some(r=>r.includes('/explori/patterns-')))
    await shot('default')
  }
  const file=async(label,kind='')=>{
    if(kind)await click('导出…',actions)
    const event=p.waitForEvent('download')
    if(kind)await p.locator('dialog[open] .ex-downloads button').filter({hasText:kind}).click()
    else await click('保存设计',actions)
    const d=await event
    const dest=path.join(folder,name+'-'+label+'-'+path.basename(d.suggestedFilename()))
    await d.saveAs(dest)
    const text=fs.readFileSync(dest,'utf8')
    assert(text.trim().length)
    note('文件',label,d.suggestedFilename(),fs.statSync(dest).size)
    return {dest,text,json:/\.(json|fold)$/i.test(dest)?JSON.parse(text):undefined}
  }
  const load=async(dest,replace=false)=>{
    const pick=p.waitForEvent('filechooser')
    await click('打开',actions)
    await (await pick).setFiles(dest)
    if(replace)await click('放弃修改并继续',p.locator('dialog[open]'))
    await actions.locator('button:not(:disabled)').filter({hasText:'打开'}).waitFor()
    assert.equal(await board.locator('[role=alert]').count(),0,await board.locator('.ex-status').innerText())
  }
  const put=async(label,value)=>{
    const field=board.getByLabel(label,{exact:true})
    await field.fill(String(value));await field.press('Enter')
  }
  return {p,board,actions,sk,shelf,modes,detail,get,click,tab,note,shot,ready,enter,file,load,put}
}

// The production catalogue includes 100 topology-5 records outside the initial filter.
async function search({p,board,shelf,modes,detail,click,get,ready,file,shot,put}){
  const first=(await file('default')).json
  assert.equal(first.format,'origami-explori')
  assert.equal(first.choice.id,'917ca79d562bb3af31c2')
  assert.equal(first.query.groups.length,9)
  const thumbnails=board.getByRole('group',{name:'缩略图类型'})
  for(const [kind,view,stroke] of [['排布','排布','tile'],['骨架','骨架','branch'],['折痕','折痕图','M']]){
    await click(kind,thumbnails)
    assert.equal(await shelf.locator('svg.ex22-thumb').count(),8)
    assert(await shelf.first().locator('path[data-stroke="'+stroke+'"]').count())
    await click(view,modes)
    assert(await detail.locator('path[data-stroke="'+stroke+'"]').count())
    if(kind==='骨架'){
      await detail.press('PageDown')
      const length=await board.locator('.ex22-readout').innerText()
      assert.equal(Number(length.split('枝长 ')[1]),first.choice.tree[0][2])
    }
    await shot(kind)
  }
  // Select a non-axis-aligned crease. Compare its screen readout with the
  // saved original material endpoints, independently of the camera.
  const i=first.choice.cp.findIndex(([k,x,y,u,v])=>k!==1&&Math.abs(x-u)>.01&&Math.abs(y-v)>.01&&Math.abs(Math.abs(u-x)-Math.abs(v-y))>.01)
  assert(i>=0)
  for(let n=0;n<=i;n++)await detail.press('PageDown')
  const [,x,y,u,v]=first.choice.cp[i]
  const angle=(Math.atan2(v-y,u-x)*180/Math.PI+180)%180
  const readout=await board.locator('.ex22-readout').innerText()
  const [,mm,deg]=readout.match(/([\d.]+) mm · ([\d.]+)°/)
  assert(Math.abs(Number(mm)-Math.hypot(u-x,v-y)*first.paperWidth)<.006)
  assert(Math.abs(Number(deg)-angle)<.006)
  await shot('measurement')
  await shelf.nth(1).click()
  const second=(await file('second')).json
  assert.notEqual(second.choice.id,first.choice.id)
  assert.deepEqual(second.tree,first.tree)
  await shelf.nth(1).press('ArrowRight')
  const third=(await file('third')).json
  assert.equal((await shelf.nth(2).getAttribute('title')).split(' ')[0],third.choice.id)
  await click('用候选树再搜');await ready()
  const reused=(await file('reused','树形图 · JSON')).json
  assert.deepEqual(reused.edges.map(e=>[e.u,e.v]),third.choice.tree.map(e=>e.slice(0,2)))
  reused.edges.forEach((e,i)=>assert(Math.abs(e.length-third.choice.tree[i][2])<1e-8))
  await shot('reused')
  await click('全选');await ready()
  assert.match(await board.locator('.ex-results header').innerText(),/7,?422/)
  await click('清空选择')
  assert(await get('检索相近基形').isDisabled())
  assert.equal(await shelf.count(),0)
  assert.match(await board.locator('.ex-status').innerText(),/至少选择/)
  await shot('empty-filter')
  await click('拓扑 2 · 对角');await ready()
  await put('返回数量',3)
  assert.equal((await ready()).length,3)
  assert.match(await board.locator('.ex-results header').innerText(),/已比较 50 份/)
  const part=(await file('filtered')).json
  assert.deepEqual(part.query.groups,['2-diag'])
  assert.equal(part.choice.symmetry,'diag')
  assert.equal(part.choice.n,2)
  await shot('filtered')
  for(const width of [1050,760]){
    await p.setViewportSize({width,height:760})
    await shot('width-'+width)
    if(await get('检索设置').isVisible()){
      await click('检索设置')
      await shot('options-'+width)
      await click('收起设置')
    }
  }
}

async function draw({p,board,sk,shelf,click,ready,file,shot,put}){
  await board.getByLabel('自动检索').uncheck()
  await click('清空树图')
  assert.equal(await sk.locator('[data-node]').count(),1)
  await sk.locator('[data-node]').click()
  const box=await sk.boundingBox()
  await p.keyboard.down('Shift')
  try{
    for(const [x,y] of [[.2,.24],[.78,.25],[.76,.78],[.23,.74]]){
      await p.mouse.click(box.x+box.width*x,box.y+box.height*y)
    }
  }finally{await p.keyboard.up('Shift')}
  const branches=sk.locator('g[data-edge]')
  assert.equal(await branches.count(),4)
  assert.equal(await shelf.count(),0)
  const manual=(await file('manual','树形图 · JSON')).json
  assert(manual.edges.every(e=>e.u===0))
  await click('撤销');assert.equal(await branches.count(),3)
  await click('重做');assert.equal(await branches.count(),4)
  assert.deepEqual((await file('redo','树形图 · JSON')).json,manual)
  const line=branches.first().locator('line.ex-hit')
  const mid=await line.evaluate(el=>{
    const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]
  })
  await p.mouse.click(...mid)
  await put('枝长',3.25)
  const resized=(await file('resized','树形图 · JSON')).json
  assert(Math.abs(resized.edges[0].length-3.25)<1e-8)
  await click('平分枝');assert.equal(await branches.count(),5)
  await p.keyboard.press('Control+z')
  assert.equal(await branches.count(),4)
  await click('检索相近基形');await ready()
  await shot('drawn')
  const saved=await file('drawn')
  assert.equal(saved.json.tree.nodes.length,5)
}

async function repair({p,board,actions,modes,detail,click,get,file,shot,load,note,tab}){
  const original=(await file('original')).json
  const {cp}=original.choice
  assert.equal(cp.filter(([k])=>k===0).length,3)
  assert(await get('三维模拟',actions).isDisabled())
  await click('导出…',actions)
  const dialog=p.locator('dialog[open]')
  assert(await dialog.locator('button').filter({hasText:'折痕图 · CP'}).isDisabled())
  await shot('blocked-cp')
  await p.keyboard.press('Escape')
  const raw=(await file('original','折痕图 · FOLD')).json
  assert.equal(raw.edges_assignment.filter(k=>k==='U').length,3)
  const verdict=board.locator('.ex-check p')
  const verify=async(label,level,at=board)=>{
    const time=Date.now()
    await click(label,at)
    await board.locator('.ex-status button').filter({hasText:'停止计算'}).waitFor({state:'hidden',timeout:0})
    const content=await verdict.innerText()
    note(label,Date.now()-time,content)
    assert.equal(await verdict.getAttribute('data-level'),level,await board.locator('.ex-status').innerText())
    await shot(label)
  }
  const legend=board.locator('.ex22-key')
  const sides=board.getByRole('group',{name:'观察面'})
  const visible=detail.locator('g.ex22-visible')
  const projection=async()=>{
    assert.equal(await visible.count(),0)
    assert.match(await legend.innerText(),/面投影.*未显示遮挡关系/)
    assert(await detail.locator('path[d]').count()>0)
  }
  assert.equal(await verdict.getAttribute('data-level'),null)
  await verify('折后','unknown',modes)
  await projection()
  assert.equal(await sides.count(),0)
  assert.match(await legend.innerText(),/层序未确认/)
  assert.match(await verdict.innerText(),/含未定山谷/)
  await click('折痕图',modes)
  await verify('核验原图','unknown')
  await verify('只补未定','no-solution')
  assert.deepEqual((await file('kept')).json,original)
  await verify('重配山谷','solved')
  assert.match(await verdict.innerText(),/峰值 12 层 · 38 区/)
  assert(await get('三维模拟',actions).isEnabled())
  const saved=await file('assigned')
  const {assigned,paperWidth}=saved.json
  assert.deepEqual(saved.json.choice,original.choice)
  assert.deepEqual(assigned.map(line=>line.slice(1)),cp.map(line=>line.slice(1)))
  assert.equal(assigned.filter(([k])=>!k).length,0)
  assert.equal(assigned.filter(([k],i)=>cp[i][0]!==k).length,12)
  const fold=(await file('fixed','折痕图 · FOLD')).json
  assert(!fold.edges_assignment.includes('U'))
  assert.deepEqual(fold.vertices_coords,raw.vertices_coords)
  assert.deepEqual(fold.edges_vertices,raw.edges_vertices)
  const text=(await file('fixed','折痕图 · CP')).text
  const lines=text.trim().split(/\r?\n/).map(row=>row.split(/\s+/).map(Number))
  assert.deepEqual(lines,assigned.map(([k,...coords])=>[k,...coords.map(v=>v*paperWidth)]))
  await click('折后',modes)
  assert.match(await legend.innerText(),/层序有解/)
  assert.equal(await get('正面',sides).getAttribute('aria-pressed'),'true')
  await shot('folded')
  // Zoom changes the viewport, not the exact material paths, exposed face
  // numbers, front/back paper colours or the order in which they are drawn.
  const layerPaths=()=>visible.locator('path').evaluateAll(paths=>paths.map(path=>({
    face:path.dataset.face,front:path.dataset.front,fill:getComputedStyle(path).fill,
    d:path.getAttribute('d'),rule:path.getAttribute('fill-rule')
  })))
  const bySide={}
  for(const [label,side] of [['正面','front'],['背面','back']]){
    await click(label,sides)
    assert.equal(await visible.getAttribute('data-side'),side)
    const frame=detail.locator(':scope > g[transform]').first()
    const initial=await frame.getAttribute('transform')
    const paths=await layerPaths()
    assert(paths.length>0&&paths.every(row=>/^\d+$/.test(row.face)&&['true','false'].includes(row.front)&&
      row.rule==='nonzero'&&row.fill!=='none'&&row.d?.length&&!/NaN|Infinity/.test(row.d)))
    bySide[side]=paths
    note('观察面',label,paths.map(({face,front})=>[face,front]))
    if(side==='back')assert.match(await visible.getAttribute('transform'),/scale\(-1 1\)/)
    await shot('folded-'+side)
    for(const [button,zoom] of [['缩小预览','80%'],['适配预览','100%'],['放大预览','125%'],['适配预览','100%']]){
      await click(button)
      assert.equal(await get('适配预览').innerText(),zoom)
      assert.equal((await frame.getAttribute('transform'))===initial,zoom==='100%')
      assert.equal(await visible.getAttribute('data-side'),side)
      assert.deepEqual(await layerPaths(),paths)
      if(zoom==='125%')await shot('zoom-'+side)
    }
  }
  assert.notDeepEqual(bySide.front,bySide.back)
  fs.writeFileSync(path.join(folder,'visible.json'),JSON.stringify(bySide,null,2))
  await click('透视',sides)
  await projection()
  assert.match(await legend.innerText(),/层序有解/)
  await shot('projection')
  await click('正面',sides)
  assert.deepEqual(await layerPaths(),bySide.front)
  await click('折痕图',modes)
  await click('恢复原图')
  assert.deepEqual((await file('original-again')).json,original)
  await click('清空树图')
  await load(saved.dest,true)
  await board.getByText('山谷副本',{exact:true}).first().waitFor()
  assert.equal(await verdict.getAttribute('data-level'),null)
  assert.deepEqual((await file('reopened')).json,saved.json)
  await shot('reopened')
  await verify('核验副本','solved')
  await click('折后',modes)
  await click('背面',sides)
  assert.deepEqual(await layerPaths(),bySide.back)
  await click('正面',sides)
  assert.deepEqual(await layerPaths(),bySide.front)
  const project=(await file('copy','折痕工程 · JSON')).json
  await click('送到折痕编辑',actions)
  await p.locator('.fold-dock .fold-run:visible,dialog[open]').first().waitFor()
  if(await dialog.count())await click('继续切换',dialog)
  await p.locator('.fold-dock .fold-run:visible').waitFor()
  await shot('editor')
  const ready=p.waitForEvent('download')
  await p.keyboard.press('Control+Shift+S')
  const download=await ready
  const dest=path.join(folder,'editor.zcp')
  await download.saveAs(dest)
  const editor=JSON.parse(fs.readFileSync(dest,'utf8'))
  assert.deepEqual(editor.segments,project.segments)
  assert.deepEqual(editor.paper,project.paper)
  await tab('创作工具')
  await p.locator('[data-launch=explori]').click()
  await board.waitFor()
  assert.deepEqual((await file('returned')).json,saved.json)
}

async function switchTools({p,board,actions,click,tab,ready,file,load,put,shot}){
  await click('双分叉');await ready()
  await put('纸宽 (mm)',225)
  const edited=(await file('before')).json
  assert.equal(edited.tree.nodes.length,8)
  assert.ok(edited.choice)
  assert.equal(edited.paperWidth,225)
  // Hide/show without editing the query. A redundant second index load used
  // to remove the chosen CP between cancelling Open and saving the draft.
  const redundant=[]
  const record=request=>{if(request.url().endsWith('/explori/catalog.json'))redundant.push(request.url())}
  p.on('request',record)
  const tools=p.locator('.gen-tools:visible')
  await click('横向四字生成',tools)
  await board.waitFor({state:'hidden'})
  await shot('digits')
  await click('22.5° 树形图',tools)
  await ready()
  assert.deepEqual((await file('after-tool')).json,edited)
  await tab('基础形设计')
  const design=p.locator('.design-workspace:visible')
  await click('创意骨架',design)
  const pop=p.locator('.co-inspiration:visible')
  await click('三叉',pop)
  await click('新建骨架副本',pop)
  await design.locator('.co-studio').waitFor()
  const saveBase=async label=>{
    const pending=p.waitForEvent('download')
    await p.keyboard.press('Control+Shift+S')
    const download=await pending
    const dest=path.join(folder,label+'.design.json')
    await download.saveAs(dest)
    return {dest,source:fs.readFileSync(dest,'utf8')}
  }
  const prior=await saveBase('prior')
  await tab('创作工具')
  await p.locator('[data-launch=explori]').click()
  await ready()
  assert.deepEqual((await file('after-workspace')).json,edited)
  // Cancel the first replacement and then import the very same locally
  // generated design as a new tree. Neither path may edit its source.
  const picker=p.waitForEvent('filechooser')
  await click('打开',actions)
  await (await picker).setFiles(prior.dest)
  await click('返回编辑',p.locator('dialog[open]'))
  assert.deepEqual((await file('cancelled')).json,edited)
  await p.waitForTimeout(260)
  p.off('request',record)
  assert.deepEqual(redundant,[])
  assert.deepEqual((await file('after-cancel')).json,edited)
  await load(prior.dest,true)
  await ready()
  const imported=(await file('import','树形图 · JSON')).json
  const old=JSON.parse(prior.source)
  assert.deepEqual(imported.edges.map(e=>[e.u,e.v]),old.model.design.tree.edges.map(e=>[e.n1,e.n2]))
  imported.edges.forEach((e,i)=>assert(Math.abs(e.length-old.model.design.tree.edges[i].length)<1e-8))
  await shot('imported')
  await click('清空树图')
  await tab('基础形设计')
  await design.locator('.co-studio').waitFor()
  assert.equal((await saveBase('after')).source,prior.source)
  assert.equal(fs.readFileSync(prior.dest,'utf8'),prior.source)
  await shot('original-intact')
}
async function simulation({p,board,actions,get,click,note,shot,file,tab}){
  assert(await get('三维模拟',actions).isDisabled())
  await click('重配山谷')
  await board.locator('.ex-check [data-level="solved"]').waitFor()
  const before=(await file('before')).json
  const svg=await file('diagram','矢量图 · SVG')
  assert.equal((svg.text.match(/<line /g)||[]).length,before.assigned.length)
  await click('三维模拟',actions)
  const prompt=p.locator('dialog[open]')
  const host=p.locator('.simulation-view:visible iframe')
  await host.or(prompt).first().waitFor()
  if(await prompt.count())await click('继续切换',prompt)
  await host.waitFor()
  const view=p.frameLocator('.simulation-view:visible iframe')
  await view.locator('canvas:visible').first().waitFor()
  const count=before.assigned.filter(([k])=>k===2||k===3).length
  await p.getByText('对比 '+count+' 条驱动折痕。',{exact:false}).first().waitFor()
  const info=await p.locator('body').innerText()
  assert.match(info,/已载入/)
  note('模拟视图',info.slice(-500))
  await shot('simulation')
  await tab('创作工具')
  const entry=p.locator('[data-launch=explori]')
  if(await entry.isVisible())await entry.click()
  await board.waitFor()
  assert.deepEqual((await file('retained')).json,before)
}
async function interrupt({p,board,modes,click,ready,file,shot,put,note}){
  await click('全选')
  await ready()
  await click('清空选择')
  await click('拓扑 5 · 中轴')
  await ready()
  await put('返回数量',100)
  const ids=await ready()
  assert.equal(ids.length,43)
  const big=board.locator('.ex-shelf button[title^="455b39ee1e90953798cf"]')
  await big.click()
  const source=(await file('large')).json
  assert.equal(source.choice.cp.length,2195)
  await click('折后',modes)
  await board.locator('.ex-check p[data-level=unknown]').waitFor()
  await board.locator('.ex22-faces').waitFor()
  await shot('projection')
  for(const action of ['stop','escape']){
    await click('重配山谷')
    const stop=board.getByRole('button',{name:'停止计算',exact:true})
    await stop.waitFor()
    const t=Date.now()
    if(action==='stop')await stop.click()
    else await p.keyboard.press('Escape')
    await stop.waitFor({state:'hidden'})
    assert.match(await board.locator('.ex-status').innerText(),/已停止/)
    assert.deepEqual((await file(action+'-preserved')).json,source)
    note(action,'取消至复核用时',Date.now()-t)
  }
  await click('折痕图',modes)
  await click('全选')
  await ready()
  await put('返回数量',8)
  await ready()
  await click('重配山谷')
  await board.locator('.ex-check p[data-level=solved]').waitFor()
  await shot('after-stop')
}


