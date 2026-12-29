import {useState,type ReactNode} from 'react';
import {RELIEF_HEIGHT,setVoxel,type ReliefGrid} from '../app/reliefGrid';
import {reliefView} from '../app/reliefDesign';
import type {ReliefView} from '../app/reliefProjection';
import Stage,{type Pane} from './GenerationStage';
import VoxelModel from './VoxelModel';
import './ReliefModel.css';

interface Props {
  grid:ReliefGrid;
  active:boolean;
  disabled:boolean;
  placement:number;
  onSlice:(n:number)=>void;
  commit:(grid:ReliefGrid)=>void;
  large?:Pane;
  onExpand:(pane?:Pane)=>void;
  view:ReliefView;
  onView:(v:ReliefView)=>void;
  resetKey:string;
  cameraKey:number;
  pending?:string;
  children:ReactNode;
}

// Both height painting and layer editing use the same 3D face picker.
export default function ReliefModel({grid,active,disabled,placement,onSlice,commit,large,onExpand,
  view,onView,resetKey,cameraKey,pending,children}:Props){
  const [showPaper,paper]=useState(false);
  const [lines,gridLines]=useState(false),[reset,refit]=useState(0);
  const picker=<div className="relief-layer relief-placement" data-elevated={placement>1}
    title="在底板空位放置方块的层数。点击已有方块时，按所指表面向外添加。">
    <button aria-label="降低放置层" disabled={disabled||placement<=1} onClick={()=>onSlice(placement-1)}>−</button>
    <button aria-label="放置层回到底板" title="点此回到第 1 层" disabled={disabled} onClick={()=>onSlice(1)}>落点 {placement} 层</button>
    <button aria-label="提高放置层" disabled={disabled||placement>=RELIEF_HEIGHT} onClick={()=>onSlice(placement+1)}>+</button>
  </div>;
  return <Stage name="model" title="立体预览" active={active} large={large} onExpand={onExpand}
    resetKey={resetKey+'-'+cameraKey} onReset={()=>{onView(reliefView());refit(v=>v+1);}}
    overlay={showPaper?pending&&<div className="relief-updating">上次折后纸面 · {pending}</div>:picker}
    gesture={showPaper?'拖动查看纸面正反 · 中键平移':'左键添加 · 右键删除 · 拖动旋转'}
    tools={<>
      <div className="maze-switch" role="group" aria-label="立体模式">
        <button aria-pressed={!showPaper} onClick={()=>paper(false)}>搭方块</button>
        <button aria-pressed={showPaper} onClick={()=>paper(true)}>折后纸面</button>
      </div>
      {!showPaper&&<button className="relief-top" title="切换方块分格线" aria-pressed={lines} onClick={()=>gridLines(v=>!v)}>格线</button>}
      <button className="relief-top" onClick={()=>onView(view.pitch===90?reliefView():{yaw:0,pitch:90})}>{view.pitch===90?'斜视':'俯视'}</button>
    </>}>
    {showPaper?children:<VoxelModel grid={grid} view={view} onView={onView} disabled={!active||disabled}
      grouped={!lines} layer={placement} resetKey={reset+cameraKey}
      onVoxel={(x,y,z,remove)=>commit(setVoxel(grid,x,y,z,!remove))}/>}
  </Stage>;
}
