import {createHash} from 'node:crypto'
import {readFile, readdir} from 'node:fs/promises'
import path from 'node:path'
import {unzipSync} from 'fflate'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const lockPath = 'scripts/ori-web-runtime.lock.json'
const modelBase = 'models/cp-detector/workbench-synthetic-v1/'
const modelFiles = [modelBase + 'manifest.json', modelBase + 'model.onnx']
const siteIcons = ['favicon.png', 'apple-touch-icon.png']
// The external model may be selected locally, but must never be redistributed.
const externalWeights = '32f491d512975819e401ecd7b9f86c12296c2576fd23f7e95fee70d24173cc8b'
const crates = 'vendor/ori-web-dependencies/'
const workers = ['designKernel', 'precreaseKernel', 'cpDetect']
const ort = 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'
export const oriWebInputs = [
  'wasm', 'vendor/design/ori-studio', 'vendor/precrease/ori-studio', 'vendor/cp-detect/ori-studio',
  crates, 'scripts/cp-model', 'scripts/ori-web-dependencies.py', lockPath,
  'scripts/ori-web-archive.mjs', 'scripts/ori-web-archive.test.mjs',
  'docs/OriStudio网页内核来源.md', 'tests/ori-web',
]

async function checkCrates(read) {
  const {packages} = JSON.parse(await read(crates + 'packages.json'))
  const bundle = unzipSync(await read(crates + 'crates.zip'))
  const locks = new Map()
  for (const [name, entry] of Object.entries(packages)) {
    if (!entry.locks.length || !bundle[name] || sha(bundle[name]) !== entry.sha256)
      throw Error('WASM dependency archive mismatch: ' + name)
    for (const file of entry.locks) {
      if (!locks.has(file)) locks.set(file, (await read(file)).toString().split('[[package]]'))
      if (!locks.get(file).some(section => section.includes('checksum = "' + entry.sha256 + '"')))
        throw Error('WASM dependency absent from ' + file + ': ' + name)
    }
  }
  if (Object.keys(bundle).length !== Object.keys(packages).length)
    throw Error('Unexpected crate in WASM dependency archive')
}

// Both editions use the same frozen kernels and original notices. The tree
// digest is SHA256 of sorted "<relative path> <hex SHA256>" lines joined by LF.
export async function oriWebNotices(manifest, read) {
  const files = new Map(manifest.map(f => [f.path, f]))
  const lock = JSON.parse(await read(lockPath))
  for (const [root, digest] of Object.entries(lock.trees)) {
    const names = [...files.keys()].filter(name => name.startsWith(root + '/')).sort()
    if (sha(names.map(name => name + ' ' + files.get(name).sha256).join('\n')) !== digest)
      throw Error('Missing, modified or untracked Ori source: ' + root)
  }
  for (const name of [...oriWebInputs.filter(p => /\.[a-z]+$/.test(p)), ...modelFiles.map(p => 'public/' + p),
    ...workers.map(w => 'src/workers/' + w + '.worker.ts'), 'src/app/oriKernelProtocol.ts',
    'src/app/oriWorker.ts', 'src/workers/oriKernelHost.ts', 'scripts/cp-model/train.py', 'scripts/cp-model/export.py',
    'scripts/cp-model/requirements.txt', 'scripts/cp-model/README.md',
    'src/app/designWasm.ts', 'src/app/precreaseWasm.ts', 'src/app/cpDetectClient.ts',
    'src/app/cpDetectModel.ts', 'src/app/cpDetectPipeline.ts', 'src/app/cpDetectPixelInference.ts',
    'src/app/cpDetectBoundary.ts','src/app/cpDetectSolve.ts','src/app/cpDetectSupplement.ts',
    'src/components/CpDetectDialog.tsx','src/components/cpDetectCropLoupe.ts',
    'src/components/CpDetectDialog.css','scripts/cp-model/evaluate.py','src/components/GuideProjectLink.tsx',
    ...siteIcons.map(name=>'public/'+name)]) {
    if (!files.get(name)?.bytes) throw Error('Missing Ori release input: ' + name)
  }
  if (!manifest.some(f => /^tests\/ori-web\/.+\.mjs$/.test(f.path) && f.bytes))
    throw Error('Missing Ori web tests')
  for (const f of manifest) {
    if (f.sha256 === externalWeights) throw Error('External detector weights in source: ' + f.path)
    if ((f.path.startsWith('public/models/cp-detector/') || /\.onnx$/i.test(f.path)) &&
        !modelFiles.some(name => f.path === 'public/' + name)) throw Error('Unexpected model file: ' + f.path)
    if (/^scripts\/cp-model\/.*\.(?:pt|pth|ckpt|log|npz|zip|bin)$/i.test(f.path))
      throw Error('Unexpected training output: ' + f.path)
  }
  const {id, model, source, license} = JSON.parse(await read('public/' + modelFiles[0]))
  const input = files.get('public/' + modelFiles[1])
  if (id !== 'workbench-synthetic-v1' || source?.training_script !== 'scripts/cp-model/train.py' ||
      license !== 'GPL-3.0-only' || model.url !== 'model.onnx' || model.size_bytes !== input.bytes ||
      model.sha256 !== input.sha256) throw Error('CP detector model differs from its manifest')
  for (const [name, digest] of Object.entries(lock.assets)) {
    if (name.startsWith('licenses/') && files.get(name)?.sha256 !== digest)
      throw Error('Missing or modified ONNX notice: ' + name)
  }
  await checkCrates(read)
  return [...files.keys()].filter(name => name === crates + 'NOTICES.txt' || (
    /^vendor\/(?:design|precrease|cp-detect)\/ori-studio\//.test(name) &&
    /^(?:licen[sc]e|notice|copying|copyright|authors|LICENSING\.md|UPSTREAM\.md|Cargo(?:\.upstream)?\.toml|package\.json|README\.treemaker\.md)/i.test(path.posix.basename(name))
  ))
}

