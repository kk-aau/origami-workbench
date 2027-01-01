// Both release targets keep the same catalogue and reconstruction sources.
// Never include the reconstruction archive in the runtime notices.
import {gunzipSync} from 'node:zlib'

export async function exploriNotices(manifest, readFrozen) {
  const files=new Map(manifest.map(f=>[f.path,f]))
  const vendor='vendor/explori/', assets='public/explori/'
  function requireFile(name, digest, bytes){
    const f=files.get(name)
    if(!f || !f.bytes || (digest!==undefined&&f.sha256!==digest) || (bytes!==undefined&&f.bytes!==bytes))
      throw Error('Missing or inconsistent ExplOri release input: '+name)
  }
  const lock=JSON.parse(await readFrozen(vendor+'source-lock.json'))
  const catalogue=JSON.parse(await readFrozen(assets+'catalog.json'))
  const parts=new Set(['catalog.json'])
  if(catalogue.version!==1||catalogue.revision!==lock.commit||
     !Number.isSafeInteger(catalogue.size)||catalogue.size<1||
     Object.values(catalogue.groups).reduce((a,b)=>a+b,0)!==catalogue.size||
     catalogue.chunks.length!==Math.ceil(catalogue.size/catalogue.batch))
    throw Error('Catalogue and SEARCH source versions do not match')
  for(const [i,part] of [catalogue.index,...catalogue.chunks].entries()){
    const file=i===0?'vectors.bin':'patterns-'+String(i-1).padStart(4,'0')+'.bin'
    if(part.file!==file||!/^[a-f0-9]{64}$/.test(part.sha256))throw Error('Bad ExplOri file entry: '+file)
    requireFile(assets+file,part.sha256,part.bytes)
    parts.add(file)
  }
  for(const key of files.keys()){
    if(key.startsWith(assets)&&!parts.has(key.slice(assets.length)))throw Error('Untracked ExplOri data: '+key)
  }
  for(const [name,f] of Object.entries(lock.files))requireFile(vendor+name,f.sha256)
  const notices=[vendor+'LICENSE',vendor+'UPSTREAM.md']
  for(const [name,digest] of Object.entries(lock.buildLicenses)){
    if(!name.startsWith('build-licenses/')||name.includes('..'))throw Error('Invalid notice: '+name)
    requireFile(vendor+name,digest)
    notices.push(vendor+name)
  }
  const raw=vendor+'library/tilings.jsonl.gz'
  for(const file of [raw,vendor+'requirements-win311.txt','scripts/explori/build_catalog.py',
    'scripts/explori/prepare.py','scripts/explori/pack.py','scripts/explori-archive.mjs',
    'src/components/ExploriGenerator.tsx','src/workers/exploriSearch.worker.ts',
    'src/workers/exploriFlat.worker.ts',...notices])requireFile(file)
  const text=gunzipSync(await readFrozen(raw)).toString('utf8').trim().split('\n')
  if(text.length!==catalogue.size)throw Error('Missing exact source tilings')
  const index=gunzipSync(await readFrozen(assets+'vectors.bin'))
  const rows=JSON.parse(index.subarray(4,4+index.readUInt32LE(0)))
  if(rows.length!==text.length||text.some((line,i)=>{
    const {id,n,symmetry}=JSON.parse(line)
    return rows[i][0]!==id||rows[i][1]!==n||rows[i][2]!==symmetry
  }))throw Error('ExplOri source tilings differ from the installed index')
  return notices
}

