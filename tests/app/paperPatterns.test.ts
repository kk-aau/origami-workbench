import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blankDoc} from '../../src/app/state';
import {readPaperPatterns,withPaperPatterns} from '../../src/app/paperPatterns';
import {paperPrintMatrix} from '../../src/app/diagramPaperPatternSVG';
import {createDiagramProject,importDiagramProject,exportDiagramProject} from '../../src/app/diagramProject';
import {defaultDiagramBasicSettings,initializeDiagramBasicPaper} from '../../src/app/diagramBasicSettings';
import {diagramModelMarkup} from '../../src/app/diagramDrawing';
import {defaultModelView} from '../../src/app/modelViewState';
import {prepareArtworkProject,exportArtworkProject} from '../../src/app/artworkProject';
import {decodeArtworkArchive,encodeArtworkArchive} from '../../src/app/artworkArchive';
import {emptyFoldedModelCollection} from '../../src/app/foldedModelCollection';
import {tessPreset} from '../../src/app/tessellation';
import {diagramCPForTransfer} from '../../src/app/diagramEditorCP';
import {applyDiagramCPEdit,applyReturnedDiagramCP} from '../../src/app/diagramCPEditing';
import {creasePatternSVG} from '../../src/app/creasePatternSVG';
import {defaultCreaseDisplay} from '../../src/app/creaseDisplay';
import {foldedModelSVG} from '../../src/app/foldedModelSVG';
import {computeFlatFold,recomputeFlatLayers} from '../../src/core/flatFold';
import type {FoldGraph} from '../../src/core/types';
import {getPaperBounds} from '../../src/app/paper';
import {modelSourcePresentation} from '../../src/app/modelPaperPrint';
import {buildFold} from '../../src/core/geometry';
import {extractFoldSelection} from '../../src/app/foldSelection';
import {foldedModelCollectionReducer} from '../../src/app/foldedModelCollection';
import {startModelBoardExport} from '../../src/app/modelBoardExportTask';
import {startModelComparisonExport} from '../../src/app/modelComparisonExportTask';

const fiber=(color:string)=>'data:image/webp;base64,'+readFileSync(new URL('../../src/assets/fiber-paper/'+color+'.webp',import.meta.url)).toString('base64');

test('current full and selected models use editor paper while unrelated and historical models retain their own print',()=>{
  const red={front:fiber('kraft')},blue={front:fiber('teal')};
  const original=withPaperPatterns(blankDoc('当前源',100,100),blue);
  original.segments.push({id:'fold',a:[0,0],b:[100,100],assignment:'M',angle:-180});
  const live=withPaperPatterns(original,red);
  const full={doc:original,graph:buildFold(original).graph};
  const second=blankDoc('第二张',100,100);
  const multi={...live,paper:{width:300,height:100},segments:[...live.segments,...second.segments.map(line=>({
    ...line,id:'other-'+line.id,a:[line.a[0]+200,line.a[1]] as [number,number],b:[line.b[0]+200,line.b[1]] as [number,number],
  }))]};
  const selected=extractFoldSelection(multi,new Set(['fold'])).doc;
  const subset={doc:selected,graph:buildFold(selected).graph};
  const history=withPaperPatterns(blankDoc('旧源',80,80),blue);
  const old={doc:history,graph:buildFold(history).graph};
  for(const [source,editor] of [[full,live],[subset,multi]] as const){
    const {current,paper}=modelSourcePresentation(source,editor);
    assert.equal(current,true);assert.deepEqual(paper?.patterns,red);
    assert.equal(modelSourcePresentation(source,withPaperPatterns(editor,undefined)).paper,undefined);
  }
  const stale=modelSourcePresentation(old,live);
  assert.equal(stale.current,false);assert.deepEqual(stale.paper?.patterns,blue);
  assert.deepEqual(stale.paper?.bounds,getPaperBounds(history));
  assert.deepEqual(modelSourcePresentation(full,history).paper?.patterns,blue);
});

