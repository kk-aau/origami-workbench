import {CanvasSectionTitle} from './CanvasSectionTitle';
import {useId,useState} from 'react';
import type {Doc} from '../core/types';
import type {Tool} from '../app/tools';
import type {BackgroundView} from '../app/backgroundAnchor';
import BackgroundPanel from './BackgroundPanel';
import './CanvasBackgroundSettings.css';

export default function CanvasBackgroundSettings({doc,view,tool,onChange,onTool}:{doc:Doc;view:BackgroundView|null;tool:Tool;onChange:(doc:Doc)=>boolean;onTool:(tool:Tool)=>void}){
  const bodyId=useId(),[collapsed,setCollapsed]=useState(false);
  return <div className="canvas-settings-panel canvas-background-settings">
    <section className={'canvas-settings-section'+(collapsed?' is-collapsed':'')}>
      <div className="canvas-background-heading"><CanvasSectionTitle icon="image" label="底图" collapsed={collapsed} bodyId={bodyId} toggle={()=>setCollapsed(value=>!value)}/></div>
      <div id={bodyId} className="canvas-settings-body" hidden={collapsed}>
        <BackgroundPanel compact doc={doc} view={view} activeTool={tool} onTool={onTool} onChange={onChange} onPosition={()=>onTool('backgroundposition')}/>
      </div>
    </section>
  </div>;
}
