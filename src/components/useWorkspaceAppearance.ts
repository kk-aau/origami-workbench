import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {saveDisplayLayers,type DisplayLayers} from '../app/displayLayers';
import {geometryGridStyle,readCanvasStyle} from '../app/workspaceCanvasStyle';
import {saveTheme,type Theme} from '../app/theme';
import {announceThemeChange,onThemeChange} from '../ui/appearance';
import {workspaceThemeSync} from '../app/workspaceThemeSync';
import {saveGridAppearance,type GridAppearance} from '../app/gridAppearance';
import {readSelectionPersistence,saveSelectionPersistence} from '../app/selectionPersistence';
import {readCanvasPicking,saveCanvasPicking} from '../app/canvasPicking';
import {readCanvasZoom,saveCanvasZoom} from '../app/canvasZoom';
import {saveCreaseDisplay,type CreaseDisplay} from '../app/creaseDisplay';
import type {WorkspaceStyleScope} from '../app/workspaceStyle';

const errorText=(value:unknown)=>value instanceof Error?value.message:String(value);

/** Appearance belongs to the selected workspace, independently of the active
 * document. A delayed preference read must not revert a newer local change. */
export function useWorkspaceAppearance(mode:WorkspaceStyleScope,inform:(message:string)=>void){
  const reads=useRef<ReturnType<typeof workspaceThemeSync.subscribe>|null>(null);
  const [canvasStyles,setCanvasStyles]=useState(()=>({
    edit:readCanvasStyle('edit'),diagram:readCanvasStyle('diagram'),tess:readCanvasStyle('tess'),
    precrease:readCanvasStyle('precrease'),design:readCanvasStyle('design'),sim:readCanvasStyle('sim'),generate:readCanvasStyle('generate'),
  }));
  const {displayLayers,gridAppearance,creaseDisplay}=canvasStyles[mode];
  const geometryGrid=useMemo(()=>geometryGridStyle(gridAppearance),[gridAppearance]);
  function updateCanvasStyle(workspace:WorkspaceStyleScope,patch:Partial<ReturnType<typeof readCanvasStyle>>){
    setCanvasStyles(previous=>({...previous,[workspace]:{...previous[workspace],...patch}}));
  }
  function setDisplayLayers(value:DisplayLayers){
    saveDisplayLayers(value,undefined,mode);
    updateCanvasStyle(mode,{displayLayers:value});
  }
  function setGridAppearance(value:GridAppearance){
    saveGridAppearance(value,undefined,mode);
    updateCanvasStyle(mode,{gridAppearance:value});
  }
  const [keepSelection,setKeepSelection]=useState(readSelectionPersistence);
  const theme=canvasStyles[mode].theme;
  function setTheme(value:Theme){
    reads.current?.invalidate(mode);
    updateCanvasStyle(mode,{theme:value});
    try{saveTheme(value,undefined,mode);announceThemeChange(mode);}catch{inform('主题已应用，本次设置未能保存到本机。');}
  }
  useEffect(()=>{document.documentElement.dataset.theme=theme;},[theme]);
  useLayoutEffect(()=>{
    const subscription=workspaceThemeSync.subscribe((scope,theme)=>updateCanvasStyle(scope,{theme}));
    reads.current=subscription;
    const release=onThemeChange(subscription.refresh);
    return ()=>{reads.current=null;release();subscription.dispose();};
  },[]);
  function changeCanvasDisplay(next:CreaseDisplay,workspace:WorkspaceStyleScope=mode){saveCreaseDisplay(next,undefined,workspace);updateCanvasStyle(workspace,{creaseDisplay:next});}
  function changeToolGuide(showToolGuide:boolean){try{changeCanvasDisplay({...creaseDisplay,showToolGuide});}catch(error){inform(errorText(error));}}
  function changeCursorHint(showCursorHint:boolean){try{changeCanvasDisplay({...creaseDisplay,showCursorHint});}catch(error){inform(errorText(error));}}
  const [canvasZoom,setCanvasZoom]=useState(readCanvasZoom);
  const [canvasPicking,setCanvasPicking]=useState(readCanvasPicking);
  function changeZoom(value:typeof canvasZoom){saveCanvasZoom(value);setCanvasZoom(value);}
  function changePicking(value:typeof canvasPicking){saveCanvasPicking(value);setCanvasPicking(value);}
  function changeSelectionPersistence(value:boolean){saveSelectionPersistence(value);setKeepSelection(value);}
  return {
    canvasStyles,displayLayers,gridAppearance,creaseDisplay,geometryGrid,theme,keepSelection,
    setDisplayLayers,setGridAppearance,setTheme,changeCanvasDisplay,changeToolGuide,changeCursorHint,
    canvasZoom,canvasPicking,changeZoom,changePicking,changeSelectionPersistence,
  };
}
