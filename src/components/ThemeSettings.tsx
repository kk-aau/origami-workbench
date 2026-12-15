import {useLayoutEffect,useState,useSyncExternalStore} from 'react';
import type {Theme} from '../app/theme';
import {accentChoices,cornerChoices,defaultAppearance,type Appearance} from '../app/appearance';
import {currentAppearance,previewAppearance,saveAppearance,subscribeAppearance} from '../ui/appearance';
import ColorPicker from '../ui/ColorPicker';

export default function ThemeSettings({value,onChange}:{value:Theme;onChange:(value:Theme)=>void}){
  const saved=useSyncExternalStore(subscribeAppearance,currentAppearance,currentAppearance);
  const [draft,setDraft]=useState<{base:string|null;value:Appearance}>();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const style=draft?.value??saved.value,stale=draft&&draft.base!==saved.raw;
  const edit=(patch:Partial<Appearance>)=>{
    const next={...style,...patch};
    setError('');
    setDraft(next.accent===saved.value.accent&&next.corners===saved.value.corners?undefined:
      {base:draft?draft.base:saved.raw,value:next});
  };
  useLayoutEffect(()=>{
    if(!draft)return;
    previewAppearance(draft.value);
    return ()=>previewAppearance();
  },[draft]);
  const apply=async(next:Appearance)=>{
    if(busy||stale)return;
    setBusy(true);setError('');
    try{await saveAppearance(next,saved.raw);setDraft(undefined);}
    catch(e){setDraft(undefined);setError(e instanceof Error?e.message:'外观保存失败，请重试。');}
    finally{setBusy(false);}
  };
  return <section className="appearance-settings" aria-label="主题设置">
    <div className="appearance-heading"><h3>界面外观</h3>
      <label className="checkbox"><input type="checkbox" checked={value==='dark'} onChange={e=>onChange(e.target.checked?'dark':'light')}/>深色主题<span>当前工作区</span></label>
    </div>
    <div className="appearance-row" role="group" aria-label="主题色">
      <span>主题色</span>
      {accentChoices.map(([name,accent])=><button type="button" key={name} aria-pressed={style.accent===accent}
        disabled={busy} onClick={()=>edit({accent})}><i style={{backgroundColor:accent}}/>{name}</button>)}
      <div className="appearance-custom"><ColorPicker aria-label="自定义主题色" title="自定义主题色" disabled={busy} value={style.accent} onChange={accent=>edit({accent:accent.toLowerCase()})}/><span>{accentChoices.some(([,v])=>v===style.accent)?'自定义':style.accent.toUpperCase()}</span></div>
    </div>
    <div className="appearance-row" role="group" aria-label="控件圆角">
      <span>圆角</span>
      {cornerChoices.map(([corners,name])=><button type="button" key={corners} data-corner={corners} aria-pressed={style.corners===corners}
        disabled={busy} onClick={()=>edit({corners})}>{name}</button>)}
    </div>
    <div className="appearance-actions">
      <span role="status">{busy?'正在保存外观…':stale?'其他窗口更改了外观，请先取消预览。':draft?'正在预览，关闭窗口将取消预览。':'主题色和圆角用于所有窗口。'}</span>
      {draft?<button type="button" disabled={busy} onClick={()=>setDraft(undefined)}>取消预览</button>:
        <button type="button" disabled={busy||style.accent===defaultAppearance.accent&&style.corners==='standard'} onClick={()=>void apply(defaultAppearance)}>恢复默认</button>}
      <button type="button" className="ui-button is-primary" disabled={busy||!draft||stale} onClick={()=>void apply(style)}>应用外观</button>
    </div>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
