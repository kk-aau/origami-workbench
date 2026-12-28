import {useRef,useState,type PointerEvent} from 'react';
import type {HydrangeaWorkUnit} from '../../app/hydrangeaLibrary';
import {Snapshot} from './HydrangeaWorkUnits';
import type {Point} from '../../core/types';
import {gardenPresets,resizeGarden,sameGarden,type GardenDesign} from '../../app/hydrangeaGarden';
import {gardenCellLabel,gardenSpacingLabels,type GardenTarget} from '../../app/hydrangeaGardenTypes';

type Cell=[number,number];
type BoardProps={
  target:GardenTarget;design?:GardenDesign;disabled:boolean;
  change:(target:GardenTarget)=>void;canUndo:boolean;canRedo:boolean;undo:()=>void;redo:()=>void;
  highlight:(cell?:Cell)=>void;
};
function Flower({n}:{n:number}){
  return <svg className="hg-flower" viewBox="-20 -20 40 40" aria-hidden="true">
    {n===0?<path d="M-11 0H11M0-11V11" strokeDasharray="2 2"/>:
      [0,90,180,270].map(angle=><g key={angle} transform={'rotate('+angle+')'}>
        <path d={n===1?'M0 0V-16H16V0Z':'M0 0L0-11 6-17 15-14 17-6 11 0Z'}/>
        {n>=3&&<path d="M2-5L6-12 12-12 12-6 5-2"/>}
        {n>=5&&<path d="M1-4L5-9 9-9 9-5 4-1"/>}
      </g>)}
  </svg>;
}
function Stepper({name,value,apply}:{name:string;value:number;apply:(n:number)=>void}){
  return <div className="hg-step">
    <span>{name}</span>
    <button type="button" aria-label={'减少'+name} disabled={value<=1} onClick={()=>apply(value-1)}>−</button>
    <output aria-label={name}>{value}</output>
    <button type="button" aria-label={'增加'+name} onClick={()=>apply(value+1)}>＋</button>
  </div>;
}
function setCell(target:GardenTarget,r:number,c:number,n:number){
  if(target.rings[r]?.[c]===n)return target;
  const rings=target.rings.slice();rings[r]=rings[r].slice();rings[r][c]=n;
  return {...target,rings};
}

