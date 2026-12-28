import React from 'react';
import {createRoot} from 'react-dom/client';
import CreaseCanvas from '../../src/components/CreaseCanvas';
import {defaultDisplayLayers} from '../../src/app/displayLayers';
import {emptyMeasurements} from '../../src/app/measurements';
import type {Doc,Point,Segment} from '../../src/core/types';
import '../../src/styles.css';

const root=createRoot(document.getElementById('root')!);
const output=document.getElementById('result')!;
const near=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6;
const checks:{name:string;expected:Point;preview?:Point;copy?:Point;error?:string}[]=[];
const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
async function waitFor(test:()=>boolean){
  const end=performance.now()+4500;
  while(!test()){if(performance.now()>end)throw Error('等待画布超时');await frame();}
}
function line(id:string,a:Point,b:Point,assignment:Segment['assignment']='A'):Segment{
  return {id,a,b,assignment,angle:assignment==='M'?-95:0};
}
const center:Point=[40,50];
const noop=()=>{};
async function sample(name:string,aim:Point,mode:'node'|'intersection'|'grid'|'free'|'circle'|'center'|'mixed'|'click'){
  const snap=mode!=='free',segments=[
    line('a',[0,0],[100,0],'B'),line('b',[100,0],[100,100],'B'),
    line('c',[100,100],[0,100],'B'),line('d',[0,100],[0,0],'B'),
    line('pivot',center,[32,57]),line('source',[40,30],[40,15],'M')
  ];
  if(mode==='intersection')segments.push(line('x',[52,42],[68,58]),line('y',[52,58],[68,42]));
  else if(mode!=='grid'&&mode!=='center')segments.push(line('node',aim,[aim[0],aim[1]+9]));
  const circle=mode==='circle'||mode==='mixed';
  const doc:Doc={name,paper:{width:100,height:100},segments,
    objects:circle?[{kind:'circle',id:'disk',center:[40,25],radius:5,color:'#617485'}]:[]};
  const results:Doc[]=[];
  let pointer:Point=[0,0],message='';
  root.render(<CreaseCanvas key={name} doc={doc} selected={new Set(mode==='circle'?[]:['source'])}
    selectedCircles={new Set(circle?['disk']:[])} tool="rotatecopyselection" preset="V" grid={mode==='grid'} divisions={10}
    snap={snap} lockBoundary={true} onPoint={point=>{pointer=point;}} onMessage={text=>{message=text;}}
    measurements={emptyMeasurements()} lengthDetails={{}} onMeasurement={noop} onChange={next=>{results.push(next);}}
    displayLayers={defaultDisplayLayers()} onDisplayLayersChange={noop} fitToken={0} onSelect={noop}/>);
  await frame();await frame();
  const svg=document.querySelector<SVGSVGElement>('svg.crease-canvas')!;
  const send=(type:string,point:Point,offset:number)=>{
    const matrix=svg.getScreenCTM()!;
    const client=new DOMPoint(...point).matrixTransform(matrix);
    client.y+=offset;
    svg.dispatchEvent(new PointerEvent(type,{clientX:client.x,clientY:client.y,pointerId:1,
      pointerType:'mouse',button:0,buttons:type==='pointerdown'?1:0,bubbles:true,cancelable:true}));
    const raw=client.matrixTransform(matrix.inverse());
    return [raw.x,raw.y] as Point;
  };
  const click=(at:Point,offset:number)=>{send('pointerdown',at,offset);send('pointerup',at,offset);};
  const xy=(selector:string,x='cx',y='cy'):Point=>{
    const item=svg.querySelector(selector);
    return item?[Number(item.getAttribute(x)),Number(item.getAttribute(y))]:[NaN,NaN];
  };
  click(center,snap?3:0);
  await waitFor(()=>!!svg.querySelector('[data-rotation-copy-orbit]'));
  if(!near(xy('[data-rotation-copy-orbit] circle'),center))throw Error('中心点未落在吸附节点');
  const raw=send('pointermove',mode==='click'?[30,70]:aim,5);
  await frame();await frame();
  const hit=snap?aim:raw;
  const dx=hit[0]-center[0],dy=hit[1]-center[1],r=Math.hypot(dx,dy);
  const at=(length:number):Point=>[center[0]+dx*length/r,center[1]+dy*length/r];
  const expected=mode==='center'?center:at(20);
  const preview=xy('[data-rotation-copy-target]'),start=xy('[data-transform-preview]','x1','y1');
  const circlePreview=xy('[data-transform-circle-preview]');
  const marker=xy('[data-snap-target]');
  if(mode!=='click'&&!near(pointer,hit))throw Error(name+' 测试未命中预定位置 '+JSON.stringify({pointer,hit}));
  if(snap&&!['grid','click'].includes(mode)&&!near(marker,aim))throw Error(name+' 没有正确吸附标记');
  click(aim,5);
  await frame();
  // An off-axis copy can cross the short target line and split there.
  const pieces=results[0]?.segments.filter(s=>s.assignment==='M'&&s.id!=='source')??[];
  const added=pieces[0];
  const disk=results[0]?.objects?.find(o=>o.kind==='circle'&&o.id!=='disk');
  const copy=mode==='circle'&&disk?.kind==='circle'?disk.center:added?.a;
  let error='';
  if(mode==='center'){
    if(results.length||svg.querySelector('[data-transform-preview]')||!svg.querySelector('[data-rotation-copy-orbit]'))error='吸附中心应保留定点，不能产生副本';
  }else{
    if(mode!=='click'&&(!near(preview,expected)||mode!=='circle'&&!near(start,expected)||circle&&!near(circlePreview,at(25))))error+='预览偏移 ';
    const length=pieces.reduce((n,s)=>n+Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]),0);
    if(results.length!==1||mode!=='circle'&&(!added||!near(added.a,expected)||!near(pieces.at(-1)!.b,at(35))
      ||Math.abs(length-15)>1e-6||pieces.some(s=>s.angle!==-95))
      ||circle&&(disk?.kind!=='circle'||!near(disk.center,at(25))||Math.abs(disk.radius-5)>1e-6))error+='提交位置或尺寸错误 '+message;
  }
  checks.push({name,expected,preview,copy,error:error||undefined});
}
async function run(){
  await sample('端点',[60,50],'node');
  await sample('斜向端点',[56,62],'node');
  await sample('交叉节点',[60,50],'intersection');
  await sample('离轨节点',[70,50],'node');
  await sample('网格',[60,50],'grid');
  await sample('辅助圆',[60,50],'circle');
  await sample('混合选区',[60,50],'mixed');
  await sample('关闭吸附',[60,50],'free');
  await sample('最后点击重新吸附',[60,50],'click');
  await sample('方向与中心重合',center,'center');
  root.unmount();
  output.textContent=JSON.stringify({passed:checks.every(item=>!item.error),checks},null,2);
}
run().catch(e=>{output.textContent=JSON.stringify({passed:false,checks,error:String(e)},null,2);});
