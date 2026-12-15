import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cpPanPreview,panCamera} from '../../src/components/diagramCPViewport';

const camera={x:40,y:-10,size:128};
const inverse={a:.25,b:0,c:0,d:.25};
function fixture(){
  const style={transform:'',overflow:'',willChange:'',removeProperty(key:string){Reflect.deleteProperty(this,key==='will-change'?'willChange':key);}};
  let box='';
  const node={style,setAttribute(name:string,value:string){assert.equal(name,'viewBox');box=value;}} as unknown as SVGSVGElement;
  return {style,box:()=>box,pan:cpPanPreview(node,camera,inverse)};
}
test('CP 平移按起点矩阵换算两轴，不累计屏幕舍入误差',()=>{
  assert.deepEqual(panCamera(camera,{a:0,b:.5,c:-.5,d:0},10,4),{x:42,y:-15,size:128});
});
test('放大 CP 平移允许画面外折痕进入，松手立即恢复准确视口',()=>{
  const {style,box,pan}=fixture();
  pan.move(-5,10,true);
  const last=pan.move(11,-8,true);
  assert.equal(style.transform,'translate3d(11px,-8px,0)');
  assert.equal(style.overflow,'visible');
  assert.equal(box(),'40 -10 128 128');
  assert.deepEqual(pan.finish(true),last);
  assert.equal(box(),'37.25 -8 128 128');
  assert.ok(!style.transform&&!style.overflow&&!style.willChange);
});
test('中途切换教学视口，撤销图层位移，取消恢复起始相机',()=>{
  const {style,box,pan}=fixture();
  pan.move(14,8,true);
  pan.move(10,4,false);
  assert.ok(!style.transform&&!style.overflow&&!style.willChange);
  assert.equal(box(),'37.5 -11 128 128');
  assert.deepEqual(pan.finish(false),camera);
  assert.equal(box(),'40 -10 128 128');
});
