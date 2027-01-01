// Both release paths already include public/. Inspect the frozen source list
// and return only original notices for the separate runtime legal directory.
export async function corigamiNotices(manifest, readFrozen) {
  const files = new Map(manifest.map(file => [file.path, file.sha256]))
  const vendor = 'vendor/corigami/'
  const assets = 'public/corigami/'
  const licenses = vendor + 'runtime-licenses/'
  const source = JSON.parse(await readFrozen(vendor + 'source-lock.json'))
  const lock = JSON.parse(await readFrozen('scripts/corigami-runtime.lock.json'))
  const notices = new Set([vendor + 'LICENSE', vendor + 'src/bp_pipeline/third_party/flat_folder/LICENSE', licenses + 'README.md'])
  for (const [name, record] of Object.entries(source.files)) {
    if (!record.sha256 || files.get(vendor + name) !== record.sha256) throw Error('COrigami frozen source mismatch: ' + name)
  }
  for (const name of [
    ...Object.keys(source.files).map(name => vendor + name),
    ...['worker.js', 'bootstrap.py', 'engine.py', 'shaping.py', 'layout.py', 'tuning.py', 'bp_pipeline.zip', 'LICENSE.txt'].map(name => assets + name),
    'scripts/corigami-engine.py', 'scripts/corigami-runtime.py', 'scripts/corigami-archive.mjs',
    ...notices,
  ]) {
    if (!files.has(name)) throw Error('Missing COrigami source or asset: ' + name)
  }
  for (const [base, entries] of [[assets + 'runtime/', lock.runtime], [licenses, lock.licenses]]) {
    for (const [name, digest] of Object.entries(entries)) {
      if (files.get(base + name) !== digest) throw Error('Missing or modified COrigami file: ' + base + name)
      if (base === licenses) notices.add(base + name)
    }
  }
  const runtime = assets + 'runtime/'
  for (const name of files.keys()) {
    if (name.startsWith(runtime) && !Object.hasOwn(lock.runtime, name.slice(runtime.length))) {
      throw Error('Untracked COrigami runtime file: ' + name)
    }
  }
  return [...notices]
}
