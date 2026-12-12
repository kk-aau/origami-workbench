import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {registerHooks} from 'node:module';
import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {createDiagramProject,adoptDiagramPose,updateDiagramAnnotations} from '../../src/app/diagramProject';
import {defaultModelView} from '../../src/app/modelViewState';
import type {DiagramSymbolAnnotation,DiagramAnnotation} from '../../src/app/diagramAnnotations';
import {diagramPDFDrawingLayout} from '../../src/app/diagramPDFDrawing';
import {diagramPDFStepSVG,diagramPDFStepArtwork} from '../../src/app/diagramPDF';
import {drawingSVG} from '../../src/app/diagramDrawing';
import {annotationBounds} from '../../src/app/diagramAnnotationSVG';
import {defaultDiagramPDFOptions,planDiagramPDF,diagramPDFCellContent,DIAGRAM_PDF_LAYOUTS} from '../../src/app/diagramPDFLayout';
import {readDiagramLineDefaults} from '../../src/app/diagramLineStyles';
import {readDiagramBasicSettings} from '../../src/app/diagramBasicSettings';
import {CAD_TURN_LABEL_SIZE} from '../../src/app/diagramCadSymbols';
const cssHook=registerHooks({load(url,context,nextLoad){return url.endsWith('.css')?{format:'module',source:'export default {};',shortCircuit:true}:nextLoad(url,context);}});
const {default:DiagramPDFExport,DiagramPDFPagePreview}=await import('../../src/components/DiagramPDFExport');cssHook.deregister();

const symbol=(id:string,kind:DiagramSymbolAnnotation['symbol'],position:[number,number],size=80):DiagramSymbolAnnotation=>({id,kind:'symbol',symbol:kind,position,size,rotation:0,color:'#da2134',width:.8,...(kind==='rotate'||kind==='rotateCCW'?{turnAngle:35}:{})});
function fixture(){
  const doc=blankDoc('纸外方向符号排版',100,100);doc.segments.push({id:'fold',a:[0,0],b:[100,100],assignment:'V',angle:180});
  let id=0,project=createDiagramProject(doc,()=>`pdf-directions-${++id}`),step=project.steps[0];
  project=adoptDiagramPose(project,step.id,step.beforeId,computeFlatFold(doc,undefined,{flatCreases:'marks'}),{...defaultModelView(),colors:{front:'#92b39d',back:'#f2d6a1',line:'#314c3e'}});
  return project;
}
const viewBox=(svg:string)=>svg.match(/viewBox="([^"]+)"/)![1].split(/\s+/).map(Number);
const paper=(svg:string)=>[...svg.matchAll(/<path\b[^>]*data-diagram-paper-face="\d+"[^>]*>/g)].map(match=>match[0]);
const inside=(outer:{x:number;y:number;width:number;height:number},inner:typeof outer)=>{
  const tolerance=1e-9;
  assert.ok(inner.x>=outer.x-tolerance&&inner.y>=outer.y-tolerance&&inner.x+inner.width<=outer.x+outer.width+tolerance&&inner.y+inner.height<=outer.y+outer.height+tolerance,JSON.stringify({outer,inner}));
};

test('snake export moves exterior instructions to the next side and leaves the paper and interior arrows intact',()=>{
  const p=fixture(),step=p.steps[0],outside=symbol('outside','flip',[300,50],25),insideArrow=symbol('inside','fold',[25,30],12);
  const annotations=[outside,insideArrow],snapshot=structuredClone(annotations),box={width:150,height:165};
  for(const direction of ['left','bottom','top'] as const){
    const layout=diagramPDFDrawingLayout(step.pose!,annotations,[],box,[],[],undefined,undefined,direction)!;
    assert.equal(layout.symbols[0].side,direction);assert.deepEqual(layout.main,[insideArrow]);inside(layout.frame,layout.symbols[0].bounds);
    const drawing=diagramPDFStepArtwork({...step,annotations},p.states,box,undefined,true,undefined,undefined,false,undefined,undefined,direction);
    assert.match(drawing,/data-pdf-direction-symbol="flip"/);assert.ok(drawing.includes(direction==='left'?'scale(-1 1)':direction==='bottom'?'rotate(90)':'rotate(270)'));
    assert.match(drawing,/translate\(25 30\)/,'interior fold arrow keeps its authored placement');
  }
  assert.deepEqual(annotations,snapshot);
});

test('a relocated rotation symbol inherits the project label size exactly like an individually styled symbol',()=>{
  const project=fixture();
  const arrow={...symbol('right','rotate',[400,50],30),cadProperties:{}};
  const p=updateDiagramAnnotations(project,project.steps[0].id,[arrow]);
  const box={width:170,height:105},basic=readDiagramBasicSettings(p);
  const baseline=diagramPDFStepSVG(p,p.steps[0],box);
  const settings={...basic,symbolStyles:{rotate:{cadProperties:{[CAD_TURN_LABEL_SIZE]:30}}}};
  const inherited=diagramPDFStepSVG({...p,basicSettings:settings},p.steps[0],box);
  const local=updateDiagramAnnotations(p,p.steps[0].id,[{...arrow,cadProperties:{[CAD_TURN_LABEL_SIZE]:30}}]);
  assert.match(inherited,/data-pdf-direction-symbol="rotate"/);
  assert.notEqual(inherited,baseline);
  assert.equal(inherited,diagramPDFStepSVG(local,local.steps[0],box));
});

