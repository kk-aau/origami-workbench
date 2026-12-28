import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importSVGCreases} from '../../src/core/svgCreases';
import {readProjectFile,creaseFileFormat} from '../../src/app/importFile';
import {encodeCreaseFile} from '../../src/app/creaseFileSave';
import {defaultCreaseDisplay} from '../../src/app/creaseDisplay';
import {creasePatternSVG} from '../../src/app/creasePatternSVG';
import {prepareProjectImport} from '../../src/app/prepareProjectImport';
import {blankDoc,line} from '../../src/app/state';
import {defaultDisplayLayers} from '../../src/app/displayLayers';
import {readCreaseSource,startProjectImport} from '../../src/app/projectImportTask';
import {diagnose} from '../../src/core/diagnostics';
import {unitCP} from '../../src/app/hydrangeaLibrary';
import {cpModelFile} from '../../src/app/cpModelFiles';
import {installProjectFileDrop} from '../../src/app/projectFileDrop';

const xml=(body:string,attrs='viewBox="0 0 3000 3000"')=>`<?xml version="1.0" encoding="UTF-8"?>\n<!-- CPEditor -->\n<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;
const data=xml(`<polygon stroke="#000000" points="0,0 3000,0 3000,3000 0,3000" fill="none"/>
  <line stroke="#FF0000" stroke-opacity="1" x1="0" y1="937.5" x2="3000" y2="937.5"/>
  <line stroke="#0000FF" stroke-opacity="1" x1="1031.25" y1="0" x2="1031.25" y2="3000"/>`);
const file=(text=data)=>new File([text],'折痕.1.8.SVG',{type:'image/svg+xml'});

test('CPEditor 的黑框和红蓝线保留原始格点与折角，编辑准备只拆交点',async()=>{
  const {doc,warnings}=await readProjectFile(file());
  assert.equal(doc.name,'折痕.1.8');assert.deepEqual(doc.paper,{width:3000,height:3000});
  assert.equal(doc.metadata?.sourceFormat,'svg');assert.match(warnings.join(' '),/原坐标/);
  assert.deepEqual(doc.segments.map(s=>s.assignment),['B','B','B','B','M','V']);
  assert.deepEqual(doc.segments.map(s=>s.angle),[0,0,0,0,-180,180]);
  assert.deepEqual(doc.segments[4].a,[0,937.5]);assert.deepEqual(doc.segments[5].b,[1031.25,3000]);
  const result=prepareProjectImport(doc);
  assert.equal(result.segments.length,12);
  assert.equal(result.segments.filter(s=>s.assignment==='B').length,8);
  assert.equal(result.segments.filter(s=>[s.a,s.b].some(p=>p[0]===1031.25&&p[1]===937.5)).length,4);
  assert.equal(creaseFileFormat('测试.SVG'),'svg');
  await assert.rejects(encodeCreaseFile(result,'svg'),/SVG/);
});

test('带物理宽高的 SVG 按 viewBox 换算，支持分组样式、矩阵、折线、闭合和相对路径',()=>{
  const {doc,warnings}=importSVGCreases(xml(`
    <style>.val {stroke:rgb(0,0,255)} .hidden {display:none}</style>
    <rect width="3000" height="3000" fill="none" stroke="black"/>
    <g transform="translate(100,200)" style="stroke:#f00;fill:none">
      <polyline points="0,0 100,0 100,100" transform="scale(2)" />
      <path class="val" d="M0 0h10v20z"/>
      <line class="hidden" x1="1" x2="2"/>
      <line stroke-opacity="0" x1="1" x2="2"/>
      <line x1="5" x2="5" y1="0" y2="10" style="stroke:#00f"/>
    </g>`,'viewBox="0 0 3000 3000" width="30cm" height="300mm"'));
  assert.deepEqual(doc.paper,{width:300,height:300});assert.deepEqual(warnings,[]);
  assert.deepEqual(doc.segments.map(s=>s.assignment).join(''),'BBBBMMVVVV');
  assert.deepEqual(doc.segments[4].a,[10,20]);assert.deepEqual(doc.segments[5].b,[30,40]);
  assert.deepEqual(doc.segments[8].b,[10,20]);
});

test('工坊黑白导出保留赋型、折角和辅助圆，网格、标点和标注不变成折痕',()=>{
  const doc=blankDoc('黑白',200,200);
  doc.segments.push({...line([0,40],[200,40],'M'),angle:-92.5},
    {...line([0,60],[200,60],'V'),angle:47},line([0,80],[200,80],'F'),
    {...line([0,90],[200,90],'A'),displayColor:'#ff0000'},line([0,100],[200,100],'U'));
  doc.objects=[{kind:'circle',center:[75,66],radius:25,id:'circle',color:'#22aa66'},
    {kind:'mark',a:[0,0],b:[10,10],color:'#ff0000',id:'mark'}];
  const svg=creasePatternSVG(doc,{...defaultCreaseDisplay(),pointSize:3,lineStyle:'BLACK_ONE_DOT'},undefined,
    defaultDisplayLayers(),{enabled:false},{divisions:8,pattern:'square',diagonal:true});
  const restored=importSVGCreases(svg).doc;
  const sorted=(input:typeof doc)=>input.segments.map(({a,b,assignment,angle})=>[a,b,assignment,angle].join('|')).sort();
  assert.deepEqual(sorted(restored),sorted(doc));
  assert.equal(restored.objects?.length,1);
  assert.deepEqual(restored.objects?.[0],{...doc.objects[0],id:'svg-circle-1'});
  assert.equal(restored.segments.find(s=>s.assignment==='A')?.displayColor,'#ff0000');
});

test('不执行或恢复脚本和外链，不把不可见对象、无效 XML 或曲线静默变成假 CP',()=>{
  for(const bad of ['','<html/>','<svg><g></svg>',xml('<path stroke="red" d="M0 0C1 2 3 4 5 6"/>'),
    xml('<g opacity="0"><line stroke="blue" x2="8"/></g>'),
    xml('<image href="other.png"/><defs><line x2="2" stroke="#f00"/></defs>'),
    xml('<line stroke="red" x1="unknown" y1="9"/>'),xml('<polygon stroke="#000" points="1 2 3"/>'),
    xml('<line stroke="red" x2="7"/>','viewBox="0 0 0 1"'),
    '<!DOCTYPE svg [<!ENTITY x "x">]><svg/>'])assert.throws(()=>importSVGCreases(bad));
  const {doc,warnings}=importSVGCreases(xml('<script>throw 1</script><line stroke="#f9f90a" x2="4" onclick="ignored"/>'));
  assert.equal(doc.segments[0].assignment,'U');assert.match(warnings.join(' '),/未指定/);
  assert.doesNotMatch(JSON.stringify(doc),/script|onclick|ignored/);
});

test('SVG 拖入模型窗口由局部预览接收，普通画布走统一打开，批量文件保持顺序',()=>{
  const target=new EventTarget(),received:File[][]=[],errors:string[]=[];
  let local=true;
  Object.assign(target,{closest:()=>local?target:null});
  const off=installProjectFileDrop(target as any,files=>received.push(files),()=>{},e=>errors.push(e));
  function send(...files:File[]){
    const e=new Event('drop',{cancelable:true});Object.defineProperty(e,'dataTransfer',{value:{types:['Files'],files}});
    target.dispatchEvent(e);return e.defaultPrevented;
  }
  const svg=file(),cp=new File([''],'a.cp');
  assert.equal(send(svg),true);assert.deepEqual(received,[]);
  local=false;send(svg);send(cp,svg);
  assert.deepEqual(received,[[svg],[cp,svg]]);assert.deepEqual(errors,[]);off();
});

test('真实导入 Worker 支持 SVG 打开、模型预放、追加，损坏文件有明确反馈',async()=>{
  const g=globalThis as any,previous={Worker:g.Worker,onmessage:g.onmessage,postMessage:g.postMessage};
  try{
    await import('../../src/workers/projectImport.worker');
    const run=g.onmessage;
    class ImportWorker{
      onmessage!:(e:unknown)=>void;
      constructor(){g.postMessage=(data:unknown)=>queueMicrotask(()=>this.onmessage({data}));}
      postMessage(data:unknown){queueMicrotask(()=>void run({data}));}
      terminate(){}
    }
    g.Worker=ImportWorker;
    const loaded=await startProjectImport(file(),true).promise;
    assert.equal(loaded.kind,'crease');if(loaded.kind==='crease')assert.equal(loaded.doc.segments.length,12);
    const unit=unitCP((await readCreaseSource(file())).doc);
    assert.equal(unit.segments.length,12);
    assert(!diagnose(unit).issues.some(i=>['intersection','t-junction','issue-limit'].includes(i.code)));
    const [variant]=await cpModelFile(file(),new AbortController().signal);
    assert.equal(variant.doc.segments.length,12);
    const base=blankDoc('未替换',300,300);
    const appended=await startProjectImport(file(),base,undefined,undefined,'beside').promise;
    assert.equal(appended.kind,'append');assert.equal(base.segments.length,4);
    if(appended.kind==='append')assert.ok(appended.appended>0);
    await assert.rejects(startProjectImport(file('<bad>'),true).promise,/SVG/);
    assert.equal(base.segments.length,4);
  }finally{Object.assign(g,previous);}
});
