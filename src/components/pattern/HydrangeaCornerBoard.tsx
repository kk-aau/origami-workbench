import {useState} from 'react';
import {cornerNames,cornerTurns,putCorner,sameCorners,turnCorners,type CornerChoice,type CornerDesign} from '../../app/hydrangeaCorner';
import type {CornerTarget} from '../../app/hydrangeaGardenTypes';
import AppDialog from '../AppDialog';
import {Snapshot} from './HydrangeaWorkUnits';
import {UnitThumbnail} from './HydrangeaPreview';

type Props={
  target:CornerTarget;choices:CornerChoice[];disabled:boolean;
  change:(target:CornerTarget)=>void;canUndo:boolean;canRedo:boolean;undo:()=>void;redo:()=>void;
  highlight:(cell?:[number,number])=>void;
};
export default function CornerBoard({target,choices,disabled,change,canUndo,canRedo,undo,redo,highlight}:Props){
  const [view,show]=useState(false);
  const [selected,pick]=useState<string>();
  const source=choices.find(x=>x.unit.id===selected)??choices[0];
  const active=source?.unit.id;
  return <fieldset disabled={disabled} className="hg-board hg-corners">
    <div className="hg-row"><strong>四角布局</strong><div className="hg-buttons">
      <button type="button" disabled={!canUndo} title="撤销布局修改  Ctrl+Z" onClick={undo}>撤销</button>
      <button type="button" disabled={!canRedo} title="重做  Ctrl+Y" onClick={redo}>重做</button>
    </div></div>
    <div className="hc-grid" role="group" aria-label="角花布局" onPointerLeave={()=>highlight()}>
      {target.cornerIds.flat().map((id,k)=>{
        const index=choices.findIndex(x=>x.unit.id===id),item=choices[index];
        const label=cornerNames[k]+' · '+(item?.unit.name??'待选择');
        return <button key={k} type="button" data-hc-cell={k} aria-label={label} title={label}
          onClick={()=>change(putCorner(target,k,active))} onPointerEnter={()=>highlight([Math.floor(k/2),k%2])}
          onFocus={()=>highlight([Math.floor(k/2),k%2])} onBlur={()=>highlight()}>
          {item&&<div style={{transform:'rotate('+cornerTurns[k]+'deg)'}}><UnitThumbnail doc={item.unit.cp}/></div>}
          <span>{index+1}</span>
        </button>;
      })}
    </div>
    <div className="hg-row">
      <button type="button" onClick={()=>change(turnCorners(target))}>旋转布局 90°</button>
      <button type="button" onClick={()=>change(sameCorners(active))}>四角同款</button>
    </div>
    <div className="hg-row"><strong>角花单元 · {choices.length} 款</strong>
      <button type="button" disabled={!source} onClick={()=>show(true)}>查看来源</button>
    </div>
    {view&&source&&<Snapshot unit={source.unit} close={()=>show(false)}/>}

    <small>先选单元，再点要替换的角。每一角自动转向，与相邻两角搭接。</small>
    <div role="group" aria-label="可搭接的角花" className="hc-choices">
      {choices.map(({unit,from},i)=><button type="button" key={unit.id} data-hc-choice={i+1}
        aria-label={unit.name} aria-pressed={unit.id===active} onClick={()=>pick(unit.id)}
        title={unit.name+' · '+from+' · 第 '+unit.revision+' 版'}>
        <b>{i+1}</b><UnitThumbnail doc={unit.cp}/><span>{unit.name}</span>
      </button>)}
    </div>
    <small>每角占 26 格，相邻处重叠 4 格。只列出与该搭接方式相容的单元。</small>
  </fieldset>;
}

export function CornerOverlay({design}:{design:CornerDesign}){
  return <g className="hg-seams" fill="none">
    <path strokeWidth="25" d="M150 0V300 M0 150H300"/>
    <path className="hg-links" strokeWidth="2.2" vectorEffect="non-scaling-stroke"
      d={design.shared.map(({a,b})=>'M'+a.join(' ')+'L'+b.join(' ')).join('')}/>
  </g>;
}

export function CornerDetails({design,close}:{design:CornerDesign;close:()=>void}){
  return <AppDialog title="四角搭接明细" size="medium" onClose={close} bodyClassName="hg-details">
    <p>纸边分成 48 格。每个角占 26 格，与相邻角共用 4 格，宽 25 mm。去掉四块的小纸边后，重合的同向山谷线只保留一次。</p>
    <table><thead><tr><th>位置</th><th>角花</th><th>顺时针转向</th><th>来源</th></tr></thead>
      <tbody>{design.sources.flat().map(({unit,from,number},k)=><tr key={k}>
        <td>{cornerNames[k]}</td><td>{number} · {unit.name}</td><td>{cornerTurns[k]}°</td><td>{from}</td>
      </tr>)}</tbody>
    </table>
    <small>{design.match?'整张图的纸边与山谷线均与库中「'+design.match.name+'」一致。':'当前单元库未找到纸边和山谷线完全相同的整图。'}</small>
  </AppDialog>;
}
