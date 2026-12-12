import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {adoptDiagramPose,createDiagramProject,duplicateDiagramStep,updateDiagramAnnotations,updateDiagramFoldLink} from '../../src/app/diagramProject';
import type {DiagramLineAnnotation} from '../../src/app/diagramAnnotations';
import {changeGlobalDiagramLineStyle,defaultDiagramLineDefaults,DIAGRAM_LINE_DEFAULTS_KEY,type DiagramLineDefaults} from '../../src/app/diagramLineStyles';
import {diagramPDFStepSVG,exportDiagramPDF} from '../../src/app/diagramPDF';
import {defaultDiagramPDFOptions,planDiagramPDF} from '../../src/app/diagramPDFLayout';
import {refreshDiagramFoldDrawing,reconcileDiagramFoldAnnotations} from '../../src/app/diagramFoldTransactions';
const cssHook=registerHooks({load(url,context,nextLoad){return url.endsWith('.css')?{format:'module',source:'export default {};',shortCircuit:true}:nextLoad(url,context);}});
const {default:DiagramPDFExport,DiagramPDFPagePreview}=await import('../../src/components/DiagramPDFExport');cssHook.deregister();

const teachingLine=(id:string,overrides:Partial<DiagramLineAnnotation>={}):DiagramLineAnnotation=>({id,kind:'line',a:[15,25],b:[65,25],style:'valley',color:'#778899',width:.7,foldFaces:[],...overrides});
function fixture(){
  const doc=blankDoc('PDF 全局线样式',100,100);let id=0,project=createDiagramProject(doc,()=>`pdf-appearance-${++id}`);
  project=adoptDiagramPose(project,project.activeStepId,project.steps[0].beforeId,computeFlatFold(doc,undefined,{flatCreases:'marks'}));
  project=updateDiagramAnnotations(project,project.activeStepId,[teachingLine('ordinary'),{id:'symbol',kind:'symbol',symbol:'fold',position:[40,50],size:15,rotation:0,color:'#987654',width:1}]);
  project=duplicateDiagramStep(project,project.activeStepId,()=>`pdf-appearance-${++id}`);
  project=updateDiagramAnnotations(project,project.activeStepId,[teachingLine('local',{color:'#ff6600',appearanceOverrides:['color']})]);
  return project;
}
const palette=(color='#123456')=>changeGlobalDiagramLineStyle(defaultDiagramLineDefaults(),'valley',{color,width:2,strokePattern:'dotted'});
const lines=(svg:string)=>[...svg.matchAll(/<line\b[^>]*>/g)].map(m=>m[0]);

test('PDF dialog shows the saved fractional resolution or the legacy default; the step image ZIP keeps its own resolution',()=>{
  const project=fixture(),options=defaultDiagramPDFOptions(project);
  function dialog(format:'pdf'|'images',rasterDpi?:number) {
    return renderToStaticMarkup(createElement(DiagramPDFExport,{project,options:{...options,rasterDpi},settings:{format},lineDefaults:palette(),onClose(){},onSettingsChange(){}}));
  }
  const input=(html:string)=>html.match(/折图分辨率（DPI）(<input\b[^>]*>)/)?.[1]??'';
  assert.match(input(dialog('pdf')),/value="300"/);
  const restored=input(dialog('pdf',317.5));
  assert.match(restored,/value="317\.5"/);assert.match(restored,/step="any"/);
  const images=dialog('images',317.5);
  assert.equal(input(images),'');assert.match(images,/300 DPI PNG/);
});

