// ORI_PLAYWRIGHT may point to an installed Playwright package.
// node tests/ori-web/pr2-workflows.mjs [web-dist]
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import path from 'node:path'
import {preview} from 'vite'

const root=path.resolve(import.meta.dirname,'../..')
const build=path.resolve(root,process.argv[2]||process.env.ORI_WEB_DIST||'build/web')
assert(fs.existsSync(path.join(build,'index.html')),'请传入已构建的网页版目录')
const output=path.join(root,'.runtime/pr2-merge-0102/webqa')
fs.mkdirSync(output,{recursive:true})
const folder=fs.mkdtempSync(path.join(output,'edge-'))
process.env.TEMP=process.env.TMP=process.env.TMPDIR=folder
console.log('证据目录',folder)
const {chromium}=createRequire(import.meta.url)(process.env.ORI_PLAYWRIGHT||process.env.PW||'playwright')
const base='/origami-workbench/'
const server=await preview({root,configFile:false,mode:'web',base,build:{outDir:build},
  preview:{host:'127.0.0.1',port:0},logLevel:'error'})
const url=server.resolvedUrls.local[0],report={url,build,cases:{}}
const button=(area,name)=>area.getByRole('button',{name,exact:true})
let browser
try{
  assert.equal(new URL(url).pathname,base)
  browser=await chromium.launch({channel:'msedge',headless:true})
  report.browser=browser.version()
  for(const run of [icons,guide,detectionTitle,workspaces,box]){
    const context=await browser.newContext({locale:'zh-CN',viewport:{width:1500,height:960},serviceWorkers:'block'})
    const page=await context.newPage(),log=report.cases[run.name]={errors:[]}
    const shot=()=>page.screenshot({path:path.join(folder,run.name+'.png')})
    page.setDefaultTimeout(20000)
    page.on('pageerror',e=>log.errors.push(e.message))
    context.on('response',r=>{if(r.status()>=400)log.errors.push(r.status()+' '+r.url())})
    await context.routeWebSocket(/.*/,ws=>{log.errors.push(ws.url());return ws.close()})
    await context.route(/^https?:/,route=>{
      const r=route.request()
      if(r.method()==='GET'&&r.url().startsWith(url)&&!r.url().includes('/api/'))return route.continue()
      log.errors.push(r.method()+' '+r.url())
      return route.abort()
    })
    try{
      await page.goto(url,{waitUntil:'domcontentloaded'})
      await page.locator('.workspace-tab:visible').first().waitFor()
      await run(page,log)
      await shot()
      assert.deepEqual(log.errors,[])
      log.passed=true
      console.log(run.name,'通过')
    }catch(error){
      log.failure=String(error.stack||error)
      console.error(run.name,log.failure.slice(0,700))
      await shot().catch(()=>{})
      process.exitCode=1
    }finally{
      await context.close()
      fs.writeFileSync(path.join(folder,'report.json'),JSON.stringify(report,null,2))
    }
  }
}finally{
  await browser?.close()
  await server.close()
}

async function icons(page,log){
  // Edge does not normally request an Apple home-screen icon. Follow both real
  // link targets, including the deployment prefix, and decode the responses.
  const rels=['icon','apple-touch-icon']
  log.links=await page.evaluate(rels=>rels.map(rel=>document.querySelector('link[rel~="'+rel+'"]')?.href??null),rels)
  assert.deepEqual(log.links,[url+'favicon.png',url+'apple-touch-icon.png'])
  for(const [i,href] of log.links.entries()){
    const icon=log[rels[i]]=await page.evaluate(async href=>{
      const response=await fetch(href,{redirect:'error'})
      const blob=await response.blob(),image=await createImageBitmap(blob)
      const {width,height}=image
      image.close()
      return {status:response.status,type:blob.type,width,height}
    },href)
    assert.deepEqual(icon,{status:200,type:'image/png',width:256,height:256})
  }
}

