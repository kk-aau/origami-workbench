import {memo,useMemo,useRef,type KeyboardEvent,type PointerEvent} from 'react';
import type {PixelBoardModel} from '../app/pixelBoard';
import {boardCell,brushLine,centroid,inside,location,polyPath,projectedPosition,rotations,
  type BoardView,type Trace} from '../app/pixelBoardInteraction';

const modes:[BoardView,string][]=[['layout','整板'],['spots','翻片'],['trace','收纸落点'],['depth','层厚']];
const ink='#173c34',active='#16604d',line='#b0c5bb';
interface Props {
  model:PixelBoardModel;
  view:BoardView;
  setView:(v:BoardView)=>void;
  traces:Trace[];
  selectTrace:(key:'big'|'little'|'tip')=>void;
  cell:number;setCell:(i:number)=>void;
  linked:boolean;toggle:()=>void;
  region:number;layer:number;
  inspect:(region:number,layer:number)=>void;
  focus:()=>void;
  onPattern:(pattern:string[],begin:boolean)=>void;
  undo:()=>void;canUndo:boolean;
  preset:(s:'motif'|'checker'|'invert'|'blank')=>void;
  disabled:boolean;
}
function Pixels({model,show,linked,cell}:{model:PixelBoardModel;show:boolean;linked:boolean;cell:number}){
  const {atlas,design}=model;
  const d=useMemo(()=>{
    let fill='',grid='',slopes='';
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      if(design.pattern[y][x]==='1')fill+='M'+x+' '+y+'h1v1h-1Z';
      const t=atlas.tips[16*y+x][2];slopes+='M'+x+' '+(y+(t>0?0:1))+'l1 '+t;
    }
    for(let k=0;k<=16;k++)grid+='M'+k+' 0v16M0 '+k+'h16';
    return {fill,grid,slopes};
  },[model]);
  return <g transform="translate(-8,-8)">
    <rect width="16" height="16" fill="#fffefa"/>
    <path d={d.fill} fill={active}/><path fill="none" d={d.grid} stroke={line} strokeWidth={.03}/>
    {show&&<>
      <path fill="none" d={d.slopes} stroke="#93ab9e" strokeWidth={.023}/>
      <g fill={ink} textAnchor="middle" fontSize={.39}>{Array.from({length:16},(_,i)=>
        <g key={i}><text x={i+.5} y={-.23}>{String.fromCharCode(65+i)}</text><text x={-.42} y={i+.64}>{i+1}</text></g>)}</g>
      {(linked?rotations(cell):[cell]).map(i=><rect key={i} x={i%16+.04} y={(i>>4)+.04} width={.92} height={.92} fill="none"
        stroke={i===cell?'#d6610e':'#eda141'} strokeWidth={.09}/>)}
    </>}
  </g>;
}
const Depth=memo(function Depth({model}:{model:PixelBoardModel}){
  const colors=['#e5efea','#c4dece','#84b3a3','#ecc672','#df8137','#b83c2a'];
  const paths=Array<string>(6).fill('');
  for(const {polygon,stack} of model.regions){
    const n=stack.length;
    paths[n<=10?0:n<=20?1:n<=30?2:n<=40?3:n<=55?4:5]+=polyPath(polygon);
  }
  return <>{paths.map((d,i)=><path key={i} d={d} stroke={colors[i]} fill={colors[i]} strokeWidth=".04"/>)}</>;
});
type Stroke={pointer:number;rows:string[];paint:boolean;prev:number;started:boolean};
export default function PixelBoardFolded(props:Props){
  const {model,view,setView,cell,setCell,linked,region,layer,traces,disabled}=props;
  const {atlas,design}=model;
  const stroke=useRef<Stroke|null>(null);
  const detail=view==='spots',edit=detail||view==='layout',depth=view==='depth';
  const scale=detail?16:atlas.span,r=scale/2,space=scale*(detail?.062:.08);
  const count=design.pattern.reduce((n,row)=>n+row.replaceAll('0','').length,0);
  const focus=model.regions[region]??model.regions[model.heaviest];
  const layerIndex=Math.min(layer,focus.stack.length-1);
  const selected=centroid(focus.polygon);
  const percent=Number((1600/atlas.span).toFixed(1));
  const point=(e:PointerEvent<SVGSVGElement>)=>projectedPosition(e.currentTarget,e.clientX,e.clientY);
  function paint(e:PointerEvent<SVGSVGElement>,begin:boolean){
    if(disabled||!edit||!e.isPrimary)return;
    const [x,y]=point(e);
    if(!(x>=-8&&x<8&&y>=-8&&y<8)){if(stroke.current)stroke.current.prev=-1;return;}
    const i=Math.floor(x+8)+Math.floor(y+8)*16;
    if(begin){
      const paint=e.button===2?false:design.pattern[i>>4][i%16]==='0';
      stroke.current={pointer:e.pointerId,rows:design.pattern,paint,prev:i,started:false};
    }
    const d=stroke.current;if(!d||d.pointer!==e.pointerId||d.started&&d.prev===i)return;
    d.rows=brushLine(d.rows,d.prev<0?i:d.prev,i,d.paint,linked);
    setCell(i);props.onPattern(d.rows,!d.started);d.started=true;d.prev=i;
  }
  function begin(e:PointerEvent<SVGSVGElement>){
    if(disabled||!e.isPrimary||e.button!==0&&e.button!==2)return;
    if(depth){
      const p=point(e),i=model.regions.findIndex(x=>inside(x.polygon,p));
      if(i>=0)props.inspect(i,0);
    }
    if(!edit)return;
    e.preventDefault();e.currentTarget.focus({preventScroll:true});
    e.currentTarget.setPointerCapture(e.pointerId);paint(e,true);
  }
  function key(e:KeyboardEvent<SVGSVGElement>){
    if(!edit||disabled||e.ctrlKey||e.altKey||e.metaKey)return;
    const step:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowDown:16,ArrowUp:-16};
    if(Object.hasOwn(step,e.key)){setCell((cell+step[e.key]+256)%256);setView('spots');}
    else if(e.key===' '||e.key==='Enter')props.onPattern(brushLine(design.pattern,cell,cell,design.pattern[cell>>4][cell%16]==='0',linked),true);
    else return;
    e.preventDefault();e.stopPropagation();
  }
  const text=view==='layout'?'点击或拖动格子画图，右键擦除。折痕图会随图案更新。':
    detail?'斜线为翻色轴。橙点标出纸边位置，这一格最厚 '+model.local[cell]+' 层。':
    depth?'点击热图，拖动滑块查看每一层。第 1 层最靠近观察者。':
      '点选左侧纸面，橙色为所选位置，绿色为旋转对应面。';
  return <section className="pb-panel pb-right">
    <div className="pb-bar"><h3>聚合预览</h3>
      {modes.map(([k,label])=><button key={k} aria-pressed={view===k} onClick={()=>setView(k)}>{label}</button>)}
    </div>
    <div className="pb-stage">
      <svg className="pb-board" aria-label="16×16 像素板，方向键选择格子，空格翻色" role="application" tabIndex={disabled?-1:0}
        viewBox={[-r-space,-r-space,scale+2*space,scale+2*space].join(' ')}
        onPointerDown={begin} onPointerMove={e=>{if(stroke.current)paint(e,false);}}
        onPointerUp={e=>{if(stroke.current)paint(e,false);stroke.current=null;}}
        onLostPointerCapture={()=>{stroke.current=null;}} onContextMenu={e=>e.preventDefault()} onKeyDown={key}>
        {!detail&&<path d={polyPath(atlas.proof.outline)} fill="#fffefa" stroke={ink} strokeWidth={scale*.0035}/>}
        {edit&&<Pixels model={model} show={detail} linked={linked} cell={cell}/>}
        {view==='layout'&&<g fontSize={scale*.035} fill={ink} textAnchor="middle">
          <text y={-r-space*.38}>外宽 {scale} 格</text><text y={r+space*.71}>棋盘 16 格</text>
        </g>}
        {view==='trace'&&traces.map(({projected,target},i)=>{
          const color=i?'#408e76':'#c05b0e';
          return <g key={i} stroke={color} fill={color} strokeWidth={scale*.0034}>
            <path d={polyPath(projected)} fillOpacity=".52"/>
            <circle cx={target[0]} cy={target[1]} r={scale*.01} stroke="white"/>
          </g>;
        })}
        {depth&&<>
          <Depth model={model}/>
          <path d={polyPath(atlas.proof.outline)} fill="none" stroke={ink} strokeWidth={scale*.0035}/>
          <path d={polyPath(focus.polygon)} fill="#fff6ce" stroke={ink} strokeWidth={scale*.0035}/>
          <circle cx={selected[0]} cy={selected[1]} r={scale*.02} fill="none" stroke={ink} strokeWidth={scale*.004}/>
          <text y={r+space*.7} textAnchor="middle" fill={ink} fontSize={scale*.033}>绿 1–30　黄 31–40　橙 41–55　红 56 层以上</text>
        </>}
        {!detail&&<rect x="-8" y="-8" width="16" height="16" stroke={ink} strokeWidth={scale*.0036} fill="none"/>}
      </svg>
    </div>
    <div className="pb-tools">
      {edit?<>
        <b>{detail?boardCell(cell)+' '+location([atlas.tips[cell][0],atlas.tips[cell][1]]):'显色 '+count+' / 256 格'}</b>
        {detail&&<button onClick={props.focus}>定位</button>}
        {detail&&<button aria-pressed={linked} onClick={props.toggle}>四向联动</button>}
        {!detail&&<><button onClick={()=>props.preset('motif')}>纹样</button><button onClick={()=>props.preset('checker')}>棋盘</button></>}
        <button onClick={()=>props.preset('invert')}>反色</button><button onClick={()=>props.preset('blank')}>清空</button>
        <button disabled={!props.canUndo} onClick={props.undo}>撤销</button>
      </>:depth?<>
        <b>{focus.cell<0?'边框':boardCell(focus.cell)}　{layerIndex+1}/{focus.stack.length} 层</b>
        <input type="range" min={1} max={focus.stack.length} value={layerIndex+1} aria-label="当前纸层"
          onChange={e=>props.inspect(region,Number(e.target.value)-1)}/>
        <button onClick={props.focus}>定位</button>
        <button onClick={()=>props.inspect(model.heaviest,0)}>最厚处</button>
      </>:<>
        <b>{traces[0]?location(traces[0].source)+' → '+location(traces[0].target):'点选左侧纸面'}</b>
        <button onClick={()=>props.selectTrace('big')}>大三角</button>
        {!!atlas.angle.length&&<button onClick={()=>props.selectTrace('little')}>小三角</button>}
        <button onClick={()=>props.selectTrace('tip')}>纸边</button>
      </>}
    </div>
    <p className="pb-tip">{text}</p>
    <div className="pb-metrics">
      <div><strong>{percent}%</strong>棋盘占宽</div>
      <div><strong>{(atlas.span-16)/2} 格</strong>单边留白</div>
      <div><strong>{model.displayMean.toFixed(2)} 层</strong>显色区平均</div>
      <div><strong>{model.peak} 层</strong>全纸最厚</div>
    </div>
  </section>;
}
