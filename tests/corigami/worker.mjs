// node --test tests/corigami/worker.mjs
// CORIGAMI_PLAYWRIGHT may point to an existing Playwright installation.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import test from 'node:test'

const { chromium } = createRequire(import.meta.url)(process.env.CORIGAMI_PLAYWRIGHT || 'playwright')
const assets = new URL('../../public/corigami/', import.meta.url)
const lock = JSON.parse(readFileSync(new URL('../../scripts/corigami-runtime.lock.json', import.meta.url)))
const allowed = new Set(['worker.js', 'bootstrap.py', 'bp_pipeline.zip', 'engine.py', 'shaping.py', 'layout.py', 'tuning.py',
  ...Object.keys(lock.runtime).map(file => 'runtime/' + file)])
const csp = "default-src 'self'; script-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'"

function serve(req, res) {
  const file = req.url.slice('/corigami/'.length)
  res.setHeader('Content-Security-Policy', file === 'worker.js'
    ? csp.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'") : csp)
  if (req.url === '/') return res.writeHead(200, {'Content-Type':'text/html'}).end('<body></body>')
  if (!req.url.startsWith('/corigami/') || !allowed.has(file)) return res.writeHead(404).end()
  const type = file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') ? 'text/javascript'
    : file.endsWith('.json') ? 'application/json' : 'application/octet-stream'
  res.writeHead(200, {'Content-Type':type}).end(readFileSync(new URL(file, assets)))
}

function tree(lengths = [3, 3, 3]) {
  return {
    nodes: [[100, 100], [100, 10], [10, 180], [190, 180]].map(([x, y], i) =>
      ({id:i + 1, name:String(i + 1), x, y, z:0})),
    edges: lengths.map((length, i) => ({n1:1, n2:i + 2, length, width:1})),
    root:1, nextId:5,
  }
}

const op = (kind, at, angle, target = 's1_3') => ({id:kind, kind, target, at, angle, enabled:true})
const pose = op('pose', 0, 0, '')
const bend = op('bend', 0.25, 45)
const crimp = op('crimp', 0.3, 35)

test('COrigami 离线 Worker 从自绘骨架求解，取消、整形失败后均可继续计算', async t => {
  const server = createServer(serve)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch({channel:'msedge', headless:true})
  t.after(() => browser.close())
  const page = await browser.newPage()
  const external = [], paths = []
  await page.context().route('**', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) {
      external.push(url.href)
      return route.abort()
    }
    if (url.pathname.startsWith('/corigami/')) paths.push(url.pathname)
    return route.continue()
  })
  await page.goto(origin)
  assert.deepEqual(paths, [])
  const spawn = () => page.evaluateHandle(() => new Worker('/corigami/worker.js'))
  let worker = await spawn()
  let nextId = 0
  function send(operations, params = {}, stop = false) {
    const input = {tree:tree(), strategy:'stack', operations, ...params}
    return worker.evaluate((w, {request, stop}) => new Promise((resolve, reject) => {
      const stages = []
      w.onerror = e => reject(new Error(e.message))
      w.onmessage = ({data}) => {
        if (data.id !== request.id) return reject(new Error('收到其他任务的结果'))
        if (data.type === 'progress') {
          stages.push(data.stage)
          if (!stop) return
          w.terminate()
        }
        resolve({...data, stages})
      }
      w.postMessage(request)
    }), {request:{id:++nextId, type:'run', input}, stop})
  }
  const cancelled = await send([], {}, true)
  assert.equal(cancelled.stage, 'loading')
  worker = await spawn()
  const runs = []
  async function run(operations, params) {
    const {type, result, message, stages} = await send(operations, params)
    assert.equal(type, 'result', message)
    assert.ok(stages.includes('prepare'))
    if (stages.includes('reuse')) {
      assert.ok(params?.resume)
      for (const stage of ['stack','solve','mesh']) assert.ok(!stages.includes(stage),stage)
    } else {
      for (const stage of ['stack','solve','mesh']) assert.ok(stages.includes(stage),stage)
    }
    if (result.shaped) assert.ok(stages.includes('shape'))
    const fold = result.shaped || result.base
    assert.ok(fold.faces_vertices.length > 0)
    assert.equal(fold.vertices_coords.length, fold.file_frames[0].vertices_coords.length)
    assert.equal(fold.edges_vertices.length, fold['edges_bp:baseFoldAngle'].length)
    runs.push({steps:operations.filter(o => o.enabled).map(o => o.kind),
      edges:fold.edges_vertices.length, vertices:fold.vertices_coords.length})
    return result
  }
  const {base, state} = await run([])
  const changed = await run([], {tree:tree([2, 3, 4])})
  assert.notDeepEqual(base.edges_vertices, changed.base.edges_vertices)
  assert.notDeepEqual(base['file_bp:regions'], changed.base['file_bp:regions'])
  const resume = {resume:state}
  for (const operation of [pose, bend, op('narrow', 0, 45), crimp, op('pleat', 0.5, 90),
    op('reverse', 0.35, 60), op('curve', 1/3, 75, 's1_4')]) {
    const result = await run([operation], resume)
    assert.deepEqual(result.base, base)
    assert.ok(result.shaped['edges_bp:shaping'].some(Boolean))
    assert.notDeepEqual(result.shaped.edges_foldAngle, result.shaped['edges_bp:baseFoldAngle'])
    if (operation === bend) {
      assert.ok(result.shaped.edges_foldAngle.some(angle => Math.abs(angle) === 135))
      const z = result.shaped.vertices_coords.map(p => p[2])
      assert.ok(Math.max(...z) - Math.min(...z) > 0.01)
    }
  }
  const pair = await run([pose, bend], resume)
  const stale = {...crimp, target:'s2_4', enabled:false}
  const failed = await send([stale, pose, op('curve', 1/3, 75, 's1_2')], resume)
  assert.equal(failed.type, 'error')
  assert.equal(failed.stage, 'shape')
  assert.match(failed.message, /第 3 步.*s1_2/)
  assert.equal(failed.result, undefined)
  assert.deepEqual((await run([stale, pose, bend], resume)).shaped, pair.shaped)
  assert.notDeepEqual((await run([bend, crimp], resume)).shaped.edges_vertices,
    (await run([crimp, bend], resume)).shaped.edges_vertices)
  const disabled = await run([{...bend, enabled:false}], resume)
  assert.equal(disabled.shaped, undefined)
  assert.deepEqual(disabled.base, base)
  await worker.evaluate(w => w.terminate())
  assert.deepEqual(external, [])
  assert.ok(paths.includes('/corigami/bp_pipeline.zip'))
  t.diagnostic(JSON.stringify({edge:browser.version(), runs, external}))
})
