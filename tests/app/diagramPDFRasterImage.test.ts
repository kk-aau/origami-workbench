import test from 'node:test';
import assert from 'node:assert/strict';
import {diagramPDFPanelPixels,rasterizeDiagramPDFPanel} from '../../src/app/diagramPDFRasterImage';

test('the default 300 dpi uses the printed size of the figure and excludes empty letterbox space',()=>{
  assert.deepEqual(diagramPDFPanelPixels({width:400,height:200},{width:144,height:144}),{width:600,height:300});
  assert.deepEqual(diagramPDFPanelPixels({width:20,height:40},{width:144,height:144},'xMaxYMax meet'),{width:300,height:600});
  assert.deepEqual(diagramPDFPanelPixels({width:400,height:200},{width:144,height:144},'none'),{width:600,height:600});
  assert.deepEqual(diagramPDFPanelPixels({width:400,height:200},{width:144,height:144},'xMinYMin slice'),{width:1200,height:600});
});

test('A3 at 600 dpi fits while an oversized or very wide imported placement has bounded canvas memory',()=>{
  const a3={width:297*72/25.4,height:420*72/25.4};
  assert.deepEqual(diagramPDFPanelPixels(a3,a3,undefined,600),{width:7016,height:9921});
  for(const box of [{width:100000,height:30000},{width:1,height:100000},{width:50000,height:50000}]){
    const {width,height}=diagramPDFPanelPixels(box,box);
    assert(width>=1&&height>=1&&Math.max(width,height)<=12000&&width*height<=72000000);
  }
});

test('custom DPI samples the actual placement, including fractional DPI and fitting',()=>{
  const view={width:200,height:100},slot={width:144,height:144};
  assert.deepEqual(diagramPDFPanelPixels(view,slot,undefined,150),{width:300,height:150});
  assert.deepEqual(diagramPDFPanelPixels(view,slot,undefined,287.5),{width:575,height:288});
  assert.deepEqual(diagramPDFPanelPixels(view,slot,'none',1200),{width:2400,height:2400});
});

test('explicit DPI above either canvas budget gives a usable smaller DPI instead of downsampling',()=>{
  for(const box of [{width:800,height:800},{width:1000,height:5}]){
    assert.throws(()=>diagramPDFPanelPixels(box,box,undefined,1200),(error:Error)=>{
      const suggested=Number(error.message.match(/使用 (\d+) DPI/)?.[1]);
      assert(suggested>0&&suggested<1200);
      assert.deepEqual(diagramPDFPanelPixels(box,box,undefined,suggested),{
        width:Math.round(box.width*suggested/72),height:Math.round(box.height*suggested/72),
      });
      return true;
    });
  }
});

test('invalid geometry and cancelled jobs terminate before allocating image resources',async()=>{
  for(const value of [NaN,Infinity,0,-1])assert.throws(()=>diagramPDFPanelPixels({width:value,height:10},{width:10,height:10}),/尺寸无效/);
  assert.throws(()=>diagramPDFPanelPixels({width:10,height:10},{width:0,height:10}),/尺寸无效/);
  const cancellation=new AbortController();cancellation.abort();
  await assert.rejects(rasterizeDiagramPDFPanel('',{width:10,height:10},cancellation.signal),{name:'AbortError'});
});
