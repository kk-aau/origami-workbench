import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';
import type {CpDetectResult,CpDetectSolveOutcome} from '../../src/app/cpDetectClient';
import {
  clipCorner,frameQuad,LOUPE_SIZE_PX,loupeImageRect,loupeOffset,loupeWindow,projectToLoupe,validCrop,
} from '../../src/components/cpDetectCropLoupe';

const cssHook=registerHooks({load(url,context,next){
  return url.endsWith('.css')?{format:'module',source:'export default {};',shortCircuit:true}:next(url,context);
}});
const {detectionSolveMode,detectionVersion}=await import('../../src/components/CpDetectDialog');
cssHook.deregister();

const result:CpDetectResult={
  foldJson:'original',edges:20,preview:{width:520} as ImageData,
  solveInput:'input',topology:{blocked:false,repairSites:0},
};

test('only clean, solvable topology triggers automatic solving',()=>{
  assert.equal(detectionSolveMode(result),'auto');
  assert.equal(detectionSolveMode({...result,topology:{blocked:false,repairSites:4}}),'manual');
  assert.equal(detectionSolveMode({...result,topology:{blocked:true,repairSites:0}}),'none');
  assert.equal(detectionSolveMode({...result,paperOnly:true}),'none');
  assert.equal(detectionSolveMode({...result,auxiliaryOnly:true}),'none');
  assert.equal(detectionSolveMode({...result,solveInput:null}),'none');
  assert.equal(detectionSolveMode({...result,measurementWarning:'图像测量未完成'}),'manual');
});

test('preview, review and import select one consistent candidate and never silently substitute a failed solution',()=>{
  const preview={width:515} as ImageData;
  const full:CpDetectSolveOutcome={ok:true,text:'',preview,edges:18,foldJson:'solved'};
  const partial:CpDetectSolveOutcome={ok:false,text:'',preview,edges:17,partialFoldJson:'partial'};
  for(const solution of [full,partial]){
    assert.strictEqual(detectionVersion({result,solution,selected:'original'}),result);
    const chosen=detectionVersion({result,solution,selected:'solution'});
    assert.strictEqual(chosen?.preview,preview);
    assert.equal(chosen?.edges,solution.edges);
    assert.equal(chosen?.foldJson,solution.ok?'solved':'partial');
  }
  assert.equal(detectionVersion({result,selected:'solution'}),undefined);
  assert.equal(detectionVersion({result,selected:'solution',solution:{...full,ok:false}}),undefined);
  assert.equal(detectionVersion({result,selected:'solution',solution:{...partial,preview:undefined}}),undefined);
  const versions={result,solution:full,supplement:{...full,foldJson:'supplemented'}};
  assert.equal(detectionVersion(versions)?.foldJson,'original');
  assert.equal(detectionVersion({...versions,selected:'supplement'})?.foldJson,'supplemented');
  assert.equal(detectionVersion({...versions,selected:'solution'})?.foldJson,'solved');
  assert.equal(detectionVersion({...versions,selected:'supplement',supplement:partial}),undefined);
});

test('rectifier corner limits follow pixel centres and crossed or collapsed crops cannot be applied',()=>{
  const size={width:1280,height:800},quad=frameQuad(size);
  assert.deepEqual(quad.bottom_right,{x:1279,y:799});
  assert.deepEqual(clipCorner({x:-12,y:800},size),quad.bottom_left);
  assert.deepEqual(clipCorner({x:21.375,y:48.5},size),{x:21.375,y:48.5});
  assert(validCrop(quad));
  assert(validCrop({...quad,top_left:{x:35,y:114},bottom_right:{x:1120,y:721}}));
  assert(!validCrop({...quad,top_left:quad.top_right}));
  assert(!validCrop({...quad,top_left:quad.top_right,top_right:quad.top_left}));
  assert(!validCrop({...quad,top_left:{x:900,y:700}}));
});

test('loupe clips the source without moving the crosshair and flips away from the dragged corner',()=>{
  const pane={width:320,height:260};
  for(const center of Object.values(frameQuad(pane))){
    const window=loupeWindow(center,pane.width,pane.height);
    const rect=loupeImageRect(window,pane.width,pane.height);
    assert(rect);
    assert(rect.sx>=0&&rect.sy>=0);
    assert(rect.sx+rect.sw<=pane.width&&rect.sy+rect.sh<=pane.height);
    const mid=LOUPE_SIZE_PX/2;
    assert.deepEqual(projectToLoupe(center,window),{x:mid,y:mid});
    const offset=loupeOffset(center,pane);
    const x=center.x+offset.x,y=center.y+offset.y;
    assert(x>=0&&x+LOUPE_SIZE_PX<=pane.width);
    assert(y>=0&&y+LOUPE_SIZE_PX<=pane.height);
    assert(center.x<x||center.x>x+LOUPE_SIZE_PX);
    assert(center.y<y||center.y>y+LOUPE_SIZE_PX);
  }
});
