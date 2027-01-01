import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readdir,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {exploriNotices} from './explori-archive.mjs'
import {corigamiNotices} from './corigami-archive.mjs'

const root=path.resolve(import.meta.dirname,'..')
const sha256=b=>createHash('sha256').update(b).digest('hex')
const frozen=name=>readFile(path.join(root,name))
async function freeze(names){
  const files=[]
  for(const name of names){
    const bytes=await frozen(name)
    files.push({path:name,bytes:bytes.length,sha256:sha256(bytes)})
  }
  return files
}
const list=[]
for(const dir of ['public/explori','public/corigami','vendor/explori','vendor/corigami','scripts/explori']){
  for(const item of await readdir(path.join(root,dir),{recursive:true,withFileTypes:true})){
    if(item.isFile()&&!item.parentPath.includes('__pycache__'))
      list.push(path.relative(root,path.join(item.parentPath,item.name)).split(path.sep).join('/'))
  }
}
const input=await freeze([...list,'scripts/explori-archive.mjs','src/components/ExploriGenerator.tsx',
  'src/workers/exploriSearch.worker.ts','src/workers/exploriFlat.worker.ts','scripts/corigami-runtime.py',
  'scripts/corigami-engine.py','scripts/corigami-runtime.lock.json','scripts/corigami-archive.mjs'])
test('两套发行目标沿用锁定来源，许可不混入二进制引擎和建库数据',async()=>{
  for(const [get,license] of [[exploriNotices,'vendor/explori/LICENSE'],[corigamiNotices,'vendor/corigami/LICENSE']]){
    const names=await get(input,frozen)
    assert(names.includes(license))
    assert.equal(new Set(names).size,names.length)
    assert(names.every(s=>s.startsWith('vendor/')&&!/\.(gz|wasm|bin|whl|zip)$/.test(s)))
  }
})
test('源码、上游许可、运行资源或候选来源不匹配时不能交付',async()=>{
  for(const file of ['vendor/explori/library/tilings.jsonl.gz','scripts/explori/pack.py',
    'vendor/explori/LICENSE','public/explori/vectors.bin','public/explori/patterns-0000.bin']){
    await assert.rejects(exploriNotices(input.filter(f=>f.path!==file),frozen))
  }
  for(const file of ['vendor/corigami/LICENSE','public/corigami/tuning.py','public/corigami/runtime/pyodide.asm.wasm']){
    await assert.rejects(corigamiNotices(input.filter(f=>f.path!==file),frozen))
  }
  await assert.rejects(exploriNotices([...input,{path:'public/explori/patterns-9999.bin'}],frozen))
  await assert.rejects(corigamiNotices(input.map(f=>f.path==='vendor/corigami/LICENSE'?{...f,sha256:'0'.repeat(64)}:f),frozen))
  await assert.rejects(exploriNotices(input.map(f=>f.path==='public/explori/vectors.bin'?{...f,sha256:'0'.repeat(64)}:f),frozen))
})

