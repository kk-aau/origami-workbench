import {memo,useLayoutEffect,useMemo,useState} from 'react';
import type {Doc} from '../core/types';
import {mazeSize,type MazeCamera} from '../app/mazeDesign';
import type {MazeGrid} from '../app/mazeGrid';
import {mazeProjection} from '../app/mazeProjection';
import Stage,{type Pane} from './GenerationStage';
import MazeBoard from './MazeBoard';

export type MazeTool='auto'|'draw'|'erase';
type Props={
  grid:MazeGrid;doc:Doc;channel:number;camera:MazeCamera;setCamera:(view:MazeCamera)=>void;
  active:boolean;disabled:boolean;tool:MazeTool;setTool:(tool:MazeTool)=>void;
  onEdit:(grid:MazeGrid,phase:'preview'|'commit'|'cancel')=>void;
};
const Creases=memo(function Creases({doc}:{doc:Doc}){
  const {width:w,height:h}=doc.paper;
  const lines=['','','','',''];
  for(const {a,b,angle,assignment} of doc.segments){
    const k=assignment==='B'?4:(assignment==='V'?2:0)+(Math.abs(angle??0)===180?1:0);
    lines[k]+='M'+a+'L'+b;
  }
  return <svg className="maze-crease-map" role="img" aria-label="迷宫折痕图" viewBox={[-w*.006,-h*.006,w*1.012,h*1.012].join(' ')}>
    <rect x="0" y="0" width={w} height={h} fill="#fff"/>
    {lines.map((d,i)=>d&&<path key={i} data-fold-angle={[-90,-180,90,180,0][i]} d={d}
      fill="none" stroke={['#e87570','#d23838','#6d94ea','#265ccd','#223631'][i]}
      strokeWidth={[.92,1.6,.92,1.6,1.9][i]} vectorEffect="non-scaling-stroke" strokeLinecap="round"/>)}
  </svg>;
});

export default function MazeViews({grid,doc,channel,camera,setCamera,active,disabled,tool,setTool,onEdit}:Props){
  const [large,expand]=useState<Pane>();
  const svg=useMemo(()=>mazeProjection(grid,channel,camera),[grid,channel,camera]);
  const size=mazeSize(grid);
  useLayoutEffect(()=>{
    if(!active||!large)return;
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]'))expand(undefined);
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[active,large]);
  const pane={active,large,onExpand:expand,resetKey:size};
  return <main className="maze-views" data-expanded={!!large}>
    <Stage {...pane} name="board" caption={size} tools={
      <div className="maze-switch" role="group" aria-label="墙线工具">
        {(['auto','draw','erase'] as const).map((mode,i)=><button key={mode} type="button"
          aria-pressed={mode===tool} onClick={()=>setTool(mode)}>{['切换','画墙','擦除'][i]}</button>)}
      </div>}>
      <MazeBoard grid={grid} disabled={disabled||!active} mode={tool} onEdit={onEdit}/>
    </Stage>
    <Stage {...pane} name="model" caption="目标形态" camera={camera} setCamera={setCamera} tools={
      <div className="maze-switch" role="group" aria-label="观察方向">
        <button type="button" onClick={()=>setCamera({...camera,front:false})} aria-pressed={!camera.front}>自由</button>
        <button type="button" onClick={()=>setCamera({...camera,front:true})} aria-pressed={camera.front}>正视</button>
      </div>}>
      <div className="maze-model" role="img" aria-label="迷宫墙体立体示意" dangerouslySetInnerHTML={{__html:svg}}/>
    </Stage>
    <Stage {...pane} name="cp" tools={<div className="maze-key"><span>山折</span><span>谷折</span><span>细线 90°</span><span>粗线 180°</span></div>}>
      <Creases doc={doc}/>
    </Stage>
  </main>;
}