test('adding distant view instructions leaves the PDF paper scale exactly unchanged for every selectable grid',()=>{
  const original=fixture(),step=original.steps[0],withSymbols=updateDiagramAnnotations(original,step.id,[symbol('flip','flip',[1400,-320],300),symbol('cw','rotate',[2000,50],900),symbol('ccw','rotateCCW',[-800,30],170)]),snapshot=structuredClone(withSymbols);
  for(const layout of DIAGRAM_PDF_LAYOUTS){
    const options={...defaultDiagramPDFOptions(original),cover:'none' as const,layout:layout.id},plan=planDiagramPDF(original,options),box=diagramPDFCellContent(step,plan.pages[0].cells[0],options,plan).imageRect;
    const before=diagramPDFStepSVG(original,step,box),after=diagramPDFStepSVG(withSymbols,withSymbols.steps[0],box);
    assert.equal(XMLValidator.validate(after),true);
    assert.deepEqual(viewBox(after),viewBox(before),layout.id);assert.deepEqual(paper(after),paper(before),layout.id);
    assert.equal((after.match(/data-pdf-direction-symbol=/g)??[]).length,3);assert.match(after,/35°/);
    assert.ok(Math.abs(viewBox(after)[2]/viewBox(after)[3]-box.width/box.height)<1e-12);
  }
  assert.deepEqual(withSymbols,snapshot);
});

test('PDF margin slots retain all exterior directions on their respective sides without overlapping paper or one another',()=>{
  const project=fixture(),pose=project.steps[0].pose!;
  const annotations=[symbol('left','flip',[-900,50],400),symbol('right-a','rotate',[1000,10],500),symbol('right-b','rotateCCW',[1000,90],200),symbol('top','flip',[50,-700],120),symbol('bottom','rotate',[50,900],400)];
  const layout=diagramPDFDrawingLayout(pose,annotations,[],{width:160,height:200})!;
  assert.equal(layout.main.length,0);assert.equal(layout.symbols.length,5);
  assert.deepEqual(layout.symbols.map(item=>item.side).sort(),['bottom','left','right','right','top']);
  for(const item of layout.symbols){assert.ok(item.scale>0);assert.equal(item.penWidth,item.annotation.width,'fitting an oversized direction icon must retain its readable pen width');inside(layout.frame,item.bounds);}
  const right=layout.symbols.filter(item=>item.side==='right').sort((a,b)=>a.bounds.y-b.bounds.y);
  assert.ok(right[0].bounds.y+right[0].bounds.height<right[1].bounds.y);
});

test('paper-overlapping arrows retain saved placement while ordinary SVG still includes distant source coordinates',()=>{
  const project=fixture(),pose=project.steps[0].pose!,insideArrow=symbol('inside','rotate',[60,40],25),outside=symbol('outside','flip',[1200,50],180),annotations=[insideArrow,outside];
  const layout=diagramPDFDrawingLayout(pose,annotations)!;assert.deepEqual(layout.main,[insideArrow]);assert.equal(layout.symbols.length,1);
  const next=updateDiagramAnnotations(project,project.activeStepId,annotations),pdf=diagramPDFStepSVG(next,next.steps[0]),ordinary=drawingSVG(pose,annotations,'','');
  assert.ok(viewBox(ordinary)[2]>1000);assert.ok(viewBox(pdf)[2]<200);
  assert.match(pdf,/translate\(60 40\)/);assert.match(ordinary,/translate\(1200 50\)/);
  assert.deepEqual(next.steps[0].annotations,annotations);
});

test('a paper-exterior symbol follows the authored position along its edge in both directions',()=>{
  const project=fixture(),pose=project.steps[0].pose!,size={width:150,height:165};
  for(const vertical of [true,false]){
    const make=(at:number)=>symbol('move','flip',vertical?[250,at]:[at,-250],12);
    const a=diagramPDFDrawingLayout(pose,[make(25)],[],size)!,b=diagramPDFDrawingLayout(pose,[make(70)],[],size)!;
    const from=a.symbols[0],to=b.symbols[0];
    assert.equal(from.side,vertical?'right':'top');
    assert.ok(Math.abs((vertical?to.y-from.y:to.x-from.x)-45)<1e-9);
    assert.equal(vertical?from.x:from.y,vertical?to.x:to.y);
    assert.deepEqual(a.frame,b.frame);
  }
});

