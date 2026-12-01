import type {Theme} from '../app/theme';

export default function ThemeSettings({value,onChange}:{value:Theme;onChange:(value:Theme)=>void}){
  return <section aria-label="主题设置"><h3>界面主题</h3><label className="checkbox"><input type="checkbox" checked={value==='dark'} onChange={e=>onChange(e.target.checked?'dark':'light')}/>深色主题</label><p className="note">主题应用于当前工作区，重启后恢复。</p></section>;
}
