import assert from 'node:assert/strict';
import {test} from 'node:test';
import {drawingSVG} from '../../src/app/diagramDrawing';
import {defaultDiagramLineDefaults} from '../../src/app/diagramLineStyles';
import {diagramLocalSurface} from '../../src/app/diagramLocalSurface';
import type {DiagramLineAnnotation} from '../../src/app/diagramAnnotations';
import type {DiagramPose} from '../../src/app/diagramProject';
import {computeModelSurface} from '../../src/app/modelSurfaceAnalysis';
import {defaultModelView} from '../../src/app/modelViewState';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import type {Point} from '../../src/core/types';
import {svgElements,type SvgElementNode} from '../helpers/svgElements';

// A short flap on the right folds almost to the left edge. Its true free edge
// and the outline are distinct, including throughout the middle 40 mm.
function foldedFlap():DiagramPose {
  const cp=blankDoc('纸舌',100,100),tip=100-1e-7;
  const boundary:Point[]=[[0,0],[50,0],[50,30],[tip,30],[tip,70],[50,70],[50,100],[0,100],[0,70],[0,30]];
  cp.segments=boundary.map((a,i)=>({id:'paper-'+i,a,b:boundary[(i+1)%boundary.length],assignment:'B',angle:0}));
  cp.segments.push({id:'crease',a:[50,30],b:[50,70],assignment:'V',angle:180});
  const result=computeFlatFold(cp);
  assert.equal(result.layers.status,'solved');
  delete result.layers.faceOrder; // Retain the certified local relation, as in a saved local-order step.
  return {sourceStateId:'before',sourceRevision:0,sourceDoc:cp,result,view:defaultModelView()};
}

const outer=(a:Point,b:Point)=>Math.abs(a[0])<1e-9&&Math.abs(b[0])<1e-9&&Math.abs(a[1]-b[1])>1e-9;
const midEdge=(a:Point,b:Point)=>outer(a,b)&&Math.min(a[1],b[1])<50&&Math.max(a[1],b[1])>50;
test('纸舌夹具在轮廓中段有真实的外边和独立的内纸边',()=>{
  const pose=foldedFlap();
  const lightweight=diagramLocalSurface(pose)!.boundaries!;
  assert.ok(lightweight.ambiguousEdges>0);
  assert.ok(!lightweight.edges.some(({a,b})=>midEdge(a,b)));
  const verified=computeModelSurface({result:pose.result,side:'front',bothSides:true,shadows:false});
  assert.ok(verified.status==='complete'&&verified.exact);
  const surface=verified.exact;
  const point=(index:number):Point=>[surface.vertexXY[2*index],surface.vertexXY[2*index+1]];
  const pairs=Array.from({length:surface.boundaryVertices.length/2},(_,i)=>
    [point(surface.boundaryVertices[2*i]),point(surface.boundaryVertices[2*i+1])]);
  assert.ok(pairs.some(([a,b])=>midEdge(a,b)));
  assert.ok(pairs.some(([a,b])=>[a,b].every(p=>Math.abs(p[0]-1e-7)<1e-9)&&Math.abs(a[1]-b[1])>39.99));
});

// Read the painted geometry, whether the renderer uses individual lines or a
// single stroke with several M/L subpaths. Duplicate intervals double the ink.
function continuousOuterWidth(nodes:SvgElementNode[]):number {
  const spans:{lo:number;hi:number;width:number}[]=[];
  for (const {tag,attrs} of nodes) {
    if (attrs['data-region-boundary']!=='true'&&attrs['data-diagram-top-boundary']!=='true') continue;
    const pieces=tag==='line'?[[+attrs.x1,+attrs.y1,+attrs.x2,+attrs.y2]]:
      (attrs.d??'').split(/(?=M)/i).map(subpath=>(subpath.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)??[]).map(Number));
    for (const [x,y,u,v] of pieces) if (outer([x,y],[u,v])) {
      spans.push({lo:Math.min(y,v),hi:Math.max(y,v),width:Number(attrs['stroke-width'])});
    }
  }
  let end=0;
  for (const {lo,hi} of spans.sort((a,b)=>a.lo-b.lo)) {
    assert.ok(Math.abs(lo-end)<1e-8,`外轮廓区间在 y=${end} 与 ${lo} 之间存在缺口或重描`);
    end=hi;
  }
  assert.ok(Math.abs(end-100)<1e-8,'完整画出 100 mm 的外轮廓');
  assert.equal(new Set(spans.map(span=>span.width)).size,1);
  return spans[0].width;
}

// A two-color 2×1 PNG exercises the image texture path, including its material clipping.
const texture='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGMIWNCUt6AHAAolAw0FFXYtAAAAAElFTkSuQmCC';
for(const annotated of [false,true])test(`局部层序${annotated?'有':'无'}标注时均以指定宽度画全纸边并保留不透明纹理`,()=>{
  const pose=foldedFlap();
  pose.sourceDoc.metadata={paperPatterns:{front:texture,back:texture}};
  const line:DiagramLineAnnotation={id:'hint',kind:'line',style:'valley',a:[15,40],b:[30,60],color:'#5745ae',width:.7};
  const widths=[.7,1.4].map(width=>{
    const palette=defaultDiagramLineDefaults();
    palette.boundary={...palette.boundary,width,globalFields:['width']};
    const svg=drawingSVG(pose,annotated?[line]:[],'','',undefined,[],true,palette);
    const nodes=svgElements(svg);
    assert.equal(svg.includes(line.color),annotated);
    assert.ok(nodes.some(n=>n.tag==='path'&&n.attrs['data-region-fill']==='true'&&(n.attrs['fill-opacity']??'1')==='1'));
    assert.doesNotMatch(svg,/fill-opacity="0\.09"/);
    assert.ok(nodes.some(n=>n.tag==='image'&&n.attrs.href===texture));
    assert.ok(nodes.some(n=>n.tag==='use'&&n.attrs.href?.startsWith('#paper-print-')&&n.parent?.attrs.opacity==='1'));
    return continuousOuterWidth(nodes);
  });
  assert.ok(widths[0]>0);
  assert.equal(widths[1],2*widths[0]);
});