// Read the copies destined for delivery, including the nested Google license
// from protobufjs. Scoped names have different layouts in the two archives.
export async function verifyOriNpm(read, npmLegal, desktop = false) {
  const lock = JSON.parse(await read(lockPath))
  const {packages} = JSON.parse(await read('package-lock.json'))
  for (const [name, {version, integrity, notices}] of Object.entries(lock.npm)) {
    const installed = packages['node_modules/' + name]
    if (installed?.version !== version || installed.integrity !== integrity)
      throw Error('Unexpected ONNX dependency version: ' + name)
    const folder = (desktop ? name.replaceAll('/', '__') : name) + '@' + version
    const source = 'third-party/npm/' + folder + '/'
    for (const [file, digest] of Object.entries(notices)) {
      if (sha(await read(source + file)) !== digest || sha(await readFile(path.join(npmLegal, folder, file))) !== digest)
        throw Error('Missing or modified npm notice: ' + folder + '/' + file)
    }
    const prefix = 'node_modules/' + name + '/'
    for (const [file, digest] of Object.entries(lock.assets)) {
      if (file.startsWith(prefix) && sha(await read(source + file.slice(prefix.length))) !== digest)
        throw Error('Modified ONNX module: ' + file)
    }
  }
}

export async function verifyOriFrontend(manifest, read, frontend, desktop = false) {
  const files = new Map(manifest.map(f => [f.path, f.sha256]))
  const frozen = await read(lockPath)
  if (sha(frozen) !== files.get(lockPath)) throw Error('Ori lock differs from frozen source')
  const lock = JSON.parse(frozen)
  const compiled = await readdir(path.join(frontend, 'assets'))
  for (const name of siteIcons) {
    if (sha(await readFile(path.join(frontend, name))) !== files.get('public/' + name))
      throw Error('Frontend differs from frozen icon: ' + name)
  }
  if (compiled.some(name => /\.onnx$/i.test(name))) throw Error('Unexpected bundled model in assets')
  const asset = (stem, extension) => {
    const matches = compiled.filter(name => name.startsWith(stem + '-') && name.endsWith(extension))
    if (matches.length !== 1) throw Error('Expected one local frontend asset: ' + stem + extension)
    return path.join(frontend, 'assets', matches[0])
  }
  const kernels = {
    cpDetect: ['src/wasm/cpdetect/oristudio_cp_detect_wasm_bg.wasm', ort],
    designKernel: ['src/wasm/design/zhezhi_design_wasm_bg.wasm'],
    precreaseKernel: ['src/wasm/precrease/zhezhi_precrease_wasm_bg.wasm', 'src/wasm/rf/rf.wasm', 'src/wasm/rf/rf.js'],
  }
  for (const worker of workers) {
    let script = await readFile(asset(worker + '.worker', '.js'), 'utf8')
    if (!script.length) throw Error('Empty worker: ' + worker)
    if (worker !== 'cpDetect') {
      const module = worker.replace('Kernel', 'Wasm')
      if (desktop) {
        if (script.includes(module + '-')) throw Error('Web worker in native frontend: ' + worker)
        continue
      }
      const glue = asset(module, '.js')
      if (!script.includes(path.basename(glue))) throw Error('Stale WASM worker: ' + worker)
      script = await readFile(glue, 'utf8')
    }
    for (const source of kernels[worker]) {
      const {name, ext} = path.posix.parse(source)
      const file = asset(name, ext)
      if (!script.includes(path.basename(file)) || sha(await readFile(file)) !== (source === ort ? lock.assets[ort] : files.get(source)))
        throw Error('Frontend differs from frozen kernel: ' + source)
    }
  }
  const dir = path.join(frontend, 'models/cp-detector')
  for (const item of await readdir(dir, {recursive:true, withFileTypes:true})) {
    const name = path.relative(frontend, path.join(item.parentPath, item.name)).split(path.sep).join('/')
    if (!item.isDirectory() && (!item.isFile() || !modelFiles.includes(name))) throw Error('Untracked detector asset: ' + name)
  }
  for (const name of modelFiles) {
    if (sha(await readFile(path.join(frontend, name))) !== files.get('public/' + name))
      throw Error('Frontend differs from frozen model: ' + name)
  }
}
