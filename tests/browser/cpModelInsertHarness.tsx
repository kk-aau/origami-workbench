import React from 'react';
import {createRoot} from 'react-dom/client';
import {setPreferenceService} from '../../src/app/preferenceStorage';
import type {Doc,Point,Segment} from '../../src/core/types';
import '../../src/styles.css';
import '../../src/ui/appearance.css';
import '../../src/ui/workbenchPanels.css';

const output=document.getElementById('result')!;
const manual=new URLSearchParams(location.search).has('manual');
const checks:string[]=[];
const messages:string[]=[];
const commits:Doc[]=[];
function check(ok:unknown,label:string){
  if(!ok)throw Error(label);
  checks.push(label);
}
const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
async function waitFor<T>(label:string,read:()=>T):Promise<NonNullable<T>>{
  const deadline=performance.now()+6000;
  do{
    await frame();
    const value=read();
    if(value)return value;
  }while(performance.now()<deadline);
  throw Error('等待超时 · '+label+'\n'+document.body.innerText.slice(-500));
}
function memoryPreferences(){
  if(window.desktop?.preferences)throw Error('请在独立浏览器中运行测试。');
  const values=new Map<string,string>();
  const getItem=(key:string)=>values.get(key)??null;
  function setItem(key:string,value:string){values.set(key,value);}
  function compareAndSet(key:string,previous:string|null,value:string){
    if(previous!==getItem(key))return false;
    setItem(key,value);
    return true;
  }
  setPreferenceService({cacheOnly:true,getItem,setItem,compareAndSet,
    getItemAsync:async key=>getItem(key),setItemAsync:async(key,value)=>setItem(key,value),
    compareAndSetAsync:async(key,previous,value)=>compareAndSet(key,previous,value)});
}
function square(name:string,size:number):Doc{
  const corners:Point[]=[[0,0],[size,0],[size,size],[0,size]];
  const segments:Segment[]=corners.map((a,i)=>({id:'boundary-'+i,a,b:corners[(i+1)%4],assignment:'B',angle:0}));
  return {name,paper:{width:size,height:size},segments};
}
const source=square('测试单元',80);
source.segments.push({id:'crease',a:[0,40],b:[80,40],assignment:'M',angle:-95});
source.objects=[{id:'disk',kind:'circle',center:[40,20],radius:8,color:'#617485'}];
const near=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-5;
function client(svg:SVGSVGElement,point:Point,offset=0){
  const p=new DOMPoint(...point).matrixTransform(svg.getScreenCTM()!);
  return {clientX:p.x,clientY:p.y+offset};
}
function controls(svg:SVGSVGElement){
  function pointer(type:string,point:Point,offset=0,init:PointerEventInit={}){
    svg.dispatchEvent(new PointerEvent(type,{...client(svg,point,offset),bubbles:true,cancelable:true,
      pointerId:1,pointerType:'mouse',isPrimary:true,button:0,buttons:type==='pointerdown'?1:0,...init}));
  }
  function click(point:Point,offset=0){
    pointer('pointerdown',point,offset);
    pointer('pointerup',point,offset);
  }
  function wheel(point:Point,init:WheelEventInit){
    const e=new WheelEvent('wheel',{...client(svg,point),bubbles:true,cancelable:true,deltaY:-100,...init});
    svg.dispatchEvent(e);
    if(!e.defaultPrevented)throw Error('画布未接管滚轮事件');
  }
  function key(key:string,init:KeyboardEventInit={}){
    const e=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...init});
    svg.dispatchEvent(e);
    return e.defaultPrevented;
  }
  return {pointer,click,wheel,key};
}
async function rejectGestures(svg:SVGSVGElement,point:Point,count:()=>number){
  const {pointer}=controls(svg);
  const before=count();
  pointer('pointerup',point);
  pointer('pointerdown',point);
  pointer('pointercancel',point);
  pointer('pointerup',point);
  pointer('pointerdown',point);
  pointer('pointermove',point,20,{buttons:1});
  pointer('pointermove',point,0,{buttons:1});
  pointer('pointerup',point);
  await frame();
  check(count()===before,'无按下、取消及拖动后回到原点均未提交');
}

