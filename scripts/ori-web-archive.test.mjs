import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir, mkdtempDisposable, readFile, readdir, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {after, test} from 'node:test'
import {oriWebInputs, oriWebNotices, verifyOriFrontend, verifyOriNpm} from './ori-web-archive.mjs'

const root = path.resolve(import.meta.dirname, '..')
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const read = name => readFile(path.join(root, name))
const lock = JSON.parse(await read('scripts/ori-web-runtime.lock.json'))
const model = 'models/cp-detector/workbench-synthetic-v1/'
const files = new Set([
  ...oriWebInputs, 'src/wasm', 'public/' + model, 'licenses/ori-web',
  'src/workers/designKernel.worker.ts', 'src/workers/precreaseKernel.worker.ts', 'src/workers/cpDetect.worker.ts',
  'src/workers/oriKernelHost.ts', 'src/app/oriWorker.ts', 'src/app/oriKernelProtocol.ts',
  'src/app/designWasm.ts', 'src/app/precreaseWasm.ts', 'src/app/cpDetectClient.ts',
  'src/app/cpDetectModel.ts', 'src/app/cpDetectPipeline.ts', 'src/app/cpDetectPixelInference.ts',
  'src/app/cpDetectBoundary.ts','src/app/cpDetectSolve.ts','src/app/cpDetectSupplement.ts',
  'src/components/CpDetectDialog.tsx','src/components/cpDetectCropLoupe.ts',
  'src/components/CpDetectDialog.css',
  'src/components/GuideProjectLink.tsx', 'public/favicon.png', 'public/apple-touch-icon.png',
])
async function freeze(name) {
  const bytes = await read(name)
  return {path:name, bytes:bytes.length, sha256:sha(bytes)}
}
async function list(name) {
  if (/\.\w+$/.test(name)) return [name]
  const entries = await readdir(path.join(root, name), {withFileTypes:true})
  return (await Promise.all(entries.filter(f => !['target','__pycache__','.venv'].includes(f.name))
    .map(f => f.isDirectory() ? list(path.posix.join(name, f.name) + '/') : [path.posix.join(name, f.name)]))).flat()
}
const inputs = await Promise.all((await Promise.all([...files].map(list))).flat().map(freeze))
const out = process.env.ORI_TEST_TMP || path.join(root,'.runtime','ori-web-archive-tests')
await mkdir(out, {recursive:true})
const directory = await mkdtempDisposable(path.join(out, 'test-'))
after(() => directory.remove())
const temp = directory.path
async function put(name, bytes) {
  const file = path.join(temp, name)
  await mkdir(path.dirname(file), {recursive:true})
  await writeFile(file, bytes)
}

test('四套内核和 Rust 依赖与原始来源一致，运行声明中不混入源代码或依赖归档', async () => {
  const names = await oriWebNotices(inputs,read)
  for (const name of [
    'vendor/ori-web-dependencies/NOTICES.txt',
    'vendor/design/ori-studio/crates/treemaker-core/LICENSE.txt',
    'vendor/precrease/ori-studio/third_party/reference-finder/LICENSE',
    'vendor/cp-detect/ori-studio/crates/oristudio-cp/LICENSE',
    'vendor/cp-detect/ori-studio/crates/oristudio-cp-detect-wasm/Cargo.toml',
  ]) assert(names.includes(name), name)
  assert(!names.some(name => /\.(?:zip|crate|wasm|rs|js|cpp|onnx)$/.test(name)))
})

test('缺少内核、源码或版权文件，模型指纹不符，或误带外部权重时阻止交付', async () => {
  const original = inputs
  for (const name of ['wasm/rf-wasm/build.sh', 'src/wasm/rf/rf.wasm', 'vendor/ori-web-dependencies/crates.zip',
    'vendor/design/ori-studio/NOTICE', 'licenses/ori-web/onnxruntime/ThirdPartyNotices.txt',
    'src/workers/cpDetect.worker.ts', 'scripts/cp-model/train.py', 'src/app/cpDetectSolve.ts',
    'src/app/cpDetectSupplement.ts','public/favicon.png','public/apple-touch-icon.png','src/components/GuideProjectLink.tsx']) {
    await assert.rejects(oriWebNotices(original.filter(row => row.path !== name),read), /Missing/)
  }
  const altered = original.map(row => row.path.endsWith('model.onnx') ? {...row, sha256:'0'.repeat(64)} : row)
  await assert.rejects(oriWebNotices(altered,read), /model differs/)
  await assert.rejects(oriWebNotices([...original,{path:'public/models/cp-detector/external/model.onnx'}],read), /Unexpected model/)
  await assert.rejects(oriWebNotices([...original,{path:'scripts/cp-model/latest.pt'}],read), /training output/)
})

