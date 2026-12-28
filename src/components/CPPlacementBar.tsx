import {useState} from 'react';
import type {Point} from '../core/types';
import type {CPPlacement,PlacementSource} from '../app/cpPlacement';
import {stageSize} from '../app/cpStage';
import type {Alignment} from './CPStageOverlay';
import './CPPlacementBar.css';

interface Props {
  source:PlacementSource;
  pose:CPPlacement;
  gridStep?:number;
  fixed:boolean;
  selected:boolean;
  alignment?:Alignment;
  busy:boolean;
  error?:string;
  repeat:boolean;
  overwrite:boolean;
  update:(patch:Partial<CPPlacement>)=>void;
  change:(patch:Partial<{repeat:boolean;overwrite:boolean}>)=>void;
  fit:()=>void;
  togglePin:()=>void;
  align:()=>void;
  back:()=>void;
  move:(p:Point)=>void;
  confirm:()=>void;
  open:()=>void;
  cancel:()=>void;
}
const short=(n:number)=>Number(n.toPrecision(9)).toString();
function Value({label,amount,suffix,disabled,positive,onChange}:{label:string;amount:number;suffix:string;disabled?:boolean;positive?:boolean;onChange:(n:number)=>void}){
  const [text,edit]=useState<string>();
  const valid=(s:string)=>s.trim()!==''&&Number.isFinite(Number(s))&&(!positive||Number(s)>0);
  return <label className="cpi-value">{label}
    <input type="number" step="any" disabled={disabled} aria-label={label} value={text??short(amount)}
      aria-invalid={text!==undefined&&!valid(text)}
      onFocus={e=>e.currentTarget.select()}
      onChange={e=>{const s=e.target.value;edit(s);if(valid(s))onChange(Number(s));}}
      onBlur={()=>edit(undefined)} onKeyDown={e=>{
        if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}
      }}/>{suffix}
  </label>;
}

const sizeText=(n:number)=>String(Number(n.toFixed(3)));
export default function CPPlacementBar(p:Props){
  const {source,pose,update,alignment:f}=p;
  const [extra,show]=useState(false);
  const {width,height}=stageSize(source,pose.scale),{side}=stageSize(source);
  const values=sizeText(width)+' × '+sizeText(height)+' mm　'+sizeText(pose.scale*100)+'%　'+sizeText(pose.rotation)+'°';
  const hint=f?(!f.a?'1 / 4　点预放模型上的起点 A':!f.b?'2 / 4　点预放模型上的方向点 B':
    !f.to?'3 / 4　点底图上 A 对应的位置':'4 / 4　点底图上 B 对应的位置，完成后可继续微调'):
    (p.fixed?'橙色点已固定 · 拖其他点缩放 · 双击固定点解锁':'左拖框上节点缩放 · 双击节点固定')+
    ' · 中键拖节点移动并吸附 · 拖圆柄旋转';
  return <section className="cpi-bar" aria-label="模型预放" onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();p.cancel();}
  }}>
    <div className="cpi-controls">
      <button type="button" className="cpi-source" title={'换模型 · '+source.doc.name} onClick={p.open}>{source.doc.name}</button>
      {!f&&<>
        {p.gridStep&&side>0&&<button type="button" title={'把模型长边缩放到当前一格 '+sizeText(p.gridStep)+' mm'}
          onClick={()=>update({scale:p.gridStep!/side})}>一格</button>}
        <button type="button" title="恢复来源尺寸" onClick={()=>update({scale:1})}>原尺寸</button>
        <button type="button" title="顺时针 90°（R），Shift + R 逆时针" onClick={()=>update({rotation:(pose.rotation+90)%360})}>+90°</button>
        <button type="button" aria-pressed={pose.swap} title="互换副本的山折与谷折（V）" onClick={()=>update({swap:!pose.swap})}>山谷互换</button>
        <button type="button" className="cpi-pin" data-fixed={p.fixed||undefined} disabled={!p.selected&&!p.fixed}
          onClick={p.togglePin}>{p.fixed?'解除固定':'固定节点'}</button>
      </>}
      <button type="button" aria-pressed={!!f} title="在模型和底图各选两点，自动计算比例与角度"
        onClick={p.align}>{f?'取消对齐':'两点对齐'}</button>
      {f?<button type="button" onClick={p.back}>上一步</button>:<>
        <label><input type="checkbox" checked={p.repeat} aria-label="连续放置" onChange={e=>p.change({repeat:e.target.checked})}/>连续放置</label>
        <button type="button" aria-expanded={extra} onClick={()=>show(!extra)}>放置选项</button>
      </>}
      <div className="cpi-actions">
        <button type="button" className="primary" onClick={p.confirm} disabled={p.busy||!!f} title="确认写入 CP（Enter）">确认插入</button>
        <button type="button" onClick={p.cancel} title="丢弃预放，右键或 Esc 取消">取消</button>
      </div>
    </div>
    {extra&&!f&&<div className="cpi-controls cpi-extra">
      <Value label="缩放" suffix="%" positive amount={pose.scale*100} onChange={n=>update({scale:n/100})}/>
      <Value label="旋转" suffix="°" amount={pose.rotation} onChange={n=>update({rotation:n})}/>
      <Value label="目标 X" amount={pose.at[0]} suffix="mm" onChange={v=>p.move([v,pose.at[1]])}/>
      <Value label="目标 Y" amount={pose.at[1]} suffix="mm" onChange={v=>p.move([pose.at[0],v])}/>
      <button type="button" title="让整个模型重新出现在当前画布中" onClick={p.fit}>重新适配</button>
      <label>来源纸边
        <select aria-label="来源纸边" value={pose.boundary} onChange={e=>update({boundary:e.target.value as CPPlacement['boundary']})}>
          <option value="omit">忽略</option><option value="auxiliary">转辅助线</option><option value="keep">保留纸边</option>
        </select>
      </label>
      <label><input type="checkbox" checked={pose.includeAuxiliary} onChange={e=>update({includeAuxiliary:e.target.checked})}/>带辅助线和圆</label>
      <label><input type="checkbox" checked={p.overwrite} onChange={e=>p.change({overwrite:e.target.checked})}/>覆盖重合折痕</label>
      <small>Ctrl + 滚轮缩放 · Shift + 滚轮旋转 · 方向键微移 · Enter 确认</small>
    </div>}
    <div className="cpi-hint">
      <span title={p.error||hint} role={p.error?'alert':'status'}>{p.error||hint}</span>
      <output data-cp-size="" title={values}>{values}</output>
    </div>
  </section>;
}