async function run(){
  memoryPreferences();
  const {default:CreaseCanvas}=await import('../../src/components/CreaseCanvas');
  const {useCPInsertion}=await import('../../src/components/useCPInsertion');
  const {preparePlacementSource}=await import('../../src/app/cpPlacement');
  const {defaultDisplayLayers}=await import('../../src/app/displayLayers');
  const {emptyMeasurements}=await import('../../src/app/measurements');
  const layers=defaultDisplayLayers(),measurements=emptyMeasurements(),noop=()=>{};
  const root=createRoot(document.getElementById('root')!);
  const original=JSON.stringify(source);
  const inform=(message:string)=>{messages.push(message);};
  let strayChanges=0;
  function Editor({scope}:{scope:number}){
    const [doc,setDoc]=React.useState(()=>square('插入目标',200));
    const insertion=useCPInsertion({active:true,doc,scope,tool:'select',commandToken:0,layers,onStart:noop,
      commit:next=>{commits.push(next);setDoc(next);return next;},inform});
    function start(){
      insertion.begin({source:preparePlacementSource(source),pose:{at:[100,100],anchor:[40,40],
        scale:1,rotation:0,swap:false,boundary:'omit',includeAuxiliary:true},gridStep:20});
    }
    return <>
      <div style={{flex:'none'}} data-scope={scope}>
        <button id="single" onClick={()=>start()}>插入测试单元</button>
        <span>提交 {commits.length} 次</span>
      </div>
      {insertion.toolbar}
      <CreaseCanvas doc={doc} tool="select" preset="V" insertion={insertion.interaction}
        selected={new Set()} onSelect={()=>{strayChanges++;}} onChange={()=>{strayChanges++;}}
        grid divisions={10} snap lockBoundary fitToken={0} displayLayers={layers} onDisplayLayersChange={noop}
        onPoint={noop} onMessage={inform} measurements={measurements} lengthDetails={{}} onMeasurement={noop}/>
    </>;
  }
  document.getElementById('root')!.style.flexDirection='column';
  let scope=0;
  async function press(label:string){
    const button=await waitFor(label,()=>Array.from(document.querySelectorAll<HTMLButtonElement>('.cpi-bar button'))
      .find(b=>!b.disabled&&(b.textContent?.trim()===label||b.getAttribute('aria-label')===label)));
    button.click();
    await frame();
  }
  function transform(){
    const value=document.querySelector('[data-cp-insert-geometry] g[transform]')?.getAttribute('transform');
    if(!value)throw Error('预放几何缺少变换');
    return value;
  }
  const preview=()=>document.querySelector('[data-cp-insert-preview]');
  async function start(){
    scope++;
    root.render(<Editor key={scope} scope={scope}/>);
    await waitFor('测试工作区',()=>document.querySelector('[data-scope="'+scope+'"]'));
    const svg=await waitFor('折痕画布',()=>document.querySelector<SVGSVGElement>('svg.crease-canvas'));
    await frame();await frame();
    if(!manual){
      document.getElementById('single')!.click();
      await waitFor('插入预览',preview);
      svg.focus();
      await frame();
    }
    return svg;
  }
  const at:Point=[100,100];
  const svg=await start();
  if(manual)return;
  check(document.hasFocus(),'当前测试页面已获得焦点');
  await rejectGestures(svg,at,()=>commits.length);
  const {pointer,key,click,wheel}=controls(svg);
  const initial=transform();
  pointer('pointermove',[180,120]);await frame();
  pointer('pointerleave',[210,120]);await frame();
  check(transform()===initial&&!commits.length,'预放后悬停及移出画布均不改变位置');
  pointer('pointerdown',at);
  pointer('pointermove',[160,100],0,{buttons:1});await frame();
  pointer('pointerup',[160,100]);await frame();
  check(transform()!==initial&&!commits.length,'拖移模型只改变预览');
  click(at,3);await frame();
  check(transform()===initial&&!commits.length,'单击吸附回初始基点后仍可调整');
  check(key('ArrowRight',{code:'ArrowRight'}),'方向键微调被接管');await frame();
  check(transform()!==initial&&!commits.length,'方向键只改变预览位置');
  key('ArrowLeft',{code:'ArrowLeft'});await frame();
  check(transform()===initial,'反向微调回到原位');
  const view=svg.getAttribute('viewBox');
  wheel([60,100],{ctrlKey:true});await frame();
  wheel([120,140],{shiftKey:true});await frame();
  check(key('r',{code:'KeyR'}),'旋转快捷键被插入模式接管');await frame();
  check(key('v',{code:'KeyV'}),'山谷互换快捷键被插入模式接管');await frame();
  check(svg.getAttribute('viewBox')===view&&!!preview()?.childElementCount&&!commits.length,'滚轮变换仅影响预览');
  await press('确认插入');
  await waitFor('变换后按钮提交',()=>commits[0]);
  const first=commits[0],line=first.segments.find(s=>s.assignment==='V');
  const angle=105*Math.PI/180;
  const expected=(r:number):Point=>[100+r*Math.cos(angle),100+r*Math.sin(angle)];
  check(commits.length===1&&first.segments.length===5&&line?.angle===95&&near(line.a,expected(-44))&&near(line.b,expected(44)),
    '落位重新吸附网格，缩放旋转与山谷折角生效，未复制边界');
  const disk=first.objects?.find(o=>o.kind==='circle');
  check(disk?.kind==='circle'&&Math.abs(disk.radius-8.8)<1e-6&&near(disk.center,[100+22*Math.sin(angle),100-22*Math.cos(angle)]),
    '辅助圆中心和半径同步变换');
  await waitFor('单次模式退出',()=>!preview());
  const alignedSVG=await start(),two=controls(alignedSVG);
  await press('两点对齐');
  two.click(at);await frame();
  two.click([140,100]);await frame();
  check(!!preview()&&commits.length===1,'选取模型上的两个源点不提交');
  two.click(at,3);await frame();
  check(!!preview()&&commits.length===1,'两点定位首次单击仅固定基点');
  await frame();await frame();
  const beforeMove=alignedSVG.getBoundingClientRect().top;
  two.pointer('pointermove',[171.149,145.992]);await frame();await frame();
  check(alignedSVG.getBoundingClientRect().top===beforeMove,'比例和角度显示小数时画布原位不跳动');
  two.pointer('pointermove',[140,100]);await frame();
  two.click([100,160],3);
  await frame();
  check(!!preview()&&commits.length===1,'目标两点选完后仍可调整');
  check(two.key('Enter',{code:'Enter'}),'Enter 确认两点对齐');
  const second=await waitFor('两点定位提交',()=>commits[1]);
  const mountain=second.segments.find(s=>s.assignment==='M');
  check(commits.length===2&&mountain?.angle===-95&&near(mountain.a,[100,40])&&near(mountain.b,[100,160]),
    '第二次单击以实际吸附点确定方向和比例');
  const repeat=controls(await start());
  const toggle=await waitFor('连续放置',()=>document.querySelector<HTMLInputElement>('input[aria-label="连续放置"]'));
  if(!toggle.checked)toggle.click();
  await frame();
  repeat.click([100,60],3);await frame();
  check(commits.length===2,'连续放置首次定位不提交');
  repeat.key('Enter',{code:'Enter'});
  await waitFor('连续第一次提交',()=>commits[2]);
  await frame();await frame();
  check(!!preview(),'连续模式保留插入预览');
  repeat.click([100,140],3);await frame();
  check(commits.length===3,'连续放置第二次定位也需确认');
  repeat.key('Enter',{code:'Enter'});
  const last=await waitFor('连续第二次提交',()=>commits[3]);
  check(last.segments.filter(s=>s.assignment==='M').length===2&&last.objects?.length===2,'连续放置保留前次结果');
  await frame();
  repeat.pointer('pointerdown',at);
  check(repeat.key('Escape',{code:'Escape'}),'Esc 被插入手势接管');
  repeat.pointer('pointerup',at);
  await waitFor('Esc 取消',()=>!preview());
  const staged=await start();
  const cancel=controls(staged);
  async function dragHandle(name:string,project:(x:number,y:number)=>Point){
    const handle=await waitFor(name,()=>staged.querySelector('[data-cp-stage-handle="'+name+'"]'));
    const box=handle.getBoundingClientRect();
    const p=new DOMPoint(box.left+box.width/2,box.top+box.height/2).matrixTransform(staged.getScreenCTM()!.inverse());
    const end=project(p.x-at[0],p.y-at[1]);
    cancel.pointer('pointerdown',[p.x,p.y]);
    cancel.pointer('pointermove',end,0,{buttons:1});await frame();
    cancel.pointer('pointerup',end);await frame();
  }
  function stagedPoint(x:number,y:number,canvas=staged):Point{
    const g=canvas.querySelector<SVGGElement>('[data-cp-insert-geometry] g[transform]')!;
    const p=new DOMPoint(x,y).matrixTransform(g.getScreenCTM()!).matrixTransform(canvas.getScreenCTM()!.inverse());
    return [p.x,p.y];
  }
  await dragHandle('se',(x,y)=>[100+1.25*x,100+1.25*y]);
  check(near(stagedPoint(40,40),at)&&near(stagedPoint(80,40),[150,100])&&commits.length===4,'拖角等比缩放，基点不动且未提交');
  await dragHandle('rotate',(x,y)=>[100-y,100+x]);
  check(near(stagedPoint(40,40),at)&&near(stagedPoint(80,40),[100,150])&&commits.length===4,'旋转柄绕基点转动且未提交');
  cancel.pointer('pointerdown',at,0,{button:2,buttons:2});
  cancel.pointer('pointerup',at,0,{button:2});
  await waitFor('右键取消',()=>!preview());
  check(commits.length===4&&!strayChanges,'取消未落位、未触发选择或擦除');
  const corners=await start();
  const cornerControls=controls(corners),cornerView=corners.getAttribute('viewBox');
  const nw:Point=[40,40];
  async function dragCorner(from:Point,to:Point,button=0,offset=0){
    const buttons=button===1?4:1;
    cornerControls.pointer('pointerdown',from,0,{button,buttons});
    cornerControls.pointer('pointermove',to,offset,{button:-1,buttons});await frame();
    cornerControls.pointer('pointerup',to,offset,{button,buttons:0});await frame();
  }
  await dragCorner([60,60],nw,1,3);
  check(corners.getAttribute('viewBox')===cornerView&&near(stagedPoint(0,0,corners),nw)
    &&near(stagedPoint(80,80,corners),[120,120])&&commits.length===4,'中键拖角吸附整张模型，视口不动且未提交');
  corners.dispatchEvent(new MouseEvent('dblclick',{...client(corners,nw),button:0,bubbles:true,cancelable:true,detail:2}));
  const fixed=()=>corners.querySelector('[data-cp-fixed-corner="nw"]');
  await waitFor('双击固定左上角',fixed);
  await dragCorner([120,120],[160,160]);
  check(fixed()&&near(stagedPoint(0,0,corners),nw)&&near(stagedPoint(80,80,corners),[160,160])
    &&near(stagedPoint(80,0,corners),[160,40])&&commits.length===4,'左拖右下角以固定左上角为中心等比缩放');
  const locked=transform();
  await dragCorner(nw,[80,60]);
  check(fixed()&&transform()===locked&&commits.length===4&&!strayChanges,'拖固定角不改变预放模型或文档');
  const edge:Point=[40,100];
  cornerControls.click(edge);await frame();
  check(transform()===locked&&!!corners.querySelector('[data-cp-active-node^="edge-"]'),'单击侧边节点选中不位移');
  cornerControls.click(edge);await frame();
  check(!!corners.querySelector('[data-cp-fixed-node^="edge-"]'),'再次点击侧边节点改用该点固定');
  await dragCorner([160,100],[120,100]);
  check(near(stagedPoint(0,40,corners),edge)&&near(stagedPoint(80,40,corners),[120,100]),'边中点固定后由对边中点缩放');
  await dragCorner(edge,[60,80],1,3);
  check(near(stagedPoint(0,40,corners),[60,80])&&near(stagedPoint(80,40,corners),[140,80])&&commits.length===4,'中键拖边中点吸附并移动整个模型');
  check(JSON.stringify(source)===original,'来源几何保持原样');
  root.unmount();
  output.textContent=JSON.stringify({passed:true,checks},null,2);
  output.hidden=false;
}
run().catch(error=>{
  output.textContent=JSON.stringify({passed:false,checks,error:error instanceof Error?error.stack:String(error),
    messages:messages.slice(-8),commitCount:commits.length,lastCommit:commits.at(-1)},null,2);
  output.hidden=false;
});