test('PDF steps share the active category appearance while local fields, symbols, CP and saved poses remain intact',()=>{
  const project=fixture(),saved=structuredClone(project),settings=palette();
  const ordinary=diagramPDFStepSVG(project,project.steps[0],{width:200,height:150},settings);
  const local=diagramPDFStepSVG(project,project.steps[1],{width:200,height:150},settings);
  const thin=changeGlobalDiagramLineStyle(settings,'valley',{width:1});
  function dottedWidth(svg:string,color:string) {
    const matching=lines(svg).filter(line=>line.includes(`stroke="${color}"`));
    assert.equal(matching.length,1);
    const width=Number(matching[0].match(/stroke-width="([^"]+)"/)?.[1]);
    assert.ok(width>0);
    const dash=matching[0].match(/stroke-dasharray="([^"]+)"/)?.[1].split(' ').map(Number);
    assert.deepEqual(dash,[width,4*width]);
    return width;
  }
  const single=diagramPDFStepSVG(project,project.steps[0],{width:200,height:150},thin);
  const doubleWidth=2*dottedWidth(single,'#123456');
  assert.equal(dottedWidth(ordinary,'#123456'),doubleWidth);
  assert.equal(dottedWidth(local,'#ff6600'),doubleWidth);
  assert.ok(ordinary.includes('#987654'),'symbols keep their independent appearance');
  assert.deepEqual(project,saved,'appearance resolution must not modify CP, source assignments, coordinates, poses, or saved artwork');
});

test('PDF dialog previews use the supplied palette and respond to a new appearance snapshot',()=>{
  const project=fixture(),saved=structuredClone(project);
  const embedded=(settings:DiagramLineDefaults)=>{
    const options=defaultDiagramPDFOptions(project),plan=planDiagramPDF(project,options);
    const html=renderToStaticMarkup(createElement(DiagramPDFPagePreview,{project,options,plan,pageIndex:0,palette:settings}));
    assert.match(html,/data-pdf-step="1"/);assert.doesNotMatch(html,/data:image\/svg/);
    return html;
  };
  const before=embedded(palette('#a12345')),after=embedded(palette('#2468ac'));
  assert.ok(lines(before).some(line=>line.includes('stroke="#a12345"')));assert.ok(lines(after).some(line=>line.includes('stroke="#2468ac"')));
  assert.ok(!after.includes('#a12345'));assert.deepEqual(project,saved);
});

test('linked instruction lines and ghosted existing creases use the same PDF palette without changing their CP roles',()=>{
  const doc=blankDoc('PDF 联动线与残影',100,100);doc.segments.push({id:'existing',a:[50,0],b:[50,100],assignment:'F',angle:0});
  let id=0,project=createDiagramProject(doc,()=>`pdf-linked-${++id}`);
  project=adoptDiagramPose(project,project.activeStepId,project.steps[0].beforeId,computeFlatFold(doc,undefined,{flatCreases:'marks'}));
  project=updateDiagramFoldLink(project,project.activeStepId,{enabled:true,layers:'all',selectedFaces:[]});
  project=refreshDiagramFoldDrawing(project,project.activeStepId);
  const old=project.steps[0].annotations??[];
  assert.ok(old.some(annotation=>annotation.id.startsWith('cp-existing:')));
  project=reconcileDiagramFoldAnnotations(project,project.activeStepId,[...old,teachingLine('instruction',{a:[0,30],b:[100,30],foldFaces:undefined})]);
  const snapshot=structuredClone(project),settings=changeGlobalDiagramLineStyle(palette(),'crease',{color:'#235689',width:1.5,strokePattern:'dashed'});
  const svg=diagramPDFStepSVG(project,project.steps[0],undefined,settings,false);
  const painted=[...svg.matchAll(/<g opacity="([^"]+)"><line\b([^>]*)>/g)].map(([,opacity,attrs])=>({
    opacity,attrs:Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,name,value])=>[name,value])),
  }));
  const [, ,frameWidth,frameHeight]=svg.match(/viewBox="([^"]+)"/)![1].split(' ').map(Number);
  const penScale=Math.min(1,2.5*Math.max(frameWidth/512,frameHeight/384));
  for(const category of [
    {color:'#235689',opacity:'0.55',width:1.5,dashRatios:[7,4],fragments:[[50,0,50,30],[50,30,50,100]]},
    {color:'#123456',opacity:'1',width:2,dashRatios:[1,4],fragments:[[0,30,50,30],[50,30,100,30]]},
  ]){
    const matching=painted.filter(line=>line.attrs.stroke===category.color);
    assert.deepEqual(matching.map(({attrs})=>['x1','y1','x2','y2'].map(key=>Number(attrs[key]))),category.fragments);
    for(const {opacity,attrs} of matching){
      const width=Number(attrs['stroke-width']);
      assert.equal(opacity,category.opacity);
      // The viewBox is rounded for serialization; the pen uses the unrounded frame.
      assert.ok(Math.abs(width-category.width*penScale)<0.0001);
      const dash=attrs['stroke-dasharray'].split(' ').map(Number);
      assert.deepEqual(dash.map(value=>Math.round(value/width*1e6)/1e6),category.dashRatios);
    }
  }
  assert.deepEqual(project,snapshot);
  assert.ok(project.states[0].doc.segments.some(segment=>segment.id==='existing'&&segment.assignment==='F'&&segment.angle===0));
});