test('网页和 PC 分别核对独立 Worker、模型和运行内核，桌面原生计算无需另外捆绑网页预折', async () => {
  const manifest = inputs
  for (const icon of ['favicon.png','apple-touch-icon.png']) await put(icon,await read('public/'+icon))
  for (const name of ['design', 'precrease']) await put('assets/' + name + 'Kernel.worker-demo.js', 'fetch("/api/' + name + '/compute")')
  await put('assets/cpDetect.worker-demo.js', '["oristudio_cp_detect_wasm_bg-demo.wasm","ort-wasm-simd-threaded-demo.wasm"]')
  for (const name of ['manifest.json', 'model.onnx']) await put(model + name,await read('public/' + model + name))
  async function asset(source) {
    const {name,ext} = path.parse(source)
    await put('assets/' + name + '-demo' + ext,await read(source))
  }
  await asset('node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm')
  await asset('src/wasm/cpdetect/oristudio_cp_detect_wasm_bg.wasm')
  await verifyOriFrontend(manifest,read,temp,true)
  await put('apple-touch-icon.png', 'stale')
  await assert.rejects(verifyOriFrontend(manifest,read,temp,true), /frozen icon/)
  await put('apple-touch-icon.png', await read('public/apple-touch-icon.png'))
  for (const name of ['design', 'precrease']) await put('assets/' + name + 'Kernel.worker-demo.js', 'import("./' + name + 'Wasm-demo.js")')
  await assert.rejects(verifyOriFrontend(manifest,read,temp,true), /native frontend/)
  await assert.rejects(verifyOriFrontend(manifest,read,temp), /designWasm/)
  await put('assets/designWasm-demo.js', '"zhezhi_design_wasm_bg-demo.wasm"')
  await put('assets/precreaseWasm-demo.js', '["zhezhi_precrease_wasm_bg-demo.wasm","rf-demo.js","rf-demo.wasm"]')
  for (const name of ['design/zhezhi_design_wasm_bg.wasm','precrease/zhezhi_precrease_wasm_bg.wasm','rf/rf.js','rf/rf.wasm']) await asset('src/wasm/' + name)
  await verifyOriFrontend(manifest,read,temp)
  await put('assets/rf-demo.js','wrong bytes')
  await assert.rejects(verifyOriFrontend(manifest,read,temp), /kernel/)
  await asset('src/wasm/rf/rf.js')
  await put('assets/cpDetect.worker-demo.js','')
  await assert.rejects(verifyOriFrontend(manifest,read,temp), /Empty worker/)
})

test('两种 npm 归档布局均包含传递依赖的元数据、原文与 Microsoft 运行模块', async () => {
  for (const desktop of [false,true]) {
    const mapping = new Map()
    for (const [name, {version, notices}] of Object.entries(lock.npm)) {
      const folder = (desktop ? name.replaceAll('/', '__') : name) + '@' + version
      mapping.set('third-party/npm/' + folder + '/', 'node_modules/' + name + '/')
      for (const file of Object.keys(notices)) await put('legal/' + folder + '/' + file,await read('node_modules/' + name + '/' + file))
    }
    function source(file) {
      for (const [prefix,original] of mapping) if (file.startsWith(prefix)) return read(file.replace(prefix,original))
      return read(file)
    }
    await verifyOriNpm(source,path.join(temp,'legal'),desktop)
    await put('legal/protobufjs@' + lock.npm.protobufjs.version + '/google/LICENSE','wrong notice')
    await assert.rejects(verifyOriNpm(source,path.join(temp,'legal'),desktop), /google\/LICENSE/)
  }
})