async function guide(page,log){
  await button(page,'帮助').click()
  await button(page,'使用帮助与版本').click()
  const guide=page.getByRole('dialog',{name:/使用指南/})
  const body=await guide.locator('.ui-dialog-body').innerText()
  log.intro=body.split('使用教程')[0]
  log.links=await guide.getByRole('link').evaluateAll(links=>links.map(a=>({href:a.href,target:a.target,rel:[...a.relList]})))
  log.obsolete=body.match(/(?:图片自动识别|图像检测|自动预折)[^。\n]*尚未提供/g)??[]
  const project=log.links.find(a=>a.href==='https://github.com/kk-aau/origami-workbench')
  assert(project&&log.intro.includes(project.href),'指南开头缺少工坊项目地址')
  assert.equal(project.target,'_blank')
  assert(project.rel.includes('noreferrer'))
  assert.match(log.intro,/自动预折/)
  assert.match(log.intro,/图像检测\s*CP/)
  assert.deepEqual(log.obsolete,[])
  assert.match(body,/图像检测[^。\n]*测试/)
  await guide.getByRole('tab',{name:/导入与预折/}).click()
  const tutorial=await guide.getByRole('tabpanel').innerText()
  for(const term of ['从图像检测 CP','基础形设计','立体骨架','自动预折'])assert(tutorial.includes(term),term)
}

async function detectionTitle(page,log){
  await button(page,'从图像检测 CP').click()
  log.title=await page.getByRole('dialog',{name:/从图像检测 CP/}).getByRole('heading',{level:2}).innerText()
  assert.match(log.title,/测试版/)
}

async function workspaces(page,log){
  await button(page,'自动预折').click()
  await page.locator('.precrease-workspace:visible').waitFor()
  await button(page,'基础形设计').click()
  const app=page.locator('.design-workspace:visible')
  const methods=app.locator('.design-methods')
  await methods.waitFor()
  log.methods=await methods.getByRole('button').allInnerTexts()
  for(const name of ['立体骨架','TreeMaker','Box Pleating']){
    const entry=methods.getByRole('button').filter({hasText:name})
    await entry.waitFor()
    assert(await entry.isEnabled(),name)
  }
  await methods.getByRole('button',{name:/立体骨架/}).click()
  await app.locator('.co-studio:visible').waitFor()
}

async function box(page,log){
  await button(page,'基础形设计').click()
  const app=page.locator('.design-workspace:visible'),result=app.locator('.design-result')
  await button(app,'方格示例').click()
  await button(app,'优化布局').click()
  await result.getByText('完整折痕图已生成',{exact:true}).waitFor()
  log.optimized=await result.innerText()
  await button(app,'生成折痕图').click()
  await result.getByText(/折痕图已生成，共 29 条折痕与边界/).waitFor()
  log.built=await result.innerText()
  assert.equal(await button(app,'折痕图').getAttribute('aria-pressed'),'true')
  assert.deepEqual(await app.getByRole('alert').allInnerTexts(),[])
  const [download]=await Promise.all([page.waitForEvent('download'),button(app,'导出 CP').click()])
  const file=path.join(folder,'box.zcp')
  await download.saveAs(file)
  const cp=JSON.parse(fs.readFileSync(file,'utf8'))
  log.count=cp.segments.length
  log.signature=createHash('sha256').update(JSON.stringify(cp.segments.map(({a,b,assignment,angle})=>[a,b,assignment,angle]))).digest('hex')
  assert.equal(cp.metadata.baseDesign.kind,'box')
  assert.deepEqual(cp.paper,{width:400,height:400})
  assert.equal(log.count,29)
  verifyBox(cp.segments)
}

// PR #2 (2996dcd4), 方格示例 → 优化布局 → 生成折痕图. Coordinates A–Q are
// in 1/84 paper units. Edge direction and ordering are immaterial.
function verifyBox(segments){
  const points=[[0,0],[0,14],[0,42],[0,84],[14,0],[35,21],[42,42],[42,84],[50,36],
    [56,0],[56,28],[70,56],[70,84],[84,0],[84,28],[84,70],[84,84]]
  function vertex(p){
    assert.equal(p.length,2)
    const i=points.findIndex(v=>v.every((c,k)=>Number.isFinite(p[k])&&Math.abs(p[k]-400*c/84)<1e-9))
    assert(i>=0,'非预期端点 '+p)
    return String.fromCharCode(65+i)
  }
  const edges={B:[],M:[],A:[]}
  for(const {a,b,assignment,angle} of segments){
    assert(Object.hasOwn(edges,assignment))
    assert.equal(angle,assignment==='M'?-180:0)
    edges[assignment].push([vertex(a),vertex(b)].sort().join(''))
  }
  assert.equal(edges.B.sort().join(' '),'AB AE BC CD DH EJ HM JN MQ NO OP PQ')
  assert.equal(edges.M.sort().join(' '),'BE DG EF FG FI FK GL IL KL LP MP')
  assert.equal(edges.A.sort().join(' '),'CG GH GI IK JK KO')
}
