import {useEffect,useRef,useState} from 'react';
import {saveDownload} from '../../app/api';
import {blank,compile,type AuthorHistory,type Draft} from '../../tutorial/author/draft';
import {decodeDraft,encodeDraft,fileLimit} from '../../tutorial/author/storage';
export function DraftFiles({history,refresh,close,issues,notify}:{history:AuthorHistory;refresh:()=>void;close:()=>void;issues:()=>string[];notify:(s:string)=>void}){
  const [saveName,setSaveName]=useState('');
  const [pending,setPending]=useState<'close'|'new'|Draft>(),[saving,setSaving]=useState(false);
  const file=useRef<HTMLInputElement>(null),token=useRef(0),lock=useRef(false);
  useEffect(()=>()=>{token.current++;},[]);
  function apply(action:NonNullable<typeof pending>){
    token.current++;history.replace(typeof action==='string'?blank():action);setPending(undefined);refresh();
    if(action==='close')close();else notify(typeof action==='string'?'已新建空白草稿':'已打开教程，可继续编辑');
  }
  function request(action:NonNullable<typeof pending>){if(history.dirty)setPending(action);else apply(action);}
  async function save(valid:boolean,asName?:string){
    if(lock.current)return false;lock.current=true;setSaving(true);const snapshot=history.current,t=++token.current;
    try{
      if(valid){const errors=issues();if(errors.length)throw Error(errors.join('；'));}
      const raw=valid?JSON.stringify(compile(snapshot),null,2):encodeDraft(snapshot),name=(asName?.trim()||snapshot.title.trim()||'未命名教程').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,90);
      const result=await saveDownload(new Blob([raw],{type:'application/json'}),name+(valid?'.tutorial-v2.json':'.tutorial-draft.json'));
      if(t!==token.current)return false;if(result.status==='cancelled'){notify('已取消保存，当前草稿仍在编辑器中');return false;}
      if(!valid){history.endGroup();history.saved=snapshot;}notify(valid?'已导出有效 V2 教程':'草稿已保存');refresh();
      return history.current===snapshot;
    }catch(e){if(t===token.current)notify(String(e));return false;}finally{lock.current=false;setSaving(false);}
  }
  return <><div className="author-actions"><button disabled={saving} onClick={()=>request('new')}>新建教程</button><button disabled={saving} onClick={()=>file.current?.click()}>打开教程文件</button>
    <input ref={file} aria-label="选择教程文件" hidden type="file" accept=".json" onChange={async e=>{
      const f=e.target.files?.[0];e.target.value='';if(!f)return;const rev=history.revision,t=++token.current;
      try{if(f.size>fileLimit)throw Error('文件过大');const d=decodeDraft(await f.text());if(t!==token.current||history.revision!==rev)throw Error('草稿已变动，请重新打开文件');request(d);}catch(err){notify(String(err));}
    }}/><button disabled={saving} onClick={()=>void save(false)}>保存草稿</button><button disabled={saving} onClick={()=>void save(true)}>导出有效 V2</button>
    <button disabled={saving} onClick={()=>request('close')}>关闭编辑器</button></div>
    <details><summary>另存草稿</summary><label>另存文件名<input value={saveName} placeholder={history.current.title} onChange={e=>setSaveName(e.target.value)}/></label><button disabled={saving} onClick={()=>void save(false,saveName)}>另存为草稿文件</button></details>
    {pending&&<section role="alertdialog" aria-label="未保存草稿"><strong>当前草稿有未保存修改</strong>
    <button disabled={saving} onClick={async()=>{if(await save(false))apply(pending);}}>保存并继续</button><button disabled={saving} onClick={()=>apply(pending)}>放弃修改</button><button disabled={saving} onClick={()=>setPending(undefined)}>取消</button></section>}</>;
}