test('saved mixed model collections use their source textures in single, comparison and board exports',async()=>{
  let models=emptyFoldedModelCollection();
  for(const [id,side,length] of [['a','kraft',80],['b','teal',100]] as const){
    const doc=withPaperPatterns(blankDoc(id,length,length),{front:fiber(side),back:fiber(side)});
    models=foldedModelCollectionReducer(models,{type:'add',id,name:id,source:{doc,graph:buildFold(doc).graph},result:computeFlatFold(doc)});
  }
  const saved=exportArtworkProject({editor:models.entries[0].source.doc,models,diagram:null,simulation:null,construction:{tessellation:tessPreset('ring'),curve:null}});
  const restored=prepareArtworkProject(saved),[first,second]=restored.models.entries;
  for(const [entry,print,other] of [[first,'kraft','teal'],[second,'teal','kraft']] as const){
    const paper=modelSourcePresentation(entry.source,restored.editor).paper;
    // Restored models use wireframes until their saved geometry is reanalysed.
    const result=recomputeFlatLayers(entry.history.present!),view={...defaultModelView(),layout:'both' as const,paper};
    entry.history.present=result;
    const single=foldedModelSVG(result,{name:entry.id,side:'front',paper});
    const comparison=await startModelComparisonExport(result,entry.id,view).promise;
    assert.equal(comparison.status,'complete');
    assert.deepEqual(paper?.patterns,{front:fiber(print),back:fiber(print)},entry.id+' material');
    if(comparison.status==='complete')for(const [format,svg] of [['single',single],['comparison',decodeURIComponent(comparison.svg)]]){
      assert.ok(svg.includes(fiber(print)),entry.id+' '+format);assert.ok(!svg.includes(fiber(other)));
    }
  }
  const board=await startModelBoardExport(restored.models).promise;
  assert.equal(board.status,'complete');
  if(board.status==='complete'){
    const panels=[...board.svg.matchAll(/href="data:image\/svg\+xml;charset=utf-8,([^"]+)"/g)].map(match=>decodeURIComponent(match[1]));
    assert.equal(panels.length,2);
    assert.ok(panels.some(panel=>panel.includes(fiber('kraft'))&&!panel.includes(fiber('teal'))));
    assert.ok(panels.some(panel=>panel.includes(fiber('teal'))&&!panel.includes(fiber('kraft'))));
  }
});

test('both printed sides travel inside drawing and ORIW files, and remain separately selectable after reload',()=>{
  const patterns={front:fiber('kraft'),back:fiber('teal'),styles:{front:{mode:'color',color:'#955136',texture:'washi',upload:fiber('teal')},back:{mode:'image',color:'#114477',texture:'none'}}} as const;
  const paper=blankDoc('双面纸',120,80),editor=withPaperPatterns(paper,patterns);
  const diagram=initializeDiagramBasicPaper(createDiagramProject(paper),{...defaultDiagramBasicSettings(120,80),paperPatterns:patterns});
  const saved=exportArtworkProject({editor,diagram,models:emptyFoldedModelCollection(),simulation:null,construction:{tessellation:tessPreset('ring'),curve:null}});
  const reopened=prepareArtworkProject(JSON.stringify(decodeArtworkArchive(encodeArtworkArchive(saved))));
  assert.deepEqual(readPaperPatterns(reopened.editor.metadata?.paperPatterns),patterns);
  const drawings=[reopened.diagram!,importDiagramProject(exportDiagramProject(diagram))];
  for(const drawing of drawings){
    assert.deepEqual(drawing.basicSettings?.paperPatterns,patterns);
    for(const side of ['front','back'] as const){
      const svg=diagramModelMarkup(drawing.steps[0].pose!,{...defaultModelView(),side},false,[],undefined,drawing.basicSettings!.paperPatterns);
      assert.match(svg,new RegExp('<use href="#[^"]+-'+side+'"'));
      assert.doesNotMatch(svg,new RegExp('<use href="#[^"]+-'+(side==='front'?'back':'front')+'"'));
    }
  }
  assert.deepEqual(withPaperPatterns(editor,undefined).segments,editor.segments);
  assert.equal(readPaperPatterns({front:'data:image/png;base64,AAAA',back:'https://example.invalid/p.png'}),undefined);
});

