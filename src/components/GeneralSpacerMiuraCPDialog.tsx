import {PlotLine,PlotStrokeGroup} from './PlotStrokeGroup';
import {useRigidPreviewAxes} from './useRigidPreviewAxes';
import {useEffect,useMemo,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import {openAppDialog} from './AppDialog';
import type {Doc} from '../core/types';
import {generalSpacerMiuraPreset,validateGeneralSpacerMiuraRecipe,prepareGeneralSpacerMiuraPreview,generalSpacerMiuraSourceMatches,generalSpacerMiuraScene,type GeneralSpacerMiuraRecipe,type GeneralSpacerMiuraScene} from '../app/generalSpacerMiuraCP';
import {projectRigidQuad} from '../app/rigidQuadView';
import CPConstructionPlot from './CPConstructionPlot';
import './SemiGeneralMiuraCPDialog.css';
import './GeneralSpacerMiuraCPDialog.css';

type Model=GeneralSpacerMiuraRecipe['model'];
type Draft={model:Model;sectors:[string,string,string,string];horizontal:string[];vertical:string[];minor:string;sector:string;dh:string;dv:string;ds:string;columns:string;rows:string;major:string;offset:string};
const labels:Record<Model,string>={general:'一般非镜对称 Miura / Mars',spacer:'嫁接间隔 Miura'};
const decimal=(text:string)=>{if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim())||!Number.isFinite(Number(text)))throw Error('请填写有限数字；空值不会自动替换。');return Number(text);};
function draftFor(r:GeneralSpacerMiuraRecipe):Draft{
 const d:Draft={model:r.model,sectors:['130','60','50','120'],horizontal:[],vertical:[],minor:'-30',sector:'60',dh:'1',dv:'1',ds:'1',columns:'6',rows:'7',major:'-150',offset:'0'};
 if(r.model==='general'){d.sectors=r.sectorAnglesDeg.map(String) as Draft['sectors'];d.horizontal=r.horizontalLengthsMm.map(String);d.vertical=r.verticalLengthsMm.map(String);d.minor=String(r.minorFoldAngleDeg);}
 else{d.sector=String(r.sectorAngleDeg);d.dh=String(r.dhMm);d.dv=String(r.dvMm);d.ds=String(r.dsMm);d.columns=String(r.columns);d.rows=String(r.rows);d.major=String(r.majorFoldAngleDeg);d.offset=String(r.offset);}
 return d;
}
function recipeFor(d:Draft):GeneralSpacerMiuraRecipe{
 return validateGeneralSpacerMiuraRecipe(d.model==='general'?{model:d.model,sectorAnglesDeg:d.sectors.map(decimal),branch:'minor-first',minorFoldAngleDeg:decimal(d.minor),horizontalLengthsMm:d.horizontal.map(decimal),verticalLengthsMm:d.vertical.map(decimal)}:
  {model:d.model,sectorAngleDeg:decimal(d.sector),dhMm:decimal(d.dh),dvMm:decimal(d.dv),dsMm:decimal(d.ds),columns:decimal(d.columns),rows:decimal(d.rows),majorFoldAngleDeg:decimal(d.major),offset:decimal(d.offset)});
}
function StaticMiuraPlot({scene,current}:{scene:GeneralSpacerMiuraScene|null;current:boolean}){
 const svg=useRef<SVGSVGElement>(null),gesture=useRef<{id:number;x:number;y:number;az:number;el:number;pan:[number,number];inverse:DOMMatrix;mode:'orbit'|'pan'}|null>(null);
 const [az,setAz]=useState(-25),[el,setEl]=useState(48),[zoom,setZoom]=useState(1),[pan,setPan]=useState<[number,number]>([0,0]);
 const previewAxes=useRigidPreviewAxes(az,el);
 const drawing=useMemo(()=>scene?projectRigidQuad(previewAxes.rotateScene(scene),az,el,false,0):null,[scene,az,el,previewAxes.rotateScene]);
 useEffect(()=>{const element=svg.current;if(!element)return;const wheel=(e:WheelEvent)=>{e.preventDefault();if(!gesture.current)setZoom(z=>Math.max(.2,Math.min(16,z*Math.exp(-Math.max(-1000,Math.min(1000,e.deltaY))*.0015))));};element.addEventListener('wheel',wheel,{passive:false});return()=>element.removeEventListener('wheel',wheel);},[scene]);
 const begin=(e:ReactPointerEvent<SVGSVGElement>)=>{if(!scene||(e.button!==0&&e.button!==1))return;const inverse=e.currentTarget.getScreenCTM()?.inverse();if(!inverse)return;e.preventDefault();gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,az,el,pan:[...pan],inverse,mode:e.shiftKey||e.button===1?'pan':'orbit'};e.currentTarget.setPointerCapture(e.pointerId);};
 const finish=(e:ReactPointerEvent<SVGSVGElement>)=>{if(gesture.current?.id===e.pointerId)gesture.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);};
 const transform=`translate(${pan[0]} ${pan[1]}) translate(500 350) scale(${zoom}) translate(-500 -350)`,edgeStyles=new Map(scene?.edges.map(([a,b],i)=>[`${Math.min(a,b)}:${Math.max(a,b)}`,scene.assignments[i]])??[]);
 const line=(a:number,b:number,assignment:string,key:number)=><PlotLine key={key} x1={drawing!.points[a][0]} y1={drawing!.points[a][1]} x2={drawing!.points[b][0]} y2={drawing!.points[b][1]} className={assignment==='B'?'sgm-border':'sgm-result'} widthPixels={assignment==='B'?1.6:1.3} dash={assignment==='V'?'6 4':undefined}/>;
 return <section className="sgm-plot gsm-static" data-preview-current={current} data-static-state={scene?'verified':'unavailable'}><header><strong>静态三维构形</strong><span>{scene?'面等距与有向折角已核':'无已认证三维坐标'}</span></header>
  {scene&&drawing?<svg ref={svg} role="img" aria-label="一般与嫁接 Miura 已认证静态三维构形" viewBox="0 0 1000 700" data-surface-order={drawing.surfaceOrderReliable?'ordered':'wireframe'} onPointerDown={begin} onPointerMove={e=>{const g=gesture.current;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(g.mode==='orbit'){setAz(g.az+dx*.45);setEl(Math.max(-89,Math.min(89,g.el+dy*.35)));}else setPan([g.pan[0]+g.inverse.a*dx+g.inverse.c*dy,g.pan[1]+g.inverse.b*dx+g.inverse.d*dy]);}} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={()=>{gesture.current=null;}} onContextMenu={e=>e.preventDefault()}>
   <title>使用已核验的实际空间顶点；旋转和缩放仅改变相机。</title><PlotStrokeGroup transform={transform}>{drawing.surfaceOrderReliable?drawing.faceOrder.map(f=><g key={f} data-static-face={f}><polygon points={scene.faces[f].map(v=>drawing.points[v].join(',')).join(' ')} fill={drawing.frontFacing[f]?'#d5e2d4':'#e9dfc8'} stroke="none"/>{scene.faces[f].map((a,k)=>{const b=scene.faces[f][(k+1)%scene.faces[f].length];return line(a,b,edgeStyles.get(`${Math.min(a,b)}:${Math.max(a,b)}`)??'U',k);})}</g>):scene.edges.map(([a,b],i)=>line(a,b,scene.assignments[i],i))}</PlotStrokeGroup>
  </svg>:<div className="sgm-empty">当前 CP 未提供经核验的静态三维构形。</div>}
  <nav><button aria-label="Miura 三维缩小" onClick={()=>setZoom(z=>Math.max(.2,z/1.25))} disabled={!scene}>−</button><button aria-label="Miura 三维复位视角" onClick={()=>{setAz(-25);setEl(48);setZoom(1);setPan([0,0]);}}>复位视角</button><button aria-label="Miura 三维放大" onClick={()=>setZoom(z=>Math.min(16,z*1.25))} disabled={!scene}>＋</button><span>拖动旋转 · Shift 拖动平移 · 滚轮缩放</span></nav>
 {previewAxes.controls}</section>;
}
function SeedAngles({sectors}:{sectors:[string,string,string,string]}){
 let a:number[];try{a=sectors.map(decimal);if(a.some(n=>n<=0||n>=180))return null;}catch{return null;}
 const directions=[0,a[0],a[0]+a[1],360-a[3]],p=directions.map(d=>[72+Math.cos(d*Math.PI/180)*50,62-Math.sin(d*Math.PI/180)*50]);
 return <svg className="gsm-seed" viewBox="0 0 144 124" aria-label="有序四扇区种子角" role="img">{p.map(([x,y],i)=><g key={i}><line x1="72" y1="62" x2={x} y2={y}/><text x={72+Math.cos((directions[i]+a[i]/2)*Math.PI/180)*33} y={62-Math.sin((directions[i]+a[i]/2)*Math.PI/180)*33} textAnchor="middle" dominantBaseline="middle">α{i+1}</text></g>)}<circle cx="72" cy="62" r="3"/></svg>;
}
export default function GeneralSpacerMiuraCPDialog({initial,onAdoptCP,onClose}:{initial?:GeneralSpacerMiuraRecipe;onAdoptCP:(doc:Doc)=>boolean|Promise<boolean>;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[draft,setDraft]=useState(()=>draftFor(initial??generalSpacerMiuraPreset('general'))),[prepared,setPrepared]=useState<{key:string;doc:Doc;scene:GeneralSpacerMiuraScene|null}|null>(null),[busy,setBusy]=useState(false),[buildError,setBuildError]=useState(''),[adoptError,setAdoptError]=useState('');
 const parsed=useMemo(()=>{try{return {recipe:recipeFor(draft),error:''};}catch(e){return {recipe:null,error:(e as Error).message};}},[draft]),key=JSON.stringify(parsed.recipe??draft);
 useEffect(()=>openAppDialog(dialog.current),[]);
 useEffect(()=>{let cancelled=false;setBuildError('');setAdoptError('');if(!parsed.recipe){setBusy(false);return;}setBusy(true);const recipe=parsed.recipe,frame=requestAnimationFrame(()=>{try{const candidate=prepareGeneralSpacerMiuraPreview(recipe),doc=candidate.build(),scene=generalSpacerMiuraScene(doc);if(!cancelled){setPrepared({key,doc,scene});setBusy(false);}}catch(e){if(!cancelled){setBuildError((e as Error).message);setBusy(false);}}});return()=>{cancelled=true;cancelAnimationFrame(frame);};},[key]);
 const current=prepared?.key===key&&!parsed.error&&!buildError?prepared:null,error=parsed.error||buildError||adoptError;
 const setField=(field:'minor'|'sector'|'dh'|'dv'|'ds'|'columns'|'rows'|'major'|'offset',text:string)=>setDraft(d=>({...d,[field]:text}));
 const field=(k:'sector'|'dh'|'dv'|'ds'|'columns'|'rows'|'offset',label:string,step='any')=><label key={k}><span>{label}</span><input type="number" step={step} aria-label={label} value={draft[k]} onChange={e=>setField(k,e.target.value)}/></label>;
 const angle=(i:0|1,text:string)=>setDraft(d=>{const sectors=[...d.sectors] as Draft['sectors'];sectors[i]=text;try{sectors[i+2]=String(180-decimal(text));}catch{sectors[i+2]='';}return {...d,sectors};});
 const lengthEditor=(axis:'horizontal'|'vertical',title:string)=><section className="gsm-lengths"><header><strong>{title}</strong><span>{draft[axis].length} 段</span></header><div className="gsm-length-list" aria-label={title+'列表'}>{draft[axis].map((text,i)=><label key={i}><span>{i+1}</span><input type="number" step="any" aria-label={`${title}第 ${i+1} 段 / mm`} value={text} onChange={e=>setDraft(d=>({...d,[axis]:d[axis].map((v,j)=>i===j?e.target.value:v)}))}/><button aria-label={`删除${title}第 ${i+1} 段`} disabled={draft[axis].length<=1} onClick={()=>setDraft(d=>({...d,[axis]:d[axis].filter((_,j)=>j!==i)}))}>×</button></label>)}</div><button aria-label={`增加${title}段`} onClick={()=>setDraft(d=>({...d,[axis]:[...d[axis],d[axis].at(-1)??'1']}))}>＋ 增加一段</button></section>;
 const fold=draft.model==='general'?'minor':'major',foldLabel=draft.model==='general'?'当前小折角 / °':'当前大折角 / °',foldNumber=Number(draft[fold]);
 return <dialog ref={dialog} className="sgm-dialog gsm-dialog ui-dialog" aria-label="一般与嫁接 Miura CP 构造" data-model={draft.model} onCancel={e=>{e.preventDefault();onClose();}}><header><div><span>ORIGINAL MIURA TO PAPER</span><h2>一般与嫁接 Miura CP</h2></div><button aria-label="关闭一般与嫁接 Miura 构造" onClick={onClose}>×</button></header>
  <div className="sgm-workspace gsm-workspace"><aside><label className="sgm-mode"><span>构造方式</span><select aria-label="一般与嫁接 Miura 构造方式" value={draft.model} onChange={e=>setDraft(draftFor(generalSpacerMiuraPreset(e.target.value as Model)))}>{Object.entries(labels).map(([model,label])=><option key={model} value={model}>{label}</option>)}</select></label>
   {draft.model==='general'?<><div className="gsm-angles"><div className="gsm-angle-inputs">{([0,1] as const).map(i=><label key={i}><span>独立扇区 α{i+1} / °</span><input type="number" step="any" aria-label={`独立扇区 α${i+1} / °`} value={draft.sectors[i]} onChange={e=>angle(i,e.target.value)}/><input aria-label={`独立扇区 α${i+1} 滑动调整`} type="range" min="1" max="179" step="1" value={Number.isFinite(Number(draft.sectors[i]))?Number(draft.sectors[i]):90} onChange={e=>angle(i,e.target.value)}/></label>)}</div><SeedAngles sectors={draft.sectors}/></div><div className="gsm-complements"><span>α₃ = 180° − α₁ <b>{draft.sectors[2]||'—'}°</b></span><span>α₄ = 180° − α₂ <b>{draft.sectors[3]||'—'}°</b></span></div><div className="gsm-length-grid">{lengthEditor('horizontal','横向边长')}{lengthEditor('vertical','纵向边长')}</div><p className="gsm-note">两个互补角随独立角联动；每段长度均可分别调整。</p></>:
    <><div className="sgm-fields gsm-fields">{field('sector','间隔扇区 α / °')}{field('offset','间隔偏移 offset','1')}{field('dh','横向段长 dh / mm')}{field('dv','斜向段长 dv / mm')}{field('ds','间隔段长 ds / mm')}{field('columns','横向列数','1')}{field('rows','纵向行数','1')}</div><p className="gsm-note">偏移保留输入整数；三种原边长分别作用于横向、斜向和间隔行。</p></>}
   <label className="gsm-fold"><span>{foldLabel}<small>有向原折角</small></span><input aria-label={foldLabel} type="number" step="any" value={draft[fold]} onChange={e=>setField(fold,e.target.value)}/><input aria-label="Miura 当前折角滑动调整" type="range" min="-179" max="179" step="1" value={Number.isFinite(foldNumber)?foldNumber:0} onChange={e=>setField(fold,e.target.value)}/></label>
   <button className="sgm-restore" onClick={()=>setDraft(draftFor(generalSpacerMiuraPreset(draft.model)))}>恢复原版示例</button><p className="gsm-note">紫色种子角 · 青色构造折痕 · 黑色纸边</p>
  </aside><main data-preview-current={!!current} data-source-key={current?.key??''}><div className="sgm-plots paired gsm-plots">{prepared?<CPConstructionPlot key={'cp-'+draft.model} doc={prepared.doc} label="Miura 生成 CP 纸面"/>:<div className="sgm-empty">等待有效原参数…</div>}<StaticMiuraPlot key={'space-'+draft.model} scene={prepared?.scene??null} current={!!current}/></div>
   <div className="sgm-state" data-state={current?'ready':error?'error':'checking'} role={error?'alert':'status'}>{error||(current?`有限纸面已核验 · ${current.doc.segments.length} 条原边 · ${current.scene?.faces.length??0} 个空间面`:'正在构造并检查当前纸面…')}{!current&&prepared?'；显示上一次有效结果，当前参数不能采用。':''}{current&&!current.scene?'；静态三维未通过核验，CP 可采用。':''}</div><p className="gsm-note">采用保留原毫米坐标、山谷和目标折角。三维为当前静态构形；连续运动、碰撞与平折层序未认证。</p>
  </main></div><footer><span>{labels[draft.model]} · 采用后可再次修改源参数</span><button onClick={onClose}>取消</button><button className="primary" disabled={!current||busy} onClick={async ()=>{if(!current)return;try{setAdoptError('');const copy=structuredClone(current.doc);if(!generalSpacerMiuraSourceMatches(copy))throw Error('当前图与原参数不一致，请重新构造。');if(await onAdoptCP(copy))onClose();}catch(e){setAdoptError((e as Error).message);}}}>采用 Miura CP →</button></footer>
 </dialog>;
}
