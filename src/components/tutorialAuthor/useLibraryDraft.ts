import {useEffect,useRef,useState} from 'react';
import {AuthorHistory,type Draft} from '../../tutorial/author/draft';
import {Repository,type Entry} from '../../tutorial/library/repository';
interface Binding{repo:Repository;entry:Entry;ack:Draft}
export function useLibraryDraft(history:AuthorHistory,redraw:()=>void){
  const ref=useRef<Binding|null>(null),pending=useRef<Promise<void>|null>(null);
  const [status,setStatus]=useState(''),[failure,setFailure]=useState('');
  function attach(repo:Repository,entry:Entry,d:Draft){
    if(pending.current)throw Error('请等待正在提交的草稿');
    history.replace(d);ref.current={repo,entry,ack:d};setFailure('');setStatus('已确认保存');redraw();
  }
  async function flush(){
    const bind=ref.current;if(!bind)return;
    if(pending.current){await pending.current;if(ref.current===bind&&bind.ack!==history.current)await flush();return;}
    const snap=history.current;if(bind.ack===snap)return;
    setStatus('保存中');setFailure('');
    const job=(async()=>{try{const saved=await bind.repo.save(snap,bind.entry);
      if(ref.current!==bind)return;bind.entry=saved;bind.ack=snap;history.saved=snap;setStatus(history.current===snap?'已确认保存':'有新修改待保存');redraw();
    }catch(e){if(ref.current===bind){setFailure(String(e));setStatus('未保存');}throw e;}})();
    pending.current=job;try{await job;}finally{if(pending.current===job)pending.current=null;}
  }
  const current=history.current;
  useEffect(()=>{const b=ref.current;if(!b||b.ack===current||failure)return;
    const timer=setTimeout(()=>void flush().catch(()=>{}),900);return ()=>clearTimeout(timer);
  },[current,failure]);
  useEffect(()=>{function warn(e:BeforeUnloadEvent){if(ref.current&&ref.current.ack!==history.current){e.preventDefault();e.returnValue='';}}
    window.addEventListener('beforeunload',warn);return ()=>window.removeEventListener('beforeunload',warn);},[history]);
  function detach(){if(pending.current)throw Error('草稿正在提交');ref.current=null;setFailure('');setStatus('');redraw();}
  return {binding:ref.current,attach,detach,flush,status,failure,pending:()=>!!pending.current};
}
