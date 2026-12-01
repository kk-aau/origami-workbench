import {useCallback,useEffect,useRef,useState} from 'react';
import {readSimulationPreferences,saveSimulationScenePreferences,SIMULATION_PREFERENCES_KEY,type SimulationWorkspace} from '../app/simulationPreferences';
import {workspaceStyleKey} from '../app/workspaceStyle';
import {WEB_APP} from '../app/webRuntime';
import type {SimulationSceneOptions} from '../engine/simScene';
import type {SimulatorCommand} from '../engine/simulator';

type Appearance={scene:SimulationSceneOptions;background:string};
type Listener=(value:Appearance,error:string)=>void;
function sceneChannel(workspace:SimulationWorkspace){
  const listeners=new Set<Listener>();
  let pending:Appearance|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;
  function current():Appearance {
    if(pending)return pending;
    const {scene,display}=readSimulationPreferences(undefined,workspace);
    return {scene,background:display.background};
  }
  function flush(){
    clearTimeout(timer);timer=undefined;
    if(!pending)return;
    const value=pending;pending=undefined;
    try{saveSimulationScenePreferences(value.scene,value.background,undefined,workspace);}
    catch{for(const listener of listeners)listener(value,'场景光影已生效，设置暂未保存。');}
  }
  function publish(value:Appearance){
    pending=value;
    for(const listener of listeners)listener(value,'');
    if(WEB_APP){flush();return;}
    clearTimeout(timer);timer=setTimeout(flush,300);
  }
  return {current,publish,flush,listeners,get pending(){return pending;}};
}
const channels={sim:sceneChannel('sim'),diagram:sceneChannel('diagram')};

/** Keep slider previews live; commit only appearance fields to the existing preferences. */
export function useSimulationScene(workspace:SimulationWorkspace,send:(command:SimulatorCommand)=>void,onAppearance?:(value:Appearance)=>void){
  const channel=channels[workspace];
  const {current,publish,flush,listeners}=channel;
  const [appearance,setAppearance]=useState(current),[saveError,setSaveError]=useState('');
  const latest=useRef(appearance),sendRef=useRef(send),observer=useRef(onAppearance);
  sendRef.current=send;observer.current=onAppearance;
  const apply=useCallback(()=>{
    const {scene,background}=latest.current;
    sendRef.current({type:'zhezhi-sim-display-settings',settings:{background}});
    sendRef.current({type:'zhezhi-sim-scene',settings:scene});
  },[]);
  useEffect(()=>{
    const receive:Listener=(value,error)=>{
      const previous=latest.current;
      latest.current=value;setAppearance(value);setSaveError(error);
      observer.current?.(value);
      if(previous.background!==value.background)sendRef.current({type:'zhezhi-sim-display-settings',settings:{background:value.background}});
      if(previous.scene!==value.scene)sendRef.current({type:'zhezhi-sim-scene',settings:value.scene});
    };
    listeners.add(receive);
    receive(current(),'');
    const storage=(event:StorageEvent)=>{
      if(event.key===workspaceStyleKey(SIMULATION_PREFERENCES_KEY,workspace)&&!channel.pending)receive(current(),'');
    };
    window.addEventListener('storage',storage);
    window.addEventListener('pagehide',flush);
    return ()=>{
      listeners.delete(receive);window.removeEventListener('storage',storage);window.removeEventListener('pagehide',flush);
      flush();
    };
  },[workspace,channel,current,listeners,flush]);
  return {apply,saveError,reset:publish,controls:{...appearance,
    onChangeScene:(patch:Partial<SimulationSceneOptions>)=>publish({...latest.current,scene:{...latest.current.scene,...patch}}),
    onChangeBackground:(background:string)=>publish({...latest.current,background})}};
}
