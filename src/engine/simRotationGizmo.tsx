import './simRotationGizmo.css';
import {createRoot} from 'react-dom/client';
import DiagramRotationGizmo from '../components/DiagramRotationGizmo';
import {diagramSimulationSurfaceOrbitCamera,diagramSimulationSurfaceViewFromCamera} from '../app/diagramSimulationSurfaceCamera';
import type {SimulationPose} from './simPose';

/** Shared by the simulator workspace, capture dialogs and both animation players. */
export function mountSimulationRotationGizmo(read:()=>SimulationPose['view'],change:(view:SimulationPose['view'])=>void){
  const host=document.createElement('div');host.className='sim-rotation-host';
  document.body.append(host);const root=createRoot(host);let shown=true,start:SimulationPose['view']|null=null;
  const render=()=>root.render(<><button type="button" onClick={()=>{shown=!shown;render();}} aria-pressed={shown}>三轴旋转环</button>{shown&&<DiagramRotationGizmo camera={diagramSimulationSurfaceOrbitCamera(read())} onStart={()=>{start=structuredClone(read());}} onChange={camera=>change(diagramSimulationSurfaceViewFromCamera(start??read(),camera))} onEnd={(camera,cancelled)=>{const original=start??read();start=null;change(cancelled?original:diagramSimulationSurfaceViewFromCamera(original,camera));}}/>}</>);
  render();return render;
}
