import {useRef,useState} from 'react';
import {categoryAncestors,categoryKey,categoryPaths} from '../../app/hydrangeaCategories';
import type {HydrangeaCatalog} from '../../app/hydrangeaLibrary';
import AppDialog from '../AppDialog';

export type CategoryRequest={previous?:string;parentKey?:string};
type Props=CategoryRequest&{
  catalog:HydrangeaCatalog;busy:boolean;error:string;works:boolean;
  close:()=>void;commit:(title?:string,parent?:string)=>void;
};

export default function HydrangeaCategoryEditor({catalog,previous,parentKey,busy,error,works,close,commit}:Props){
  const paths=categoryPaths(catalog);
  const original=previous?paths[catalog.categories.indexOf(previous)]:undefined;
  const oldParent=original?categoryKey(original.slice(0,-1)):'';
  const [parent,move]=useState(parentKey??oldParent);
  const [value,change]=useState(original?.at(-1)??''),[removing,remove]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  const unchanged=value.trim()===original?.at(-1)&&parent===oldParent;
  const blocked=busy||!value.trim()||unchanged;
  if(removing)return <AppDialog title="删除分类？" size="small" onClose={close} closeDisabled={busy} footer={<>
    <button onClick={close} disabled={busy}>取消</button>
    <button className="is-danger" disabled={busy} onClick={()=>commit()}>仅删除分类</button>
  </>}>
    <p className="ui-dialog-message">移除「{previous}」后，直属{works?'作品':'单元'}会移入「{oldParent||'未分类'}」，子分类会提升一级。已有 CP 和层序都会保留。</p>
    {error&&<p role="alert">{error}</p>}
  </AppDialog>;
  return <AppDialog title={previous?'管理分类':parentKey?'新建子分类':'新建分类'} size="small"
    onClose={close} closeDisabled={busy} initialFocusRef={input} footer={<>
      {previous&&<button type="button" className="hy-category-delete" disabled={busy} onClick={()=>remove(true)}>删除分类</button>}
      <button type="button" disabled={busy} onClick={close}>取消</button>
      <button className="primary" type="submit" form="hy-category-form" disabled={blocked}>
        {previous?parent===oldParent?'保存标题':'保存并移动':'创建分类'}
      </button>
    </>}>
    <form id="hy-category-form" className="ui-dialog-form" onSubmit={e=>{
      e.preventDefault();if(!blocked)commit(value.trim(),parent||undefined);
    }}>
      <label>上级分类<select aria-label="上级分类" value={parent} disabled={busy} onChange={e=>move(e.target.value)}>
        <option value="">顶层</option>
        {catalog.categories.map(title=>previous&&categoryAncestors(catalog,title).includes(previous)?null:
          <option key={title} value={title}>{title}</option>)}
      </select></label>
      <label>分类标题<input ref={input} aria-label="分类标题" value={value} required maxLength={80}
        disabled={busy} onFocus={e=>e.target.select()} onChange={e=>change(e.target.value)}/></label>
      {previous&&parent!==oldParent&&<p className="ui-dialog-message">此分类下的所有{works?'作品':'单元'}和子分类都会一起移动。</p>}
      {error&&<p role="alert">{error}</p>}
    </form>
  </AppDialog>;
}
