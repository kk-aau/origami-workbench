import {memo,useMemo} from 'react';
import type {Point} from '../core/types';
import {placementMatrix,type CPPlacement,type PlacementSource} from '../app/cpPlacement';
import {corners,stageFrame,stagePoint,type StageDrag} from '../app/cpStage';
import type {StageNode} from '../app/cpStageBoundary';
import {CPPlacementGhost} from './CPModelPreview';

export type Alignment={a?:Point;b?:Point;to?:Point;hover?:Point};
type Props={source:PlacementSource;pose:CPPlacement;units:number;drag?:StageDrag;alignment?:Alignment;
  nodes:StageNode[];fixed?:StageNode;selected?:StageNode;hover?:StageNode};
const color='var(--accent)',paper='var(--paper)';

function Label({at:[x,y],label,units}:{at:Point;label:string;units:number}){
  return <g transform={`translate(${x} ${y}) scale(${units})`} stroke={paper} fill={color}>
    <circle r="5.5" strokeWidth="2"/>
    <text x="8" y="-7" strokeWidth="3" fontSize="14" fontWeight="700" paintOrder="stroke">{label}</text>
  </g>;
}

const Dots=memo(function Dots({nodes,pose,units}:Pick<Props,'nodes'|'pose'|'units'>){
  const path=useMemo(()=>nodes.length>200?nodes.slice(4).map(n=>'M'+n.point+'h0').join(''):'',[nodes]);
  return <g data-cp-frame-nodes={nodes.length} transform={'matrix('+placementMatrix(pose).join(' ')+')'} stroke={color} fill={paper}>
    {path?<g strokeLinecap="round"><path d={path} strokeWidth={7} vectorEffect="non-scaling-stroke"/><path d={path} stroke={paper} strokeWidth={4} vectorEffect="non-scaling-stroke"/></g>:
      nodes.slice(4).map(n=><circle key={n.id} data-cp-edge-node={n.id} cx={n.point[0]} cy={n.point[1]} r={3.5*units/pose.scale}
        strokeWidth={1.6} vectorEffect="non-scaling-stroke"/>)}
  </g>;
});

export default function CPStageOverlay({source,pose,units,drag,alignment,nodes,fixed,selected,hover}:Props){
  const {handles,actual,top}=stageFrame(source,pose,units);
  const position=(node:StageNode)=>stagePoint(pose,node.point);
  const active=drag?.node??hover??selected;
  const fixedCorner=corners.find(c=>c===fixed?.id);
  const a=alignment?.a?stagePoint(pose,alignment.a):undefined;
  const b=alignment?.b?stagePoint(pose,alignment.b):undefined;
  return <>
    <polygon data-cp-stage-frame="" points={corners.map(c=>actual[c].join(',')).join(' ')}
      stroke={color} strokeWidth={1.35*units} strokeDasharray={5*units+' '+4*units}
      fill={color} fillOpacity={.038} strokeOpacity={.9}/>
    <CPPlacementGhost source={source} pose={pose} units={units} showAnchor={!alignment&&!fixed}/>
    <Dots pose={pose} units={units} nodes={nodes}/>
    {!alignment&&<>
      <line x1={top[0]} y1={top[1]} x2={handles.rotate[0]} y2={handles.rotate[1]} stroke={color} strokeWidth={1.6*units}/>
      {corners.map(c=>Math.hypot(actual[c][0]-handles[c][0],actual[c][1]-handles[c][1])>units&&
        <line key={c} x1={actual[c][0]} y1={actual[c][1]} x2={handles[c][0]} y2={handles[c][1]} stroke={color}
          strokeWidth={units} strokeDasharray={2*units+' '+2*units}/>)}
      {corners.map(c=><rect key={c} data-cp-stage-handle={c} x={handles[c][0]-5*units} y={handles[c][1]-5*units}
        width={10*units} height={10*units} rx={1.5*units} fill={drag?.kind===c?color:paper} stroke={color} strokeWidth={1.9*units}/>)}
      <g data-cp-stage-handle="rotate" transform={`translate(${handles.rotate}) scale(${units})`}>
        <circle r="11" fill={color} stroke={paper} strokeWidth="1.5"/>
        <path d="M4 -3.5a5.4 5.4 0 1 0 1.2 5M4 -7v4H0" stroke={paper} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6"/>
      </g>
      {active&&active.id!==fixed?.id&&<g data-cp-active-node={active.id} transform={`translate(${position(active)}) scale(${units})`}>
        <circle r="8.5" stroke={color} strokeWidth="1.6" fill={paper}/>
        <circle r="4.5" fill={color}/>
      </g>}
      {fixed&&<g data-cp-fixed-node={fixed.id} data-cp-fixed-corner={fixedCorner} transform={`translate(${position(fixed)}) scale(${units})`}>
        <circle r="8" stroke={paper} strokeWidth="2" fill="#b95718"/>
        <circle r="3" fill="#fff"/>
        <g transform="translate(12 -24)" fill="#b95718" stroke={paper} strokeWidth="1">
          <rect width="19" height="21" rx="4"/>
          <rect x="5" y="9" width="9" height="7" rx="1" fill="#fff" stroke="none"/>
          <path d="M6.5 10V7a3 3 0 0 1 6 0v3" fill="none" stroke="#fff" strokeWidth="1.6"/>
        </g>
      </g>}
      {drag&&!fixed&&drag.kind!=='move'&&drag.kind!=='translate-node'&&drag.kind!=='outside'&&<circle cx={drag.pivot[0]} cy={drag.pivot[1]} r={7*units} stroke={color} strokeWidth={1.4*units} fill="none"/>}
    </>}
    {alignment&&<>
      {a&&b&&<line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={1.6*units} strokeDasharray={6*units+' '+3*units}/>}
      {a&&<Label at={a} label="A" units={units}/>}
      {b&&<Label at={b} label="B" units={units}/>}
      {alignment.hover&&<circle data-cp-align-candidate="" cx={alignment.hover[0]} cy={alignment.hover[1]} r={7*units} strokeWidth={2*units} stroke={color} fill={paper} fillOpacity=".4"/>}
    </>}
  </>;
}
