import {useId,useRef,useState} from 'react';
import type {Doc} from '../core/types';
import {saveDownload} from '../app/api';
import {selectProjectFile} from '../app/selectProjectFile';
import {CPComponentLibrary,decodeCPComponents,encodeCPComponents,type CPComponent} from '../app/cpComponentLibrary';
import AppDialog from './AppDialog';
import {CPModelThumb} from './CPModelPreview';
import './CPComponentActions.css';

interface Props {
  selection?:Doc;
  current?:Doc;
  component?:CPComponent;
  showLibrary:boolean;
  disabled:boolean;
  onUpdated:(items:CPComponent[],focusId?:string)=>void;
}
type Action=
  | {kind:'edit';doc:Doc;previous?:CPComponent;title:string}
  | {kind:'delete';item:CPComponent;title:string}
  | {kind:'import';title:string;file?:string;items?:CPComponent[]}
  | {kind:'backup';title:string;result?:string};

const library=new CPComponentLibrary();

function Preview({doc}:{doc:Doc}){
  const lines=doc.segments.filter(s=>!s.localCPFrame).length;
  const circles=doc.objects?.filter(o=>o.kind==='circle').length??0;
  return <div className="cp-component-sample">
    <CPModelThumb doc={doc}/>
    <span>{lines} 条线段 · {circles} 个辅助圆</span>
  </div>;
}