test('affine paper coordinates stay attached to all three vertices when the sheet changes pose',()=>{
  const matrix=paperPrintMatrix([[3,5],[9,5],[3,7]],[[1,2],[1,8],[5,3]])!;
  const [a,b,c,d,e,f]=matrix;
  const projected=(x:number,y:number)=>[a*x+c*y+e,b*x+d*y+f];
  assert.deepEqual(projected(3,5),[1,2]);assert.deepEqual(projected(9,5),[1,8]);assert.deepEqual(projected(3,7),[5,3]);
  assert.equal(paperPrintMatrix([[0,0],[1,0],[2,0]],[[1,1],[2,2],[3,3]]),null);
});

test('editor adoption and returns update geometry while each workspace retains its own paper on both sides',()=>{
  const drawingPrint={front:fiber('kraft')},editorPrint={back:fiber('teal')};
  const paper=withPaperPatterns(blankDoc(),drawingPrint);
  const diagram=createDiagramProject(paper),step=diagram.steps[0],state=diagram.states[1];
  diagram.basicSettings={...defaultDiagramBasicSettings(),paperPatterns:drawingPrint};
  const outgoing=diagramCPForTransfer(paper);
  assert.equal(outgoing.metadata?.paperPatterns,undefined);
  const unprintedSimulation={...paper,metadata:{...paper.metadata,simulationPaperPatterns:null}};
  assert.equal(diagramCPForTransfer(outgoing,unprintedSimulation).metadata?.simulationPaperPatterns,null);
  const edited=withPaperPatterns(withPaperPatterns(outgoing,editorPrint),editorPrint,'simulationPaperPatterns');
  assert.equal(applyReturnedDiagramCP(diagram,step.id,state.id,state.revision,edited),diagram);
  const changed=structuredClone(edited);
  changed.segments.push({id:'new-crease',a:[0,0],b:[200,200],assignment:'V',angle:180});
  for(const updated of [applyDiagramCPEdit(diagram,step.id,state.id,changed),applyReturnedDiagramCP(diagram,step.id,state.id,state.revision,changed)]){
    const destination=updated.states.find(s=>s.id===state.id)!;
    assert.deepEqual(destination.doc.segments,changed.segments);
    assert.deepEqual(destination.doc.metadata?.paperPatterns,drawingPrint);
    assert.equal(destination.doc.metadata?.simulationPaperPatterns,undefined);
    assert.deepEqual(updated.basicSettings,diagram.basicSettings);
    assert.equal(destination.revision,state.revision+1);
  }
});

test('paper prints stay off CP exports and follow the visible material side in flat exports',()=>{
  const patterns={front:fiber('kraft'),back:fiber('teal')};
  const paper=blankDoc('双面平折'),doc=withPaperPatterns(paper,patterns),display=defaultCreaseDisplay();
  assert.equal(creasePatternSVG(doc,display),creasePatternSVG(paper,display));
  let source!:FoldGraph;
  const result=computeFlatFold(doc,undefined,{},graph=>{source=graph;});
  const material={patterns,source:source.vertices_coords,bounds:getPaperBounds(doc)};
  for(const side of ['front','back'] as const){
    const svg=foldedModelSVG(result,{name:doc.name,side,paper:material});
    assert.match(svg,new RegExp('<pattern id="[^"]+-0" href="#[^"]+-'+side+'"'));
    assert.match(svg,/<polygon[^>]+fill="url\(#model-print-/);
    assert.equal(svg.includes('scale(-1 1)'),side==='back');
    assert.doesNotMatch(foldedModelSVG(result,{name:doc.name,side,paper:material,displayStyle:'wire'}),/<image /);
  }
});
