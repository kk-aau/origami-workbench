// 独立验证离线运行时。临时 HTTP 服务只暴露锁文件中的运行资产和本测试探针。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import test from 'node:test'

const { chromium } = createRequire(import.meta.url)(process.env.CORIGAMI_PLAYWRIGHT || 'playwright')
const lock = JSON.parse(readFileSync(new URL('./corigami-runtime.lock.json', import.meta.url)))
const runtime = new URL('../public/corigami/runtime/', import.meta.url)
const prefix = '/corigami/runtime/'
const csp = "default-src 'self'; script-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'"
const probe = `
(async () => {
  const indexURL = new URL('./runtime/', self.location.href).href
  importScripts(indexURL + 'pyodide.js')
  const py = await loadPyodide({ indexURL })
  await py.loadPackage(['numpy', 'networkx', 'lxml', 'pydantic'])
  py.runPython(\`
import numpy, networkx, lxml.etree, pydantic
assert numpy.linalg.norm([3, 4]) == 5
tree = networkx.path_graph(4)
assert networkx.is_tree(tree) and networkx.shortest_path(tree, 0, 3) == [0, 1, 2, 3]
assert lxml.etree.fromstring(b'<root/>').tag == 'root'
class Branch(pydantic.BaseModel):
    length: int
assert Branch(length='3').length == 3
\`)
  postMessage({version:py.version})
})().catch(error => postMessage({error:String(error)}))
`

test('Edge Worker 可离线运算，并在策略受限或 WASM 损坏时报告失败', async t => {
  let scenario
  const server = createServer((req, res) => {
    const worker = req.url === '/corigami/probe.js'
    const allowWasm = worker && scenario !== 'restricted'
    res.setHeader('Content-Security-Policy', allowWasm
      ? csp.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'") : csp)
    if (req.url === '/') return res.writeHead(200, {'Content-Type':'text/html'}).end('<body></body>')
    if (worker) return res.writeHead(200, {'Content-Type':'text/javascript'}).end(probe)
    const file = req.url.slice(prefix.length)
    if (!req.url.startsWith(prefix) || !Object.hasOwn(lock.runtime, file)) return res.writeHead(404).end()
    const type = file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.js') ? 'text/javascript'
      : file.endsWith('.json') ? 'application/json' : 'application/octet-stream'
    const broken = scenario === 'corrupt' && file === 'pyodide.asm.wasm'
    res.writeHead(200, {'Content-Type':type}).end(broken ? 'corrupt' : readFileSync(new URL(file, runtime)))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch({channel:'msedge', headless:true})
  t.after(() => browser.close())
  for (scenario of ['restricted', 'corrupt', 'normal']) {
    const page = await browser.newPage()
    const external = [], paths = []
    await page.context().route('**', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) {
        external.push(url.href)
        return route.abort()
      }
      if (url.pathname.startsWith(prefix)) paths.push(url.pathname.slice(prefix.length))
      return route.continue()
    })
    await page.goto(origin)
    assert.deepEqual(paths, [])
    const start = Date.now()
    const result = await page.evaluate(() => new Promise(resolve => {
      const worker = new Worker('/corigami/probe.js')
      worker.onmessage = event => resolve(event.data)
      worker.onerror = event => resolve({error:event.message})
      // 只限制测试探针等待，避免旧版加载器在编译失败后令回归测试永久挂起。
      setTimeout(() => resolve({error:'测试探针无响应'}), 30000)
    }))
    await page.close()
    t.diagnostic(JSON.stringify({edge:browser.version(), scenario, elapsedMs:Date.now()-start, result, paths, external}))
    assert.deepEqual(external, [])
    if (scenario === 'normal') {
      assert.deepEqual(result, {version:lock.version})
      assert.deepEqual(paths.sort(), Object.keys(lock.runtime).sort())
    } else {
      assert.match(result.error, /CompileError/)
    }
  }
})
