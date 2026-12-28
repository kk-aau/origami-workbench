import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {registerHooks} from 'node:module';
import {defaultDisplayLayers} from '../../src/app/displayLayers';
import {getGridReferenceBounds} from '../../src/app/paper';
import {importCP} from '../../src/core/formats';
import {paperGridGeometry} from '../../src/app/gridGeometry';

const cssHook=registerHooks({load(url,context,nextLoad){
  return url.endsWith('.css')?{format:'module',source:'export default {};',shortCircuit:true}:nextLoad(url,context);
}});
const {default:CreaseCanvas}=await import('../../src/components/CreaseCanvas');
cssHook.deregister();

function centredPaper(){
  return importCP([
    '1 -150 -150 0 -150','1 0 -150 150 -150','1 150 -150 150 150',
    '1 150 150 -150 150','1 -150 150 -150 -150','4 -900 900 900 -900',
  ].join('\n')).doc;
}

test('square reference ignores mismatched, open and nonrectangular outlines',()=>{
  const doc=centredPaper(),base={x:0,y:0,width:300,height:300};
  assert.deepEqual(getGridReferenceBounds(doc,'triangular'),base);
  assert.deepEqual(getGridReferenceBounds(doc),base);
  assert.deepEqual(getGridReferenceBounds({...doc,paper:{width:320,height:300}},'square'),{...base,width:320});
  assert.deepEqual(getGridReferenceBounds({...doc,segments:doc.segments.slice(1)},'square'),base);
  doc.segments[0].b=[0,-140];doc.segments[1].a=[0,-140];
  assert.deepEqual(getGridReferenceBounds(doc,'square'),base);
});

for(const divisions of [3,27,32,37])for(const gridScope of ['paper','canvas'] as const){
  test(`centred paper grid and snap share all ${divisions} divisions (${gridScope})`,()=>{
    const doc=centredPaper();
    const grid=paperGridGeometry(getGridReferenceBounds(doc,'square'),divisions,{pattern:'square'});
    for(const initialTutorialView of [{x:-180,y:-180,w:360,h:360},{x:82,y:71,w:90,h:90}]){
      const html=renderToStaticMarkup(createElement(CreaseCanvas,{
        initialTutorialView,doc,selected:new Set<string>(),onSelect(){},onChange(){},tool:'select',preset:'M',
        displayLayers:defaultDisplayLayers(),onDisplayLayersChange(){},grid:true,gridPattern:'square',gridScope,divisions,snap:true,lockBoundary:false,onPoint(){},onMessage(){},fitToken:0,
        measurements:{L1:0,L2:0,A1:0,A2:0,A3:0},lengthDetails:{},onMeasurement(){},
      }));
      const tile=html.match(/<pattern [^>]*data-grid-pattern="square"[^>]*>/)?.[0];
      assert.ok(tile);
      assert.match(tile,/patternTransform="translate\(-150 -150\) rotate\(0\)"/);
      assert.equal(html.includes('data-grid-paper-fill="boundary"'),gridScope==='paper');
      for(const axis of ['width','height']){
        const step=Number(tile.match(new RegExp(axis+'="([^"]+)"'))?.[1]);
        for(let i=0;i<=divisions;i++){
          const target=-150+i*300/divisions,[x,y]=grid.snap([target+.01,target-.01]);
          assert.ok(Math.abs(x-target)<1e-10&&Math.abs(y-target)<1e-10);
          assert.equal(-150+i*step,x);
        }
      }
    }
  });
}