test('PDF bounds contain a globally widened CP projection even without a matching saved drawing line',()=>{
  const doc=blankDoc('粗已有折痕 PDF 边界',100,100);doc.segments.push({id:'existing',a:[50,0],b:[50,100],assignment:'F',angle:0});
  let id=0,project=createDiagramProject(doc,()=>`pdf-stroke-bounds-${++id}`);
  project=adoptDiagramPose(project,project.activeStepId,project.steps[0].beforeId,computeFlatFold(doc,undefined,{flatCreases:'marks'}));
  project=updateDiagramFoldLink(project,project.activeStepId,{enabled:true,layers:'all',selectedFaces:[]});
  const step=project.steps[0],snapshot=structuredClone(project);assert.deepEqual(step.annotations,[]);
  const settings=changeGlobalDiagramLineStyle(defaultDiagramLineDefaults(),'crease',{color:'#235689',width:1000,strokePattern:'solid'});
  for(const size of [undefined,{width:200,height:140}]){
    const svg=diagramPDFStepSVG(project,step,size,settings),[x,y,width,height]=svg.match(/viewBox="([^"]+)"/)![1].split(/\s+/).map(Number);
    const projected=lines(svg).filter(line=>line.includes('stroke="#235689"'));assert.ok(projected.length);
    for(const line of projected){
      const attr=Object.fromEntries([...line.matchAll(/([\w-]+)="([^"]*)"/g)].map(match=>[match[1],match[2]])),half=Number(attr['stroke-width'])/2;
      assert.equal(half,500,'test must exercise an actual stroke wider than the paper');
      assert.ok(x<=Math.min(Number(attr.x1),Number(attr.x2))-half&&x+width>=Math.max(Number(attr.x1),Number(attr.x2))+half,'outer PDF frame must contain round caps and the full horizontal stroke extent');
      assert.ok(y<=Math.min(Number(attr.y1),Number(attr.y2))-half&&y+height>=Math.max(Number(attr.y1),Number(attr.y2))+half,'outer PDF frame must contain the full vertical stroke extent');
    }
  }
  assert.deepEqual(project,snapshot);
});

/** Keep real page planning and SVG generation, replacing only the browser
 * native conversion/PDF boundary so asynchronous snapshot behavior is tested.
 * Actual SVG transforms, fonts and conversion are covered by the browser probe. */
function fakePDFBrowser(preferences:{getItem:(key:string)=>string|null},observe:{
  measure?:(page:number)=>void;
  convert?:(page:number)=>Promise<Response|undefined>;
}={}){
  const saved=new Map<string,PropertyDescriptor|undefined>(),blobs:Blob[]=[];
  const calls={measure:0,addPage:0,save:0};
  const install=(key:string,value:unknown)=>{saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});};
  const pdf={setTitle(){},setAuthor(){},setCreator(){},setSubject(){},copyPages:async()=>[{}],addPage(){calls.addPage++;},save:async()=>{calls.save++;return new Uint8Array([37,80,68,70]);}};
  install('window',{desktop:{preferences},PDFLib:{PDFDocument:{create:async()=>pdf,load:async()=>pdf}}});
  install('document',{fonts:{ready:Promise.resolve()},importNode:(root:unknown)=>root,body:{append(){observe.measure?.(++calls.measure);}}});
  install('DOMParser',class {parseFromString(markup:string){return {documentElement:{markup,style:{},getScreenCTM:()=>({}),querySelectorAll:()=>[],removeAttribute(){},remove(){}},querySelector:()=>null};}});
  install('XMLSerializer',class {serializeToString(root:{markup:string}){return root.markup;}});
  install('fetch',async (url:string,options:RequestInit)=>{assert.equal(url,'/api/export/pdf-page');blobs.push(new Blob([JSON.parse(String(options.body)).svg]));return await observe.convert?.(blobs.length)??new Response('%PDF-test',{headers:{'Content-Type':'application/pdf'}});});
  return {blobs,calls,restore(){for(const [key,descriptor] of saved)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}};
}