export default function CPComponentActions({selection,current,component,showLibrary,disabled,onUpdated}:Props){
  const [action,setAction]=useState<Action>();
  const [name,setName]=useState(''),[category,setCategory]=useState('');
  const [useSelection,replace]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const fileInput=useRef<HTMLInputElement>(null),nameInput=useRef<HTMLInputElement>(null);
  const form=useId();
  const locked=disabled||busy;
  const close=()=>{if(!busy){setAction(undefined);setError('');}};
  const edit=(title:string,doc:Doc,previous?:CPComponent)=>{
    replace(false);
    setName((previous?.name??doc.name).slice(0,120));
    setCategory(previous?.category??'');
    setAction({kind:'edit',title,doc,previous});
  };

  async function run(task:()=>Promise<void>){
    if(locked)return;
    setBusy(true);
    setError('');
    try{await task();}
    catch(e){setError(e instanceof Error?e.message:'操作失败，请重试。');}
    finally{setBusy(false);}
  }

  function save(){
    if(action?.kind!=='edit'||!name.trim())return;
    void run(async()=>{
      const doc=action.previous&&selection&&useSelection?selection:action.doc;
      const items=await library.save({name,category,doc},action.previous);
      const id=action.previous?.id??items.find(item=>item.revision===1&&item.name===name.trim()&&item.category===category.trim())?.id;
      onUpdated(items,id);
      setAction(undefined);
    });
  }

  async function read(file:File){
    const items=decodeCPComponents((await file.text()).replace(/^\uFEFF/,''));
    setAction({kind:'import',title:'导入元件库',file:file.name,items});
  }

  function choose(){
    void run(async()=>{
      setAction({kind:'import',title:'导入元件库'});
      const file=await selectProjectFile(fileInput.current,'project');
      if(file)await read(file);
    });
  }

  function backup(){
    const title='备份元件库';
    setAction({kind:'backup',title});
    void run(async()=>{
      const items=await library.list();
      const blob=new Blob([encodeCPComponents(items)],{type:'application/json'});
      const result=await saveDownload(blob,'我的元件.json');
      if(result.status==='cancelled'){setAction(undefined);return;}
      setAction({kind:'backup',title,result:(result.status==='browser'?'已请求浏览器下载':'已保存备份')+'，共 '+items.length+' 个元件。'});
    });
  }

  return <div className="cp-component-actions" role="group" aria-label="元件管理">
    <button type="button" className="ui-button" disabled={locked||!selection} onClick={()=>selection&&edit('收藏选区',selection)}>收藏选区</button>
    {component?<><button type="button" className="ui-button" disabled={locked} onClick={()=>edit('编辑元件',component.doc,component)}>编辑元件</button>
      <button type="button" className="ui-button cp-component-remove" disabled={locked} onClick={()=>setAction({kind:'delete',title:'删除元件？',item:component})}>删除元件</button></>:
      current&&<button type="button" className="ui-button" disabled={locked} onClick={()=>edit('收藏当前',current)}>收藏当前</button>}
    {showLibrary&&<><button type="button" className="ui-button" disabled={locked} onClick={()=>setAction({kind:'import',title:'导入元件库'})}>导入元件库</button>
      <button type="button" className="ui-button" disabled={locked} onClick={backup}>备份元件库</button></>}

    {action&&<AppDialog size="small" title={action.title} onClose={close} busy={busy} closeDisabled={busy}
      bodyClassName="cp-component-body" initialFocusRef={action.kind==='edit'?nameInput:undefined}
      onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!e.repeat&&!e.nativeEvent.isComposing)save();}}}
      footer={<>
        <button type="button" disabled={busy} onClick={close}>{action.kind==='backup'?'关闭':'取消'}</button>
        {action.kind==='edit'&&<button type="submit" className="primary" form={form} disabled={locked||!name.trim()}>{action.previous?'保存修改':'收藏到我的元件'}</button>}
        {action.kind==='delete'&&<button type="button" className="is-danger" disabled={locked} onClick={()=>void run(async()=>{
          onUpdated(await library.remove(action.item));
          setAction(undefined);
        })}>确认删除</button>}
        {action.kind==='import'&&action.items&&<button type="button" className="primary" disabled={locked||!action.items.length} onClick={()=>{
          const items=action.items!;
          void run(async()=>{onUpdated(await library.merge(items),items[0]?.id);setAction(undefined);});
        }}>确认导入</button>}
      </>}>
      {action.kind==='edit'&&<form id={form} className="ui-dialog-form" onSubmit={e=>{e.preventDefault();e.stopPropagation();save();}}>
        <Preview doc={action.previous&&selection&&useSelection?selection:action.doc}/>
        {action.previous&&selection&&<label className="cp-component-replace">
          <input type="checkbox" checked={useSelection} disabled={busy} onChange={e=>replace(e.target.checked)}/>
          用当前选区替换元件图样
        </label>}
        <label>元件名称<input ref={nameInput} required maxLength={120} value={name} disabled={locked}
          onFocus={e=>e.currentTarget.select()} onChange={e=>setName(e.currentTarget.value)}/></label>
        <label>分类<input maxLength={80} value={category} disabled={locked} placeholder="选填，如花瓣、基础折法" onChange={e=>setCategory(e.currentTarget.value)}/></label>
      </form>}
      {action.kind==='delete'&&<>
        <Preview doc={action.item.doc}/>
        <p className="ui-dialog-message">从“我的元件”中删除「{action.item.name}」？已插入图纸的内容会保留。</p>
      </>}
      {action.kind==='import'&&<>
        <p className="ui-dialog-message">导入会合并元件，相同记录只保留一份。编号冲突时会取消整次导入。</p>
        <input hidden ref={fileInput} type="file" accept=".json" aria-label="元件库备份文件" onChange={e=>{
          const file=e.currentTarget.files?.[0];
          e.currentTarget.value='';
          if(file)void run(()=>read(file));
        }}/>
        <button type="button" className="ui-button" disabled={locked} onClick={choose}>{action.items?'重新选择文件':'选择备份文件'}</button>
        {action.items&&<p role="status" className="ui-dialog-message">{action.file} · {action.items.length?('共 '+action.items.length+' 个元件'):'备份为空'}</p>}
      </>}
      {action.kind==='backup'&&!error&&<p role="status" className="ui-dialog-message">{action.result??'正在备份元件库…'}</p>}
      {error&&<p role="alert" className="ui-dialog-message">{error}</p>}
    </AppDialog>}
  </div>;
}
