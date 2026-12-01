import {useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import type {Doc} from '../../src/core/types';
import {copyWorkbenchSelection,isMaterialClipboard,type WorkbenchClipboard} from '../../src/app/materialClipboard';
import {pasteDrawingObjects} from '../../src/app/selectionClipboard';
import {readWorkbenchClipboard,useWorkbenchClipboard,writeWorkbenchClipboard} from '../../src/app/workbenchClipboard';

interface Editor {
  current:WorkbenchClipboard|null;
  read:typeof readWorkbenchClipboard;
  write:typeof writeWorkbenchClipboard;
}
declare global { interface Window { testClipboardEditor?:Editor } }

function EditorView(){
  const {clipboard,writeClipboard}=useWorkbenchClipboard();
  useEffect(()=>{
    window.testClipboardEditor={current:clipboard,read:readWorkbenchClipboard,write:writeClipboard};
    return ()=>{delete window.testClipboardEditor;};
  },[clipboard,writeClipboard]);
  return null;
}

async function until<T>(read:()=>T|undefined,label:string):Promise<T>{
  const end=performance.now()+10000;
  while(performance.now()<end){
    const result=read();
    if(result!==undefined)return result;
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  throw Error('等待超时：'+label);
}

async function openEditor(){
  const frame=document.createElement('iframe');
  frame.src='?editor';
  document.body.append(frame);
  await until(()=>frame.contentWindow?.testClipboardEditor,'编辑器挂载');
  return frame;
}

async function run(){
  const checks:string[]=[];
  function equal(actual:unknown,expected:unknown,label:string){
    if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error(label);
    checks.push(label);
  }
  async function shared(frame:HTMLIFrameElement,expected:WorkbenchClipboard){
    await until(()=>JSON.stringify(frame.contentWindow?.testClipboardEditor?.current)===JSON.stringify(expected)?true:undefined,'接收其它编辑器写入');
    equal(await frame.contentWindow!.testClipboardEditor!.read(),expected,'命令式读取与显示状态一致');
  }
  const source:Doc={schemaVersion:2,name:'测试来源',paper:{width:200,height:200},segments:[
    {id:'ridge',a:[15,20],b:[40,20],assignment:'M',angle:-42.5,displayColor:'#774433'},
    {id:'unknown',a:[20,30],b:[70,60],assignment:'V',angle:null},
    {id:'flat',a:[20,60],b:[70,60],assignment:'V',angle:0}
  ]};
  const original=structuredClone(source);
  const first=await openEditor(),listening=await openEditor();
  try{
    const clip=copyWorkbenchSelection(source,new Set(['ridge','unknown','flat']));
    const expected=structuredClone(clip);
    await first.contentWindow!.testClipboardEditor!.write(clip);
    await shared(listening,expected);
    const late=await openEditor();
    try{
      await shared(late,expected);
      const imported=await late.contentWindow!.testClipboardEditor!.read();
      if(!imported||isMaterialClipboard(imported))throw Error('折痕快照类型错误');
      const target={...source,segments:[]};
      const pasted=pasteDrawingObjects(target,imported,[3,-2]);
      equal(pasted.segments.map(s=>[s.a,s.b,s.assignment,s.angle,s.displayColor]),[
        [[18,18],[43,18],'M',-42.5,'#774433'],[[23,28],[73,58],'V',null,undefined],[[23,58],[73,58],'V',0,undefined]
      ],'跨窗口粘贴保留山谷、小数折角、自适应、零折角和颜色，并在目标坐标系偏移');
      const exact=pasteDrawingObjects(target,imported);
      equal(exact.segments.map(s=>[s.a,s.b]),original.segments.map(s=>[s.a,s.b]),'原位粘贴保留坐标');
      equal(source,original,'复制粘贴保持源工程');
      equal(target.segments,[],'目标工程由一次粘贴事务提交');
      listening.contentWindow!.dispatchEvent(new Event('blur'));
      const replacement=copyWorkbenchSelection(source,new Set(['unknown']));
      await late.contentWindow!.testClipboardEditor!.write(replacement);
      listening.contentWindow!.dispatchEvent(new Event('focus'));
      await shared(listening,replacement);
      await shared(first,replacement);
      equal(imported,expected,'后续复制保留已取出的快照');
    }finally{late.remove();}
  }finally{first.remove();listening.remove();}
  return checks;
}

if(location.search==='?editor'){
  createRoot(document.getElementById('result')!).render(<EditorView/>);
}else{
  const result=document.getElementById('result')!;
  void run().then(checks=>{result.textContent=JSON.stringify({passed:true,checks});},
    error=>{result.textContent=JSON.stringify({passed:false,error:String(error)});});
}
