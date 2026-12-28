import {useState} from 'react';
import {cardViewport} from '../../tutorial/cardViews';
import type {Json,ModuleProperty} from '../../tutorial/contracts';
import {catalog,type DraftModule} from '../../tutorial/author/draft';
import {move} from '../../tutorial/author/commands';

export const enumNames:Record<string,string>={inspectLayers:'悬停查看局部纸层',openOrder:'进入调整层序',chooseAbove:'选择上方纸面',chooseBelow:'选择下方纸面',applyOrder:'应用指定上下关系',selectLayer:'在列表选择纸面',moveTop:'置顶所选纸面',closeOrder:'完成调整',selectSet:'选中指定材料面集合',openScope:'开启操作后 CP 选面',observeTop:'在主图悬停观察表层',selectTop:'点选操作后 CP 中的表层',hover:'悬停',drawn:'已画线','fixed-required':'触发固定纸面提示',fixed:'已固定纸面',solved:'已计算并进入下一步',deleted:'已删除后续步骤并返回',precrease:'预折',fold:'折叠',crease:'折痕',auxiliary:'辅助线',boundary:'边界',M:'山折',V:'谷折',A:'辅助',F:'已有折痕',line:'线段',select:'选择','edit-canvas':'折痕画布','edit-toolbar':'编辑工具栏','edit-line-tool':'绘制 · 线段','diagram-line-tool':'绘图 · 线段','diagram-main':'主图画布','main-before':'主画布 · 操作前 CP','main-after':'主画布 · 操作后 CP','diagram-toolbar':'折序工具栏','card-before':'卡片 · 操作前 CP','card-after':'卡片 · 操作后 CP','compare-before':'卡片 · 操作前 CP','compare-after':'卡片 · 操作后 CP',edit:'折痕编辑',diagram:'折序绘图',open:'转入折痕编辑',apply:'应用并返回',before:'操作前 CP',after:'操作后 CP',off:'关闭',dim:'灰色蒙版',spotlight:'聚光',none:'无动画',breathe:'呼吸',blink:'低频闪烁','marching-dash':'流动虚线',individual:'分片',union:'合并',bubble:'气泡',anchor:'目标旁',subtitle:'底部字幕',card:'固定卡片',right:'右',left:'左',top:'上',bottom:'下',click:'单击',drag:'拖动',primary:'主键',secondary:'次键',middle:'中键',any:'任意',all:'全部',sequence:'依次',keep:'保留进度',reset:'重置',arrow:'箭头',circle:'圆圈',label:'编号文字','dashed-line':'辅助虚线',valley:'谷折',mountain:'山折',direction:'方向',flip:'翻面',exact:'完全一致',contains:'包含','allow-targets':'仅指定目标',manual:'手动继续',timer:'定时继续',hybrid:'满足条件后确认',condition:'满足条件自动继续'};
const advanced=new Set(['frequency','amplitude','loops','padding','priority','maxWidth','fontSize','offset','angle','errorColor','successColor','keyboard','onError']);
function Numeric({value,p,change}:{value:Json;p:ModuleProperty;change:(v:Json)=>void}){
  const [raw,setRaw]=useState<string|null>(null);
  const invalid=typeof value!=='number'||value<(p.min??-Infinity)||value>(p.max??Infinity)||!!p.integer&&!Number.isInteger(value);
  return <div className="author-field"><label>{p.label} {p.unit}<input inputMode="decimal" aria-label={p.label} aria-invalid={invalid} value={raw??String(value)} onChange={e=>{const v=e.target.value;setRaw(v);change(v.trim()&&Number.isFinite(Number(v))?Number(v):v);}} onBlur={()=>setRaw(null)}/></label>
    {p.min!==undefined&&p.max!==undefined&&p.max<=100&&<input type="range" aria-label={p.label+'滑块'} min={p.min} max={p.max} step={p.integer?1:0.01} value={typeof value==='number'?value:p.default as number} onChange={e=>change(Number(e.target.value))}/>}
    {invalid&&<small role="alert">请输入 {p.min} 至 {p.max} 的{p.integer?'整数':'数值'}。</small>}</div>;
}
function Points({value,change}:{value:Json;change:(v:Json)=>void}){
  const points=(Array.isArray(value)?value:[]) as Json[][];
  return <div>{points.map((_,i)=><div className="author-actions" key={i}>原路径点 {i+1}<button disabled={!i} onClick={()=>{const next=points.slice();move(next,i,-1);change(next);}}>前移</button><button onClick={()=>change(points.filter((_,j)=>j!==i))}>移除点</button></div>)}</div>;
}
function GuideTiming({m,set}:{m:DraftModule;set:(key:string,value:Json)=>void}){
  const {duration,hold,gesture,color,path}=m.config;
  const stops=m.targetIds.length+(Array.isArray(path)?path.length:0);
  if(!stops)return <small>先绑定目标，再设置示范动作。</small>;
  if(stops===1)return <small>{gesture==='hover'?'引导移动到目标并停留，不提示按键。':gesture==='drag'?'还需选取起点，才能示范拖动。':'原地提示单击。选取起点后可调整移动和停留时间。'}</small>;
  if(typeof duration!=='number'||typeof hold!=='number'||duration<300||duration>20000||hold<0||hold>5000)return null;
  if(hold>=duration)return <small role="alert">终点停留必须短于每轮时长。<button type="button" onClick={()=>set('hold',Math.round(duration/5))}>设为每轮的 20%</button></small>;
  const drag=gesture==='drag',accent=/^#[0-9a-f]{6}$/i.test(String(color))?String(color):'#cc6725';
  return <div className="author-field">
    <small>{drag?'按下 → 拖动 → 松开':gesture==='hover'?'移动 → 停留':'移动 → 单击'}{stops>2&&` · 途经 ${stops-2} 点`}</small>
    <input type="range" aria-label="终点停留时间滑块" min={0} max={Math.min(5000,Math.ceil(duration)-1)} step={1} value={hold}
      style={{direction:'rtl',accentColor:accent}} onChange={e=>set('hold',Number(e.target.value))}/>
    <small>{drag?'拖动':'移动'} {Math.round(duration-hold)} ms · 停留 {Math.round(hold)} ms</small>
  </div>;
}
export function Properties({m,detectors,set}:{m:DraftModule;detectors:DraftModule[];set:(key:string,value:Json)=>void}){
  const fields=Object.entries(catalog.registry.get(m.type).properties??{}).filter(([k])=>
    m.type!=='core.paperScope'||m.config.action!=='selectSet'||k!=='minLayers').filter(([k])=>m.type!=='core.diagramResult'||(
    (m.config.checkLine||m.config.result==='drawn'||!['effect','style'].includes(k))&&
    (m.config.checkLine||!['x1','y1','x2','y2','tolerance','requireTopLayer'].includes(k))&&(m.config.checkSide||!['x','y'].includes(k))
  )).filter(([k])=>m.type!=='core.layerOrder'||(
    (k!=='face'||['chooseAbove','selectLayer','applyOrder','moveTop'].includes(String(m.config.action)))&&
    (k!=='under'||['chooseBelow','applyOrder','moveTop'].includes(String(m.config.action)))
  )).filter(([,p])=>!p.visibleWhen||m.config[p.visibleWhen.field]===p.visibleWhen.equals);
  function field([k,p]:[string,ModuleProperty]){
    const raw=Object.hasOwn(m.config,k)?m.config[k]:p.default,value=k==='viewport'&&typeof raw==='string'?cardViewport(raw):raw,change=(v:Json)=>set(k,v);
    if(m.type==='core.mouseGuide'&&k==='hold')return <div key={k}><Numeric p={p} value={value} change={change}/><GuideTiming m={m} set={set}/></div>;
    if(p.type==='number')return <Numeric key={k} p={p} value={value} change={change}/>;
    if(p.type==='points')return Array.isArray(value)&&value.length>0?<fieldset key={k}><legend>{p.label}</legend><Points value={value} change={change}/></fieldset>:null;
    if(p.type==='color')return <div className="author-color" key={k}><label>{p.label}<input aria-label={p.label} type="color" value={/^#[a-f0-9]{6}$/i.test(String(value))?String(value):String(p.default)} onChange={e=>change(e.target.value)}/></label><input aria-label={p.label+'色值'} aria-invalid={!/^#[a-f0-9]{6}$/i.test(String(value))} value={String(value)} onChange={e=>change(e.target.value)}/></div>;
    return <label key={k}>{p.label}{p.type==='boolean'?<input aria-label={p.label} type="checkbox" checked={value===true} onChange={e=>change(e.target.checked)}/>:p.reference==='detector'?<select aria-label={p.label} value={String(value)} onChange={e=>change(e.target.value)}><option value="">全部检测器</option>{!!value&&!detectors.some(d=>d.id===value)&&<option value={String(value)}>引用已失效</option>}{detectors.map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</select>:p.type==='enum'?<select aria-label={p.label} value={String(value)} onChange={e=>change(e.target.value)}>{p.options?.filter(o=>cardViewport(o)===o).map(o=><option key={o} value={o}>{enumNames[o]??o}</option>)}</select>:<textarea aria-label={p.label} rows={k==='body'?3:1} value={String(value)} onChange={e=>change(e.target.value)}/>}</label>;
  }
  return <>{fields.filter(([k])=>!advanced.has(k)).map(field)}{fields.some(([k])=>advanced.has(k))&&<details><summary>高级参数</summary>{fields.filter(([k])=>advanced.has(k)).map(field)}</details>}</>;
}
