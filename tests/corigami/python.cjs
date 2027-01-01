// Runs against the exact offline payload used by the desktop and browser workers.
// No host Python packages, pip installs or network access required.
const path=require('node:path')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const root=path.resolve(__dirname,'../..')
const assets=path.join(root,'public/corigami')
const dir=path.join(assets,'runtime')
const lock=JSON.parse(fs.readFileSync(path.join(root,'scripts/corigami-runtime.lock.json'),'utf8'))
for (const [name,digest] of Object.entries(lock.runtime)){
  const data=fs.readFileSync(path.join(dir,name))
  if(createHash('sha256').update(data).digest('hex')!==digest)throw Error('离线资源校验未通过 '+name)
}

async function main(){
  const indexURL=dir+path.sep
  // Pyodide's pinned classic script also runs in this isolated Node process.
  globalThis.require=require
  globalThis.__dirname=indexURL
  require(path.join(dir,'pyodide.js'))
  const py=await globalThis.loadPyodide({indexURL})
  await py.loadPackage(['numpy','networkx','lxml','pydantic'],{messageCallback:()=>{}})
  py.runPython(fs.readFileSync(path.join(assets,'bootstrap.py'),'utf8'))
  py.unpackArchive(new Uint8Array(fs.readFileSync(path.join(assets,'bp_pipeline.zip'))),'zip')
  const suites=fs.readdirSync(__dirname).filter(name=>/^test_\w+\.py$/.test(name)).sort()
  if(!suites.length)throw Error('缺少 COrigami 引擎测试。')
  for(const file of ['engine.py','shaping.py','layout.py','tuning.py'])py.FS.writeFile(file,fs.readFileSync(path.join(assets,file)))
  for(const file of suites)py.FS.writeFile(file,fs.readFileSync(path.join(__dirname,file)))
  py.runPython(`
import unittest
suite = unittest.defaultTestLoader.discover(".", pattern="test_*.py")
if not suite.countTestCases():
    raise RuntimeError("No COrigami tests loaded")
if not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful():
    raise RuntimeError("COrigami checks failed")
`)
}
main().catch(error=>{console.error(error.message);process.exitCode=1})

