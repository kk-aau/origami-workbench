// Inspect the same unbundled, relative imports Vite sees, without loading the application.
// A separate Worker is an entry point, not a synchronous dependency of its caller.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

function filesAt(dir) {
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const name=path.join(dir,entry.name);
    if(entry.isDirectory())return filesAt(name);
    return entry.isFile() && /\.[cm]?[jt]sx?$/.test(name) && !/\.d\.[cm]?ts$/.test(name)?[name]:[];
  });
}

function circularGroups(edges){
  const stack=[],active=new Set(),index=new Map(),low=new Map(),cycles=[];
  function visit(file){
    index.set(file,index.size);
    low.set(file,index.get(file));
    stack.push(file);
    active.add(file);
    for(const ref of edges.get(file)){
      if(!index.has(ref)){
        visit(ref);
        low.set(file,Math.min(low.get(file),low.get(ref)));
      }else if(active.has(ref))low.set(file,Math.min(low.get(file),index.get(ref)));
    }
    if(index.get(file)!==low.get(file))return;
    const group=[];
    while(active.has(file)){
      const next=stack.pop();
      active.delete(next);
      group.push(next);
    }
    if(group.length>1||edges.get(file).has(file))cycles.push(group.sort());
  }
  for(const file of edges.keys())if(!index.has(file))visit(file);
  return cycles.sort((a,b)=>b.length-a.length||a[0].localeCompare(b[0]));
}

function closureSize(file,edges){
  const seen=new Set([file]);
  for(const f of seen)for(const ref of edges.get(f))seen.add(ref);
  return seen.size;
}

const compiled={target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX};
const extensions=['.ts','.tsx','.js','.jsx','.mts','.mjs','.cts','.cjs'];
function resolveImport(base){
  const stem=base.replace(/\.jsx?$/,'');
  return [base,...extensions.map(ext=>stem+ext),...extensions.map(ext=>path.join(base,'index'+ext))]
    .find(file=>fs.existsSync(file)&&fs.statSync(file).isFile());
}
function layer(file){return file.includes('/')?file.split('/')[0]:'entry';}
function forbidden(file,dependency){
  const from=layer(file),to=layer(dependency);
  if(from==='core')return to!=='core';
  if(from==='app'||from==='tutorial')return ['components','ui','entry'].includes(to);
  return false;
}

export function inspectArchitecture(directory){
  const root=path.resolve(directory);
  const local=file=>path.relative(root,file).split(path.sep).join('/');
  const files=filesAt(root).map(local).sort();
  if(!files.length)throw Error('未找到可检查的前端源码');
  const edges=new Map(files.map(file=>[file,new Set()]));
  const lazy=new Set(),workers=[],issues=[],reversed=new Set();
  for(const file of files){
    const name=path.join(root,file);
    const src=fs.readFileSync(name,'utf8');
    // Emit first so type-only imports and re-exports disappear. Never evaluate the result.
    const out=ts.transpileModule(src,{compilerOptions:compiled,fileName:name,reportDiagnostics:true});
    for(const d of out.diagnostics??[])issues.push(file+' TS'+d.code+' '+ts.flattenDiagnosticMessageText(d.messageText,' '));
    const tree=ts.createSourceFile(file+'.js',out.outputText,compiled.target,false,ts.ScriptKind.JS);
    function connect(literal,kind){
      if(!literal||!ts.isStringLiteralLike(literal))return;
      const spec=literal.text;
      const rooted=spec.startsWith('/src/');
      if(!spec.startsWith('.')&&!rooted)return;
      const [raw,query]=spec.split('#',1)[0].split('?',2);
      const resolved=resolveImport(rooted?path.resolve(root,raw.slice(5)):path.resolve(path.dirname(name),raw));
      if(!resolved){issues.push(file+' → '+spec+' 未找到文件');return;}
      const ref=local(resolved);
      if(!edges.has(ref)||kind==='worker')return;
      // Only Vite's asset/worker wrappers replace the imported implementation.
      // Version tags, hashes and ordinary query strings still execute the module.
      const flags=new URLSearchParams(query);
      if(flags.has('worker')||flags.has('sharedworker')){
        workers.push({owner:file,entry:spec});
        return;
      }
      if(flags.has('raw')||flags.has('url'))return;
      if(kind==='dynamic')lazy.add(file+' → '+ref);
      else edges.get(file).add(ref);
      if(forbidden(file,ref))reversed.add(file+' → '+ref);
    }
    function inspect(node){
      if(ts.isImportDeclaration(node)||ts.isExportDeclaration(node))connect(node.moduleSpecifier,'static');
      if(ts.isCallExpression(node)){
        if(node.expression.kind===ts.SyntaxKind.ImportKeyword)connect(node.arguments[0],'dynamic');
        if(ts.isIdentifier(node.expression)&&node.expression.text==='require')connect(node.arguments[0],'static');
      }
      if(ts.isNewExpression(node)&&ts.isIdentifier(node.expression)&&['Worker','SharedWorker'].includes(node.expression.text)){
        const url=node.arguments?.[0];
        const entry=url&&ts.isNewExpression(url)&&url.expression.text==='URL'?url.arguments?.[0]:undefined;
        workers.push({owner:file,entry:entry?.text??null});
        connect(entry,'worker');
      }
      ts.forEachChild(node,inspect);
    }
    inspect(tree);
  }
  const cycles=circularGroups(edges);
  const reachable={};
  for(const file of ['main.tsx','App.tsx','components/DiagramWorkspace.tsx','app/diagramProject.ts','tutorial/author/subflows.ts','tutorial/library/practice.ts']){
    if(edges.has(file))reachable[file]=closureSize(file,edges);
  }
  const reverseDependencies=[...reversed].sort();
  return {
    ok:!cycles.length&&!reverseDependencies.length&&!issues.length,
    files:files.length,staticEdges:[...edges.values()].reduce((n,s)=>n+s.size,0),dynamicEdges:lazy.size,
    workerSites:workers.length,cycleFiles:cycles.flat().length,cycles,reverseDependencies,issues,reachable
  };
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const result=inspectArchitecture(path.join(path.dirname(fileURLToPath(import.meta.url)),'../src'));
  if(process.argv.includes('--json'))console.log(JSON.stringify(result,null,2));
  else{
    console.log(result.files+' 份实现，'+result.staticEdges+' 对静态依赖，'+result.dynamicEdges+' 对动态导入，'+result.workerSites+' 处 Worker');
    for(const group of result.cycles)console.error('循环依赖组　'+group.join('、'));
    for(const edge of result.reverseDependencies)console.error('反向引用　'+edge);
    for(const issue of result.issues)console.error(issue);
    if(result.ok)console.log('架构检查通过');
  }
  if(!result.ok)process.exitCode=1;
}
