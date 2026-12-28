import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import AppDialog from '../../src/components/AppDialog';

// Run in a current desktop browser. Native close/cancel events also travel
// through React's portal tree, even though the two dialogs are DOM siblings.
const calls:string[]=[];
const result=document.querySelector('#result')!;
const root=createRoot(document.getElementById('fixture')!);
function Library(){
  const [open,show]=useState(false);
  return <AppDialog className="parent" title="方案库" onCancel={()=>calls.push('parent-cancel')}
    onClose={()=>calls.push('parent-close')}>
    <button id="enlarge" onClick={()=>show(true)}>放大 CP</button>
    {open&&<AppDialog className="child" title="折痕图" onCancel={()=>calls.push('child-cancel')}
      onClose={()=>{calls.push('child-close');show(false);}}>CP</AppDialog>}
  </AppDialog>;
}
function check(...expected:string[]){
  if(!document.querySelector('dialog.parent:modal')||document.querySelector('dialog.child')||
    calls.join(',')!==expected.join(','))throw Error('窗口或回调不符，实际收到 '+calls.join(','));
}
async function openPicture(){
  const button=document.getElementById('enlarge')!;
  button.focus();flushSync(()=>button.click());
  const dialog=document.querySelector<HTMLDialogElement>('dialog.child:modal');
  if(!dialog)throw Error('无法打开第二层窗口');
  return dialog;
}
const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
try{
  flushSync(()=>root.render(<Library/>));
  (await openPicture()).requestClose();
  await frame();await frame();
  check('child-cancel','child-close');
  if(document.activeElement?.id!=='enlarge')throw Error('未回到放大入口');
  (await openPicture()).close();
  await frame();await frame();
  check('child-cancel','child-close','child-close');
  document.querySelector<HTMLDialogElement>('dialog.parent')!.requestClose();
  check('child-cancel','child-close','child-close','parent-cancel','parent-close');
  result.textContent=JSON.stringify({passed:true,calls});
}catch(error){
  result.textContent=JSON.stringify({passed:false,calls,error:String(error)});
}finally{root.unmount();}
