/* Classic, same-origin worker. The package loader is never evaluated in the UI.
 * Every run consumes a JSON value. Only fixed project sources enter the VM. */
'use strict';
let initialization;
const local = new URL('./', self.location.href);
const runtime = new URL('runtime/', local).href;
async function read(filename, binary = false) {
  const response = await fetch(new URL(filename,local), {mode:'same-origin',redirect:'error'});
  if (!response.ok) throw Error('读取离线计算资源失败：'+filename+' ('+response.status+')');
  if (binary) return new Uint8Array(await response.arrayBuffer());
  return await response.text();
}
async function boot(progress) {
  progress('loading','加载本地计算环境');
  if (typeof WebAssembly === 'undefined') throw Error('当前环境没有 WebAssembly 支持。');
  try { await WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0])); }
  catch { throw Error('无法启动本地计算环境，请检查此窗口的 WebAssembly 权限。'); }
  importScripts(runtime+'pyodide.js');
  const [py,bootstrap,lib,backend,tools,layout,tuning] = await Promise.all([
    loadPyodide({indexURL:runtime}), read('bootstrap.py'), read('bp_pipeline.zip',true),
    read('engine.py'), read('shaping.py'), read('layout.py'), read('tuning.py'),
  ]);
  progress('loading','加载几何与图计算库');
  await py.loadPackage(['numpy','networkx','lxml','pydantic'],{messageCallback:()=>{}});
  py.runPython(bootstrap);
  py.unpackArchive(lib,'zip');
  py.FS.writeFile('engine.py',backend);
  py.FS.writeFile('shaping.py',tools);
  py.FS.writeFile('layout.py',layout);
  py.FS.writeFile('tuning.py',tuning);
  py.runPython(`
import json
import engine
def _run_co(request_text, notify):
    result = engine.run(json.loads(request_text), notify)
    return json.dumps(result, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
`);
  return py.globals.get('_run_co');
}
let running=false;
self.onmessage=async ({data})=>{
  if(!data || data.type!=='run' || !Number.isSafeInteger(data.id))return;
  const {id,input}=data;
  if(running){postMessage({id,type:'error',message:'当前设计仍在计算。'});return;}
  running=true;
  let last='loading';
  const progress=(stage,detail='')=>{
    last=String(stage);
    postMessage({id,type:'progress',stage:last,detail:String(detail)});
  };
  try {
    initialization ??= boot(progress);
    const dispatch=await initialization;
    progress('prepare','检查骨架和枝长');
    const result=JSON.parse(dispatch(JSON.stringify(input),progress));
    postMessage({id,type:'result',result});
  } catch(error) {
    const message=error instanceof Error ? error.message : String(error);
    postMessage({id,type:'error',message,stage:last});
  } finally {
    running=false;
  }
};
