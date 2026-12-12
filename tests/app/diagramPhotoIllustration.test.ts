import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {adoptDiagramPose,appendDiagramStep,createDiagramProject,validateDiagramProject} from '../../src/app/diagramProject';
import {computeFlatFold} from '../../src/core/flatFold';
import {diagramDrawingFrame} from '../../src/app/diagramDrawing';
import {readIndexedDiagram,writeIndexedDiagram} from '../../src/app/diagramIndexedFile';
import {parsePhotoIllustration,photoIllustrationSVG} from '../../src/app/photoIllustrationArtwork';
import {insertDiagramImage} from '../../src/app/diagramImageInsert';
import {defaultDiagramPDFOptions,planDiagramPDF} from '../../src/app/diagramPDFLayout';
import {diagramPDFPageSVG} from '../../src/app/diagramPDFPage';
import {defaultDiagramLineDefaults} from '../../src/app/diagramLineStyles';

const source='<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 40 20"><title>纸鹤 &amp; 折图</title><defs><clipPath id="body-mask"><path d="M0 0 L40 0 L10 20 Z" clip-rule="evenodd"/></clipPath></defs><g id="paper-faces" clip-path="url(#body-mask)" opacity=".75"><path d="M0 0L40 0L40 20L0 20Z" fill="#248cbb"/></g></svg>';
const raster='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';
test('photo illustration keeps source and vector clipping through step placement, indexed save, reopen and PDF layout',async()=>{
  const original=createDiagramProject(blankDoc('照片折图',100,100)),p=appendDiagramStep(original),art=parsePhotoIllustration(source);
  const image={name:'蓝色纸鹤',dataUrl:raster,pixelWidth:1,pixelHeight:1,source:'file' as const,photoIllustration:art};
  const placed=insertDiagramImage(p,p.activeStepId,image,'photo-1').project;
  const {project}=await readIndexedDiagram(await writeIndexedDiagram(placed));
  validateDiagramProject(project);
  assert.equal(project.steps[0].images,undefined);
  assert.deepEqual(project.steps[1].images![0].photoIllustration,art);
  assert.deepEqual(project.states,p.states);
  const options={...defaultDiagramPDFOptions(project),cover:'none' as const},layout=planDiagramPDF(project,options);
  const pages=layout.pages.map((_,i)=>diagramPDFPageSVG(project,options,layout,i,defaultDiagramLineDefaults(),true)).join('');
  assert.ok(pages.includes('#248cbb'));assert.match(pages,/clip-path="url\(#[^"]*body-mask\)"/);
  assert.doesNotMatch(pages,/<image\b/);
  const first=photoIllustrationSVG(art,0,0,40,20),second=photoIllustrationSVG(art,0,0,40,20);
  assert.notEqual(first.match(/<clipPath id="([^"]+)"/)?.[1],second.match(/<clipPath id="([^"]+)"/)?.[1]);
});
test('embedded photo artwork is limited to self-contained paper paths, including on project reopen',()=>{
  for(const value of [source.replace('fill="#248cbb"','fill="url(https://example.org/x)"'),source.replace('<g id=','<script/> <g id='),
    source.replace('<g id=','<g onload="run()" id='),source.replace('url(#body-mask)','url(#another-image)')]){
    assert.throws(()=>photoIllustrationSVG({svg:value,box:{x:0,y:0,width:40,height:20}},0,0,40,20),/SVG/);
  }
});
test('structure photo retains translated facets and independently scoped gradients in a reopened PDF step',async()=>{
  const gradients='<defs><linearGradient id="shade" gradientUnits="userSpaceOnUse" x1="-3" y1="1" x2="4.25" y2="2"><stop stop-color="#eeeedd" stop-opacity=".92"/><stop offset="1" stop-color="#eeeedd" stop-opacity="0"/></linearGradient></defs>';
  const layer='<g id="low-contrast-paper-folds" clip-path="url(#body-mask)" fill-rule="evenodd"><path transform="translate(-1 2.5)" d="M0 0L4 0L4 3Z" fill="url(#shade)" stroke="#babaaa" stroke-width="1" stroke-linejoin="round"/></g>';
  const input=source.replace('</svg>',gradients+layer+'</svg>'),art=parsePhotoIllustration(input);
  const image={name:'结构折图',dataUrl:raster,pixelWidth:1,pixelHeight:1,source:'file' as const,photoIllustration:art};
  const initial=createDiagramProject(blankDoc('插图',40,20));
  const first=insertDiagramImage(initial,initial.activeStepId,image,'first').project;
  const second=insertDiagramImage(first,first.activeStepId,image,'second').project;
  const {project}=await readIndexedDiagram(await writeIndexedDiagram(second));
  assert.deepEqual(project.steps[0].images!.map(im=>im.photoIllustration?.svg),[input,input]);
  const options={...defaultDiagramPDFOptions(project),cover:'none' as const},layout=planDiagramPDF(project,options);
  const page=diagramPDFPageSVG(project,options,layout,0,defaultDiagramLineDefaults(),true);
  const ids=[...page.matchAll(/<linearGradient id="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,2);assert.equal(new Set(ids).size,2);
  for(const id of ids)assert.ok(page.includes(`fill="url(#${id})"`));
  for(const value of ['transform="translate(-1 2.5)"','stop-opacity=".92"','stroke-linejoin="round"','fill-rule="evenodd"'])assert.ok(page.includes(value));
  assert.doesNotMatch(page,/<image\b/);
  for(const bad of [input.replace('fill="url(#shade)"','fill="url(#body-mask)"'),
    input.replace('stop-color="#eeeedd"','stop-color="url(https://example.org/paint)"'),
    input.replace('gradientUnits="userSpaceOnUse"','href="#body-mask"'),input.replace('translate(-1 2.5)','translate(2) rotate(30)')])
    assert.throws(()=>parsePhotoIllustration(bad),/SVG/);
});
test('inserting a photo beside an already drawn step preserves its visible folded sheet',()=>{
  const doc=blankDoc('已有折图',120,80),p=createDiagramProject(doc);
  const drawn=adoptDiagramPose(p,p.activeStepId,p.states[0].id,computeFlatFold(doc));
  const image={name:'插图',dataUrl:raster,pixelWidth:1,pixelHeight:1,source:'file' as const,photoIllustration:parsePhotoIllustration(source)};
  const {image:placed,project}=insertDiagramImage(drawn,p.activeStepId,image,'beside-paper');
  const original=diagramDrawingFrame(drawn.steps[0].pose,[]);
  assert.equal(project.steps[0].paperVisible,true);assert.ok(project.steps[0].pose);
  assert.ok(placed.position[0]>=original.x+original.width);
});