export function GardenBoard({target,design,disabled,change,canUndo,canRedo,undo,redo,highlight}:BoardProps){
  const {rings,gapX,gapY}=target,rows=rings.length,cols=rings[0].length;
  const basic=rings[0][0]===1;
  const [brush,select]=useState(3);
  const [snapshot,show]=useState<HydrangeaWorkUnit>();
  const [draft,preview]=useState<GardenTarget>();
  const drag=useRef<{id:number;n:number;current:GardenTarget}|null>(null);
  function paint(e:PointerEvent<HTMLDivElement>){
    const stroke=drag.current;
    if(stroke?.id!==e.pointerId)return;
    const el=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-hg-cell]');
    if(!el||!e.currentTarget.contains(el))return;
    const r=Number(el.dataset.row),c=Number(el.dataset.col);
    stroke.current=setCell(stroke.current,r,c,stroke.n);
    preview(stroke.current);
  }
  function finish(e:PointerEvent<HTMLDivElement>,commit:boolean){
    if(drag.current?.id!==e.pointerId)return;
    const next=drag.current.current;
    preview(undefined);drag.current=null;
    if(commit)change(next);
  }
  const fill=(n:number)=>change({...target,rings:rings.map(row=>row.map(()=>n))});
  const resize=(r:number,c:number)=>change(resizeGarden(target,r,c,basic?1:brush));
  const preset=gardenPresets.find(p=>sameGarden(p.target,target));
  return <fieldset disabled={disabled} className="hg-board">
    <div className="hg-row"><strong>目标花型</strong><div className="hg-buttons">
      <button type="button" disabled={!canUndo} title="撤销布局修改  Ctrl+Z" onClick={undo}>撤销</button>
      <button type="button" disabled={!canRedo} title="重做  Ctrl+Y" onClick={redo}>重做</button>
    </div></div>
    <select aria-label="花型预设" value={preset?.name??''} onChange={e=>{
      const next=gardenPresets.find(p=>p.name===e.target.value);if(next)change(next.target);
    }}>
      {!preset&&<option value="">自定义布局</option>}
      {gardenPresets.map(p=><option key={p.name} value={p.name}>{p.name}　{p.target.rings.length} × {p.target.rings[0].length}</option>)}
    </select>
    <div className="hg-pair">
      <Stepper name="行" value={rows} apply={n=>resize(n,cols)}/>
      <Stepper name="列" value={cols} apply={n=>resize(rows,n)}/>
    </div>
    <div className="hg-grid-window">
      <div className="hg-grid" aria-label="花位布局" role="group" data-basic={basic||undefined}
        style={{gridTemplateColumns:'repeat('+cols+',minmax(32px,1fr))',
          width:'min(100%, '+(cols*80)+'px, calc(var(--hg-span) * '+cols/rows+'))'}}
        onPointerDown={e=>{
          if(basic||disabled||e.button!==0||drag.current||!(e.target as Element).closest('[data-hg-cell]'))return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current={id:e.pointerId,n:brush,current:target};paint(e);
        }}
        onPointerMove={paint} onPointerUp={e=>finish(e,true)} onPointerCancel={e=>finish(e,false)}
        onLostPointerCapture={e=>finish(e,false)} onPointerLeave={()=>highlight()}>
        {(draft??target).rings.map((row,r)=>row.map((n,c)=>{
          const label='第 '+(r+1)+' 行第 '+(c+1)+' 列 · '+gardenCellLabel(n);
          return <button type="button" key={r+'-'+c} aria-label={label} title={label}
            data-hg-cell={n} data-row={r} data-col={c} aria-disabled={basic}
            onPointerEnter={()=>highlight([r,c])} onFocus={()=>highlight([r,c])} onBlur={()=>highlight()}
            onClick={e=>{if(!basic&&e.detail===0)change(setCell(target,r,c,brush));}}>
            <Flower n={n}/><span>{n===0?'空':n===1?'C':n}</span>
          </button>;
        }))}
      </div>
    </div>
    <div className="hg-row"><strong>单元</strong>
      <select aria-label="单元类型" value={basic?'basic':'recursive'} onChange={e=>fill(e.target.value==='basic'?1:brush||2)}>
        <option value="recursive">递归紫阳花</option><option value="basic">方瓣 C</option>
      </select>
    </div>
    {basic?<small>方瓣 C 使用四线连接，整阵同款。切换为递归紫阳花后可逐格选择圈数。</small>:<>
      <div className="hg-brush" role="group" aria-label="圈数画笔">
        {[2,3,4,5,6,7,8,9,10,0].map(n=><button type="button" key={n} aria-label={'画笔 · '+gardenCellLabel(n)}
          aria-pressed={brush===n} onClick={()=>select(n)}>{n||'留白'}</button>)}
      </div>
      <div className="hg-row"><small>选圈数后点按或拖过花位</small>
        <button type="button" onClick={()=>fill(brush)}>铺满</button></div>
      {(!brush||rings.some(row=>row.includes(0)))&&<small>留白格只保留连接褶，平折后仍有分区线。</small>}
    </>}
    <div className="hg-pair">
      {(['gapX','gapY'] as const).map((axis,i)=><label key={axis}>{i?'纵向':'横向'}间距
        <select aria-label={i?'纵向间距':'横向间距'} disabled={i?rows<2:cols<2}
          value={i?gapY:gapX} onChange={e=>change({...target,[axis]:Number(e.target.value)})}>
          {gardenSpacingLabels.map((s,k)=><option key={s} value={k}>{s}</option>)}
        </select></label>)}
    </div>
    {design&&<div className="hg-sources">
      <div className="hg-row"><strong>单元来源</strong><small>{design.flowers} 朵</small></div>
      {design.sources.map(({unit,rings:n,count,from})=><button type="button" key={n} className="hg-source"
        title={unit.name+' · '+from+' · 第 '+unit.revision+' 版'} aria-label={'查看来源 · '+unit.name} onClick={()=>show(unit)}>
        <span>{gardenCellLabel(n)} × {count}</span><small>{from}　›</small>
      </button>)}
      {snapshot&&<Snapshot unit={snapshot} close={()=>show(undefined)}/>}

    </div>}
  </fieldset>;
}

export function GardenSeams({design}:{design:GardenDesign}){
  return <g className="hg-seams" fill="none">
    {design.seams.map(({r,c,vertical,gap},i)=>{
      const [x,y]=design.centers[r][c],w=gap*20;
      const d=vertical?'M'+(x-60)+' '+(y+60+w/2)+'h120':'M'+(x+60+w/2)+' '+(y-60)+'v120';
      return <path key={i} d={d} strokeWidth={w||3} strokeDasharray={w?undefined:'4 3'}/>;
    })}
    <path className="hg-links" strokeWidth="2.4" vectorEffect="non-scaling-stroke"
      d={design.bridges.map(({a,b})=>'M'+a.join(' ')+'L'+b.join(' ')).join('')}/>
  </g>;
}
export function GardenMarkers({centers,labels,focus,show,project}:{centers:Point[][];labels:(number|string)[][];focus?:Cell;show:boolean;project?:(p:Point)=>Point}){
  const radius=project?7:13;
  return <g className="hg-marks" pointerEvents="none">
    {centers.map((row,r)=>row.map((p,c)=>{
      const selected=focus?.[0]===r&&focus[1]===c;
      if(!selected&&!show)return null;
      const [x,y]=project?project(p):p;
      const n=labels[r][c];
      return <g key={r+'-'+c} data-highlight={selected||undefined} data-hg-mark={n} transform={'translate('+x+' '+y+')'}>
        <circle r={radius} vectorEffect="non-scaling-stroke"/>
        <text textAnchor="middle" dy=".35em" fontSize={radius*1.14}>{n}</text>
      </g>;
    }))}
  </g>;
}
