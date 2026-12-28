import {useMemo,useState} from 'react';
import {preferenceStorage} from '../app/preferenceStorage';

export function useDiagramDrawer(side:'tools'|'cp', width:number, practice?:{initial?:boolean}) {
  const size=width>0&&width<680?'narrow':width>0&&width<900?'medium':'wide';
  const key='zhezhi.diagram-'+side+'-'+size+'.v1';
  const [overrides,setOverrides]=useState<Record<string,boolean>>({});
  const stored=useMemo(()=>{try{return preferenceStorage.getItem(key);}catch{return null;}},[key]);
  const automatic=size==='narrow'||size==='medium'&&side==='cp';
  // The initial width measurement may cross a breakpoint. A restored practice
  // drawer belongs to that session and must not overwrite desktop preferences.
  const choice=practice?'practice':key;
  const collapsed=overrides[choice]??practice?.initial??(stored==='closed'?true:stored==='open'?false:automatic);
  function setCollapsed(value:boolean|((old:boolean)=>boolean),remember=true){
    const next=typeof value==='function'?value(collapsed):value;
    setOverrides(existing=>({...existing,[choice]:next}));
    if(remember&&!practice)try{preferenceStorage.setItem(key,next?'closed':'open');}catch{/* Keep the session choice. */}
  }
  return [collapsed,setCollapsed] as const;
}
