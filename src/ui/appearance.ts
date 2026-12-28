import {accentPalette,APPEARANCE_KEY,decodeAppearance,defaultAppearance,validateAppearance,type Appearance} from '../app/appearance';
import {preferenceStorage} from '../app/preferenceStorage';
import {WEB_APP} from '../app/webRuntime';
import type {WorkspaceStyleScope} from '../app/workspaceStyle';

// A preview belongs to the settings dialog. Only an acknowledged write crosses
// WebView boundaries. Notifications carry no style text or user project data.
type Snapshot={raw:string|null;value:Appearance};
let snapshot:Snapshot={raw:null,value:defaultAppearance},preview:Appearance|undefined;
let channel:BroadcastChannel|undefined,generation=0;
const listeners=new Set<()=>void>();
const modeListeners=new Set<(scope:WorkspaceStyleScope)=>void>();
export const currentAppearance=()=>snapshot;
export function subscribeAppearance(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};}
export function onThemeChange(listener:(scope:WorkspaceStyleScope)=>void){modeListeners.add(listener);return ()=>{modeListeners.delete(listener);};}
export function announceThemeChange(scope:WorkspaceStyleScope){channel?.postMessage({scope});}

function paint(theme:Appearance){
  const root=document.documentElement;
  if(theme.accent===defaultAppearance.accent){
    delete root.dataset.accent;
    root.style.removeProperty('--skin-day');root.style.removeProperty('--skin-night');
  }else{
    const colors=accentPalette(theme.accent);
    root.style.setProperty('--skin-day',colors.light);
    root.style.setProperty('--skin-night',colors.dark);
    root.dataset.accent=theme.accent;
  }
  if(theme.corners==='standard')delete root.dataset.corners;
  else root.dataset.corners=theme.corners;
}
export function previewAppearance(value?:Appearance){
  preview=value&&validateAppearance(value);
  paint(preview??snapshot.value);
}
function publish(raw:string|null,initial=false){
  if(!initial&&snapshot.raw===raw)return;
  snapshot={raw,value:decodeAppearance(raw)};
  if(!preview)paint(snapshot.value);
  for(const listener of listeners)listener();
}
type ReadAppearance=()=>Promise<string|null>;
async function refresh(read?:ReadAppearance){
  const stamp=++generation;
  try{const raw=await (read?read():preferenceStorage.getItemAsync(APPEARANCE_KEY));if(stamp===generation)publish(raw);}
  catch{/* A temporary disconnection must not reset the user's current colors. */}
}
export async function saveAppearance(value:Appearance,expected:string|null){
  const raw=JSON.stringify({version:1,...validateAppearance(value)});
  if(WEB_APP){
    const {commitBrowserPreferences}=await import('../app/browserStorage');
    await commitBrowserPreferences(expected===null?[]:[[APPEARANCE_KEY,expected]],[[APPEARANCE_KEY,raw]]);
  }else if(!await preferenceStorage.compareAndSetAsync(APPEARANCE_KEY,expected,raw)){
    await refresh();
    throw Error('其他窗口已更改外观。请核对新设置后再应用。');
  }
  generation++;publish(raw);channel?.postMessage({appearance:true});
}

export function installAppearance(readOnly?:ReadAppearance){
  const refreshView=()=>{void refresh(readOnly);};
  try{publish(readOnly?null:preferenceStorage.getItem(APPEARANCE_KEY),true);}catch{publish(null,true);}
  try{
    channel=new BroadcastChannel('zhezhi-workbench-appearance-v1');
    channel.onmessage=({data})=>{
      if(data?.appearance===true)refreshView();
      if(['edit','diagram','design','sim','tess','precrease','generate'].includes(data?.scope)){
        for(const listener of modeListeners)listener(data.scope);
      }
    };
  }catch{/* Older webviews can still refresh on focus. */}
  const storage=(event:StorageEvent)=>{if(event.key===APPEARANCE_KEY)refreshView();};
  window.addEventListener('storage',storage);window.addEventListener('focus',refreshView);
  refreshView();
  return ()=>{
    generation++;window.removeEventListener('storage',storage);window.removeEventListener('focus',refreshView);
    channel?.close();channel=undefined;
  };
}