for(const explicit of [false,true])test(`multi-page export captures its ${explicit?'supplied':'persisted'} appearance once before asynchronous page rendering`,async()=>{
  const project=fixture(),original=structuredClone(project),initial=palette('#a12345'),later=palette('#2468ac');let reads=0,stored=initial;
  const browser=fakePDFBrowser({getItem(key){assert.equal(key,DIAGRAM_LINE_DEFAULTS_KEY);reads++;return JSON.stringify({version:1,settings:stored});}});
  try{
    const options={...defaultDiagramPDFOptions(project),cover:'none' as const,layout:'1x1' as const,pageNumbers:false};
    const result=await exportDiagramPDF(project,options,done=>{if(done===1){stored=later;initial.valley.color='#eeeeee';}},explicit?initial:undefined);
    assert.equal(result.type,'application/pdf');assert.equal(reads,explicit?0:1,'nested SVG and later pages must not reread current preferences');
    const images=await Promise.all(browser.blobs.map(blob=>blob.text()));assert.equal(images.length,2);
    assert.ok(images[0].includes('#a12345'));assert.ok(images.every(svg=>!svg.includes('#2468ac')&&!svg.includes('#eeeeee')));
    assert.ok(images[1].includes('#ff6600'),'the later page retains its line-specific color override');
    assert.deepEqual(project,original);
  }finally{browser.restore();}
});

test('cancelling a vector export after one page prevents later conversion and final output',async()=>{
  const browser=fakePDFBrowser({getItem:()=>null}),controller=new AbortController(),project=fixture(),before=structuredClone(project);
  try{
    await assert.rejects(exportDiagramPDF(project,{...defaultDiagramPDFOptions(project),cover:'none',layout:'1x1'},()=>controller.abort(),palette(),{signal:controller.signal}),{name:'AbortError'});
    assert.equal(browser.blobs.length,1);assert.deepEqual(project,before);
  }finally{browser.restore();}
});

for(const interruption of ['conversion error','user cancellation','lookahead error'] as const){
  test(`page lookahead never advances or saves after ${interruption}`,{timeout:5000},async()=>{
    const base=fixture(),project=duplicateDiagramStep(base,base.activeStepId);
    const controller=new AbortController(),progress:number[]=[];
    const nextPage=Promise.withResolvers<void>();
    let convertingSecond=false;
    const browser=fakePDFBrowser({getItem:()=>null},{
      convert:async page=>{
        if(page!==2)return;
        convertingSecond=true;
        await nextPage.promise;
        if(interruption==='conversion error')return Response.json({error:'第二页转换失败'},{status:422});
        // Even if native conversion finishes after cancellation, its page is discarded.
      },
      measure:page=>{
        if(page!==3)return;
        assert.ok(convertingSecond,'the next page was measured while the current native conversion was pending');
        if(interruption==='user cancellation')controller.abort();
        nextPage.resolve();
        if(interruption==='lookahead error')throw Error('第三页准备失败');
      },
    });
    try{
      const options={...defaultDiagramPDFOptions(project),cover:'none' as const,layout:'1x1' as const};
      const expected=interruption==='user cancellation'?{name:'AbortError'}:
        {message:interruption==='conversion error'?'第二页转换失败':'第三页准备失败'};
      await assert.rejects(exportDiagramPDF(project,options,done=>progress.push(done),palette(),{signal:controller.signal}),expected);
      assert.deepEqual(progress,[1]);
      assert.equal(browser.blobs.length,2,'the lookahead page must never enter native conversion');
      assert.equal(browser.calls.addPage,1);
      assert.equal(browser.calls.save,0);
    }finally{nextPage.resolve();browser.restore();}
  });
}
