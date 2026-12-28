import {useId,useLayoutEffect,useRef,useState} from 'react';
import AppDialog from '../components/AppDialog';

export type Choice='cancel'|'accept'|'save';
type Options={
  title:string;
  accept:string;
  cancel?:string;
  danger?:boolean;
  save?:string;
  detail?:string;
  signal?:AbortSignal;
};
type Pending=Options&{message:string;answer:(value:Choice)=>void;author:boolean};
let active:Pending|undefined,display:((next:Pending|undefined)=>void)|undefined;

export function decisionPending(){return !!active;}

/** One owner per WebView. Double clicks, detached hosts and aborted requests
 * may cancel an operation but can never approve it or consume the next one. */
export function decide(message:string,options:Options):Promise<Choice>{
  const show=display;
  if(!show||active||!message.trim()||options.signal?.aborted)return Promise.resolve('cancel');
  return new Promise<Choice>(resolve=>{
    const cancel=()=>request.answer('cancel');
    const request:Pending={...options,message,author:!!document.querySelector('.composer, .composer-library'),answer(value){
      if(active!==request)return;
      options.signal?.removeEventListener('abort',cancel);
      active=undefined;
      show(undefined);
      resolve(value);
    }};
    active=request;options.signal?.addEventListener('abort',cancel,{once:true});
    show(request);
  });
}
export async function confirmWorkbench(message:string,options:Omit<Options,'save'>){
  return await decide(message,options)==='accept';
}
export function DecisionHost(){
  const [request,setRequest]=useState<Pending>();
  useLayoutEffect(()=>{
    display=setRequest;
    const cancel=()=>active?.answer('cancel');
    window.addEventListener('pagehide',cancel);
    return ()=>{window.removeEventListener('pagehide',cancel);if(display===setRequest){display=undefined;cancel();}};
  },[]);
  return request?<Decision request={request}/>:null;
}
function Decision({request:q}:{request:Pending}){
  const safe=useRef<HTMLButtonElement>(null),desc=useId();
  const cancel=()=>q.answer('cancel');
  return <AppDialog className="wb-decision" size="small" data-wb-decision="" data-author={q.author||undefined}
    role="alertdialog" aria-describedby={desc} title={q.title} initialFocusRef={safe} onClose={cancel}
    onKeyDown={e=>{if(e.repeat&&(e.key==='Enter'||e.key===' '))e.preventDefault();}}
    footer={<>
      <button type="button" className="ui-button" ref={safe} onClick={cancel}>{q.cancel??'取消'}</button>
      <button type="button" className={'ui-button '+(q.danger?(q.save?'is-discard':'is-danger'):'is-primary')} onClick={()=>q.answer('accept')}>{q.accept}</button>
      {q.save&&<button type="button" className="ui-button is-primary" onClick={()=>q.answer('save')}>{q.save}</button>}
    </>}>
    <div id={desc}><p className="ui-dialog-message">{q.message}</p>
      {q.detail&&<p className="ui-dialog-detail">{q.detail}</p>}</div>
  </AppDialog>;
}