test('symbols crowded at the edge stay inside the frame and retain their authored order',()=>{
  const pose=fixture().steps[0].pose!;
  const marks=[82,83,84,85,86].map((y,i)=>symbol('crowded-'+i,'flip',[500,y],26));
  const {symbols,frame}=diagramPDFDrawingLayout(pose,[...marks].reverse(),[],{width:130,height:100})!;
  assert.deepEqual(symbols.map(item=>item.annotation.id),marks.map(item=>item.id));
  for(const [i,item] of symbols.entries()){
    inside(frame,item.bounds);
    if(i)assert.ok(symbols[i-1].bounds.y+symbols[i-1].bounds.height<item.bounds.y);
  }
});

test('a direction centered outside the paper uses its margin even when its arrow overlaps or touches the paper edge',()=>{
  const project=fixture(),step=project.steps[0],pose=step.pose!,initial=symbol('near-edge','rotate',[0,0],65),bounds=annotationBounds([initial])!;
  const centered=(x:number):DiagramSymbolAnnotation=>({...initial,position:[x-bounds.x-bounds.width/2,50-bounds.y-bounds.height/2]});
  for(const annotation of [centered(101),{...initial,position:[100-bounds.x,50-bounds.y-bounds.height/2] as [number,number]}]){
    const source=annotationBounds([annotation])!;assert.ok(source.x<=100&&source.x+source.width>100);
    const layout=diagramPDFDrawingLayout(pose,[annotation])!;assert.equal(layout.symbols.length,1);assert.equal(layout.main.length,0);
    const next=updateDiagramAnnotations(project,step.id,[annotation]);assert.deepEqual(viewBox(diagramPDFStepSVG(next,next.steps[0])),viewBox(diagramPDFStepSVG(project,step)));
  }
  assert.deepEqual(diagramPDFDrawingLayout(pose,[centered(99)])!.main,[centered(99)]);
});

test('PDF preview embeds the same size-aware SVG used by the PDF page painter',()=>{
  const initial=fixture(),project=updateDiagramAnnotations(initial,initial.activeStepId,[symbol('far-cw','rotate',[2000,50],200)]),step=project.steps[0];
  const options=defaultDiagramPDFOptions(project),plan=planDiagramPDF(project,options),cell=plan.pages[0].cells[0],box=diagramPDFCellContent(step,cell,options,plan).imageRect;
  const markup=renderToStaticMarkup(createElement(DiagramPDFPagePreview,{project,options,plan,pageIndex:0,palette:readDiagramLineDefaults()}));
  const panel=markup.slice(markup.indexOf('<g data-pdf-step="1">'));
  assert.match(panel,/<svg/);assert.doesNotMatch(panel,/data:image\/svg/);
  assert.deepEqual(viewBox(panel),viewBox(diagramPDFStepSVG(project,step,box)));
  assert.deepEqual(paper(panel),paper(diagramPDFStepSVG(project,step,box)));
  assert.match(panel,/data-pdf-direction-symbol="rotate"/);
});

test('PDF dialog waits for prepared paper instead of initially exposing a transparent preview or enabled download',()=>{
  const project=fixture();project.steps[0].pose!.result.layers={status:'unknown',message:'尚未恢复层序。'};
  const markup=renderToStaticMarkup(createElement(DiagramPDFExport,{project,options:defaultDiagramPDFOptions(project),onSettingsChange:()=>{},onClose:()=>{}}));
  assert.match(markup,/aria-busy="true"/);assert.match(markup,/正在准备步骤折图/);
  assert.doesNotMatch(markup,/data-pdf-step=/);assert.match(markup,/<button[^>]*disabled=""[^>]*>导出 PDF<\/button>/);
});

test('back-side rotated paper, normal teaching lines and source CP remain untouched by PDF-only relocation',()=>{
  const project=fixture(),step=project.steps[0];step.pose!.view={...step.pose!.view!,side:'back',rotation:37};
  const line:DiagramAnnotation={id:'teaching',kind:'line',a:[30,25],b:[75,60],style:'mountain',color:'#1646ad',width:1.2};
  const annotations=[line,symbol('outside','rotateCCW',[-1200,0],300)],next=updateDiagramAnnotations(project,step.id,annotations),snapshot=structuredClone(next);
  const svg=diagramPDFStepSVG(next,next.steps[0],{width:220,height:120});assert.match(svg,/#1646ad/);assert.match(svg,/data-pdf-direction-symbol="rotateCCW"/);
  const plain=diagramPDFStepSVG(project,step,{width:220,height:120});
  function facesInPaperUnits(artwork:string) {
    const [,,width,height]=viewBox(artwork),unitsPerPoint=Math.max(width/220,height/120);
    return paper(artwork).map(face=>{
      const pen=face.match(/ stroke-width="([^"]+)"/);
      assert.ok(pen&&Number(pen[1])>0);
      return {path:face.replace(pen[0],''),pen:Number(pen[1])*unitsPerPoint};
    });
  }
  const actual=facesInPaperUnits(svg),expected=facesInPaperUnits(plain);
  assert.equal(expected.length,2);
  assert.deepEqual(actual.map(face=>face.path),expected.map(face=>face.path));
  actual.forEach((face,i)=>assert.ok(Math.abs(face.pen-expected[i].pen)<1e-9));
  assert.deepEqual(next,snapshot);assert.deepEqual(next.states,project.states);
});
