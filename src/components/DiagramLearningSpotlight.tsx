import {useEffect,useId,useLayoutEffect,useRef,useState,type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {learningMaskRegions} from '../app/learningMaskRegions';
import type {DiagramProject} from '../app/diagramProject';
import {learningBottomFace,learningFixedCPFace,learningDrawPoints,type LearningObservation,type LearningTask} from '../app/diagramLearning';
import {findLearningControl,legacyCPCard} from '../app/learningDesignDom';
import {remainingStroke} from '../tutorial/strokeHints';
import {StrokeTarget} from './TutorialOverlayItems';
import {useStrokeFeedback} from './useStrokeFeedback';
import './DiagramLearningSpotlight.css';

type Box={x:number;y:number;width:number;height:number};
type Guide={key:string;label:string;box:Box;input?:Box;point?:[number,number];context?:Box;future?:[number,number];chosen?:[number,number]};
export const LEARNING_TARGETS:Record<string,string>={line:'[data-teach="line"]',fixed:'[data-teach="fixed"]',next:'[data-teach="next"]',symbols:'[aria-label="放置谷折箭头符号"]',title:'#diagram-step-title',description:'#diagram-step-description',layers:'[data-diagram-layer-stack]',flip:'[data-teach="flip"]','cp-before':'[data-teach="cp-before"]','cp-after':'[data-teach="cp-after"]'};
const visible=(node:Element)=>!!node.getClientRects().length;
const box=(node:Element,pad=6):Box=>{const r=node.getBoundingClientRect();return {x:r.x-pad,y:r.y-pad,width:r.width+2*pad,height:r.height+2*pad};};
const screen=(node:SVGGraphicsElement,p:readonly number[]):[number,number]|undefined=>{const m=node.getScreenCTM();if(!m)return;const q=new DOMPoint(p[0],p[1]).matrixTransform(m);return [q.x,q.y];};
const pointGuide=(key:string,label:string,p:[number,number],context:Element):Guide=>({key,label,point:p,box:{x:p[0]-25,y:p[1]-25,width:50,height:50},context:box(context,0)});

/** Highlighted controls receive real clicks; the shaded area blocks pointer input. */
export default function DiagramLearningSpotlight({host,project,observation,lessonId,task,ready,enabled,compact=false,onStage,onAvoid}:{host:RefObject<HTMLDivElement|null>;project:DiagramProject;observation:LearningObservation;lessonId:string;task:LearningTask;ready:boolean;enabled:boolean;compact?:boolean;onStage:(text:string)=>void;onAvoid:(box:Box)=>void}){
 const [guide,setGuide]=useState<Guide|null>(null),[card,setCard]=useState<Box|null>(null),id=useId().replace(/:/g,'');
 const latest=useRef({project,observation,task,ready,lessonId});latest.current={project,observation,task,ready,lessonId};
 useEffect(()=>{
  if(!enabled||ready||task.question){setGuide(null);onStage('');return;}
  let frame=0,disposed=false,revealed='';
  const measure=()=>{
   frame=0;if(disposed)return;const root=host.current,editor=root?.querySelector('[data-learning-editor]');if(!root||!editor)return;
   const {project:p,observation:o,task:t,ready:done,lessonId:l}=latest.current,s=p.steps.find(s=>s.id===p.activeStepId)!;
   const find=(selector:string)=>Array.from(editor.querySelectorAll<HTMLElement>(selector)).find(visible);
   const elementGuide=(key:string,label:string,el:Element|undefined):Guide|null=>{
    if(!el)return null;
    const r=el.getBoundingClientRect(),shelf=el.closest('.diagram-context-shelf')?.getBoundingClientRect();
    if((r.bottom>innerHeight-15||r.top<55||r.left<0||r.right>innerWidth||shelf&&(r.top<shelf.top||r.bottom>shelf.bottom))&&revealed!==key){revealed=key;el.scrollIntoView({block:'nearest',inline:'nearest'});}
    return {key,label,box:box(el),input:box(el,0)};
   };
   const panel=(name:string)=>find('.tablet-panel-bar')?Array.from(editor.querySelectorAll(' .tablet-panel-bar button')).find(n=>n.textContent?.trim()===name&&visible(n)):undefined;
   const projectMenu=()=>elementGuide('project-menu','先展开“工程操作”。',find('.diagram-toolbar-end .header-menu-trigger[aria-expanded="false"]'));
   const anchor=(target:string,label:string)=>{
    const el=find(LEARNING_TARGETS[target]??'[data-no-learning-target]');if(el)return elementGuide(target,label,el);
    if(target==='symbols'){
     const toggle=find('.diagram-symbol-dock button[aria-label="折纸符号"][aria-expanded="false"]');
     if(toggle)return elementGuide('expand-symbols','展开“折纸符号”',toggle);
     const category=find('select[aria-label="折纸符号分类"]') as HTMLSelectElement|undefined;
     if(category&&category.value!=='折叠动作')return elementGuide('fold-symbol-category','选择“折叠动作”分类',category);
     const search=find('.diagram-symbol-dock input[type="search"]') as HTMLInputElement|undefined;
     if(search?.value)return elementGuide('clear-symbol-search','清空符号搜索，显示谷折箭头',search);
    }
    const name=target==='symbols'?'符号':['layers','fixed','line'].includes(target)?'绘图工具':target.startsWith('cp-')?'CP':'';
    if(['绘图工具','符号'].includes(name)&&!panel(name)){
     const drawer=find('.diagram-tools-drawer-rail button[aria-expanded="false"]');
     if(drawer)return elementGuide('open-drawing-drawer','点击左侧箭头，展开绘图工具。',drawer);
    }
    return elementGuide('panel-'+name,'先展开“'+name+'”面板',panel(name));
   };
   const openCP=()=>o.cpPanelOpen?null:elementGuide('cp-open','展开前后 CP 面板',find('[data-teach="cp-open"]')??panel('CP'));
   let next:Guide|null=null;
   if(t.design){
    const g=t.design.guide;
    if(g.kind==='none'){onStage(t.goal);setGuide(null);return;}
    if(g.kind==='control'){
     const el=findLearningControl(editor,g.control);
     if(el instanceof HTMLButtonElement&&el.disabled||el?.matches('input,textarea,select')&&document.activeElement===el){onStage(el instanceof HTMLButtonElement?'正在处理，请等待。':t.goal);setGuide(null);return;}
     const card=legacyCPCard(g.control);
     next=card?openCP()??anchor(card,card==='cp-before'?'点击操作前 CP 卡片':'点击操作后 CP 卡片'):elementGuide('design-control',t.goal,el);
     if(!next&&g.control.kind==='teach'&&g.control.value==='basic-info')next=projectMenu();
    }else if(g.kind==='point'||g.kind==='line'){
     if(g.tool!=='select'&&o.tool!==g.tool&&LEARNING_TARGETS[g.tool])next=anchor(g.tool,'先选择对应工具，再按指引操作');
     else{const svg=find('svg[data-diagram-model]') as unknown as SVGSVGElement|undefined,scene=svg?.querySelector<SVGGElement>('[data-diagram-viewport-scene]');
      if(svg&&scene){
       const pending=svg.dataset.teachLineStart?.split(',').map(Number),points=g.kind==='line'?g.points:[g.point],end=g.kind==='line'&&pending?.length===2&&Math.hypot(pending[0]-points[0][0],pending[1]-points[0][1])<=4;
       const q=screen(scene,points[end?1:0]);if(q){next=pointGuide('design-'+(g.kind==='line'?(end?'line-end':'line-start'):'point'),g.kind==='line'?(end?'② 点击终点':pending?'起点不符，请按 Esc 后重新点击 ①':'① 点击起点'):t.goal,q,svg);if(g.kind==='line'&&!end)next.future=screen(scene,points[1]);if(end&&pending)next.chosen=screen(scene,pending);}
      }
     }
    }else if(g.kind==='cp-face'){
     next=openCP();
     if(!next){
      const face=find(`[data-teach="cp-${g.phase}"] [data-cp-face="${g.face}"]`) as unknown as SVGGElement|undefined;
      if(face){const q=screen(face,[Number(face.dataset.teachCpX),Number(face.dataset.teachCpY)]);if(q)next=pointGuide('cp-design-face',t.goal,q,face.closest('svg')!);}
     }
    }
   }else if(l==='cp'&&t.id==='compare'){
    next=openCP()??anchor('cp-after','点击操作后 CP 的纸面内部');
   }else if((l==='fold'&&t.id==='line')||(l==='layers'&&t.id==='scoped-line')){
    if(o.tool!=='line')next=anchor('line','先选择“线段”');
    else{
     const svg=find('svg[data-diagram-model]') as unknown as SVGSVGElement|undefined,scene=svg?.querySelector<SVGGElement>('[data-diagram-viewport-scene]');
     if(svg&&scene){
      const shown=learningDrawPoints(p,l),a=screen(scene,shown[0]),b=screen(scene,shown[1]),pending=svg.dataset.teachLineStart?.split(',').map(Number);
      const validStart=pending?.length===2&&Math.hypot(pending[0]-shown[0][0],pending[1]-shown[0][1])<7;
      if(a&&b){next=pointGuide(t.id+(validStart?'-end':'-start'),validStart?'② 点击终点，完成折痕':pending?'起点不对：按 Esc，再点击 ① 起点':'① 点击折痕起点',validStart?b:a,svg);if(validStart)next.chosen=screen(scene,pending!);else next.future=b;}
     }
    }
   }else if(l==='fold'&&t.id==='fixed'||l==='fixed'&&t.id==='anchor'){
    const face=learningFixedCPFace(p),chosen=o.cpSelection?.stateId===s.afterId&&o.cpSelection.kind==='face'&&o.cpSelection.index===face;
    if(chosen){
     // This is the action on the selected CP face, not the drawing panel or orientation lock.
     const button=find('button[data-teach="fix-cp-face"]'),styles=panel('样式');
     if(button&&!button.matches(':disabled')){
      next=elementGuide('cp-fix-confirm','点击“固定纸面”，让右上三角形保持原位。',button);
     }else if(!button&&styles&&styles.getAttribute('aria-pressed')!=='true'){
      next=elementGuide('cp-open-styles','打开“样式”，找到“固定纸面”。',styles);
     }else{
      onStage('当前无法固定纸面。请确认操作后 CP 的右上三角形已选中，等待计算完成。');
      setGuide(null);return;
     }
    }
    else{
     next=openCP();
     if(!next){
      const region=find('[data-teach="cp-after"]'),faceNode=region?.querySelector<SVGGElement>(`[data-cp-face="${face}"]`);
      if(faceNode&&visible(faceNode)){const x=Number(faceNode.dataset.teachCpX),y=Number(faceNode.dataset.teachCpY),point=screen(faceNode,[x,y]);if(point)next=pointGuide('cp-face-'+face,`在右侧折痕图中，点击右上三角形内的圆点。`,point,faceNode.closest('svg')!);}
      else next=anchor('cp-after','展开操作后 CP 面板，选择右上侧纸面');
     }
    }
   }else if(l==='layers'&&t.id==='scope'){
    const face=learningBottomFace(p),settings=s.foldLink;
    if(o.selectedLineCount)next=anchor('layers','先按 Esc 取消折线选择，再设置之后画线的纸层');
    else if(settings?.layers!=='selected'){
     const button=Array.from(editor.querySelectorAll('.diagram-layer-scope-actions button')).find(b=>visible(b)&&b.textContent?.trim()==='逐层选择');
     next=elementGuide('future-layer-select','点击“逐层选择”，设置后续画线范围',button)??anchor('layers','先展开纸层面板');
    }else{
     const other=settings.selectedFaces.find(f=>f!==face),target=other??face;
     next=elementGuide('future-layer-'+target,other===undefined?`仅勾选下层 F${face+1}`:`先取消勾选 F${other+1}` ,find(`[aria-label="参与折叠纸面 F${target+1}"]`))??anchor('layers','展开纸层面板，勾选指定纸面');
    }
   }else if(l==='symbols'&&t.id==='symbol'&&o.tool==='symbol'){
    const svg=find('svg[data-diagram-model]'),scene=svg?.querySelector<SVGGElement>('[data-diagram-viewport-scene]');
    if(svg&&scene){const point=screen(scene,[110,60]);if(point)next=pointGuide('place-fold-arrow','点击这里，放置谷折箭头',point,svg);}
   }else{
    const el=find(LEARNING_TARGETS[t.target]??'[data-no-learning-target]');
    if(el&&(el.matches('input,textarea,select')&&document.activeElement===el||el instanceof HTMLButtonElement&&el.disabled)){onStage(el.matches('input,textarea,select')?'在当前输入框中完成内容。':'正在处理，请等待。');setGuide(null);return;}
    next=anchor(t.target,l==='fold'&&t.id==='next'?'点击“下一步”，把左下三角形折到右上方。':'点击这里：'+t.title);
   }
   if(next?.point&&next.context){const [x,y]=next.point,b=next.context;
    if(x<Math.max(0,b.x)+4||x>Math.min(innerWidth,b.x+b.width)-4||y<Math.max(55,b.y)+4||y>Math.min(innerHeight,b.y+b.height)-4){
     const cp=next.key.startsWith('cp-'),button=Array.from(editor.querySelectorAll('button')).find(node=>visible(node)&&node.textContent?.trim()===(cp?'适配 CP':'适应'));
     next=elementGuide('fit-'+next.key,'目标点在画面外，先适配视图',button);
    }
   }
   if(!next){onStage('当前操作区域尚未显示，请展开对应面板；缩放或滚动画面后指引会跟随。');setGuide(null);return;}
   if(!done&&!t.question)onAvoid(next.box);
   onStage(next.label);setGuide(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
   const cardNode=root.querySelector('.diagram-learning-card');if(cardNode){const b=box(cardNode,0);setCard(old=>JSON.stringify(old)===JSON.stringify(b)?old:b);}
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
  const editor=host.current?.querySelector('[data-learning-editor]'),observer=new MutationObserver(schedule),resize=new ResizeObserver(schedule);
  if(editor){observer.observe(editor,{subtree:true,childList:true,attributes:true,attributeFilter:['viewBox','transform','style','class','hidden','data-teach-line-start','aria-pressed','aria-expanded','disabled','data-teach-cp-x','data-teach-cp-y']});resize.observe(host.current!);}
  const cardNode=host.current?.querySelector('.diagram-learning-card');if(cardNode){resize.observe(cardNode);observer.observe(cardNode,{attributes:true,attributeFilter:['style','class']});}
  const grip=cardNode?.querySelector('.learning-card-grip');if(grip)observer.observe(grip,{attributes:true,attributeFilter:['data-active-gesture']});
  window.addEventListener('resize',schedule);document.addEventListener('scroll',schedule,true);document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);schedule();
  return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();window.removeEventListener('resize',schedule);document.removeEventListener('scroll',schedule,true);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);};
 },[enabled,project,observation,task,ready,lessonId,host,onStage,onAvoid]);
 // A body :has() selector would recompute styles on every CP hover portal
 // mount, including outside of learning. Only the actual next step needs room.
 const liftNotice=enabled&&!ready&&!task.question&&guide?.key==='next';
 useLayoutEffect(()=>{
  if(!liftNotice)return;
  const body=host.current?.ownerDocument.body;
  body?.setAttribute('data-diagram-guide-next','');
  return()=>body?.removeAttribute('data-diagram-guide-next');
 },[host,liftNotice]);
 const stroke=enabled&&!ready&&!task.question&&(guide?.future||guide?.chosen);
 const {pointer}=useStrokeFeedback(stroke?host.current?.querySelector('[data-learning-editor] svg[data-diagram-model]'):null);
 if(!enabled||!guide||ready||task.question)return null;
 const near=!!(stroke&&pointer&&guide.point&&Math.hypot(pointer[0]-guide.point[0],pointer[1]-guide.point[1])<=18);
 const remaining=guide.chosen&&guide.point&&!near?remainingStroke(guide.chosen,guide.point,pointer??guide.chosen):[];
 const point=guide.point??[guide.box.x+guide.box.width/2,guide.box.y+guide.box.height/2],allowed=guide.context??guide.box,holes=[allowed,...(card?[card]:[])],inputHoles=[guide.context??guide.input??guide.box,...(card?[card]:[])],blockers=learningMaskRegions(innerWidth,innerHeight,inputHoles);
 // Point targets keep the exact model coordinate. Avoid writing over a button caption.
 const fromBelow=guide.input&&guide.input.y<64;
 const arrowEnd:[number,number]=guide.input?[point[0],guide.input.y+(fromBelow?guide.input.height-2:2)]:point;
 const arrowStart:[number,number]=[arrowEnd[0]+(arrowEnd[0]>innerWidth-100?-45:45),fromBelow?arrowEnd[1]+45:Math.max(0,arrowEnd[1]-45)];
 return createPortal(<div className="learning-spotlight" data-guide-phase={guide.key} data-guide-canvas-clear={!!guide.context}>
  <svg width="100%" height="100%"><defs><mask id={'learning-mask-'+id}><rect width="100%" height="100%" fill="white"/>{holes.map((b,i)=><rect className="learning-spotlight-hole" key={i} {...b} rx={i===0?10:18} fill="black"/>)}</mask><marker id={'learning-arrow-'+id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#ffd174"/></marker></defs>
   <rect width="100%" height="100%" fill="#152c22" fillOpacity=".56" mask={`url(#learning-mask-${id})`}/>
   {blockers.map((b,i)=><rect key={'block-'+i} {...b} className="learning-input-blocker" data-guide-blocker="true" fill="transparent" onPointerDown={e=>{e.preventDefault();e.stopPropagation();}} onPointerUp={e=>{e.preventDefault();e.stopPropagation();}} onClick={e=>{e.preventDefault();e.stopPropagation();}} onDoubleClick={e=>{e.preventDefault();e.stopPropagation();}} onContextMenu={e=>{e.preventDefault();e.stopPropagation();}}/>)}
   {!near&&<rect className="learning-spotlight-outline" {...guide.box} rx="9"/>}
   {guide.chosen&&<StrokeTarget point={guide.chosen} cue={{chosen:true,hover:false}}/>}
   {remaining.length===2&&<path data-stroke-remaining="" d={`M${remaining[0].join(' ')}L${remaining[1].join(' ')}`} fill="none" stroke="#b45309" strokeDasharray="5 5" strokeWidth="1.7"/>}
   {guide.point&&(near?<StrokeTarget point={guide.point} cue={{chosen:false,hover:true}}/>:<>
     <circle className="learning-click-pulse" cx={point[0]} cy={point[1]} r="18"/>
     <circle data-guide-click-target="true" cx={point[0]} cy={point[1]} r="5" fill="#ffc76c" stroke="#453314" strokeWidth="1.5"/>
   </>)}
   {guide.future&&<>{!near&&<line x1={point[0]} y1={point[1]} x2={guide.future[0]} y2={guide.future[1]} stroke="#fff0cd" strokeDasharray="5 5"/>}<circle cx={guide.future[0]} cy={guide.future[1]} r="9" fill="none" stroke="#fff0cd"/><text x={guide.future[0]+13} y={guide.future[1]-12} fill="#fff7e5" fontSize="14">②</text></>}
   {!near&&!guide.chosen&&<path d={`M${arrowStart.join(',')}L${arrowEnd.join(',')}`} className="learning-direction-arrow" markerEnd={`url(#learning-arrow-${id})`}/>}
  </svg>
  {compact&&<div className="learning-spotlight-caption" style={{left:Math.max(12,Math.min(innerWidth-310,guide.box.x)),top:Math.max(65,Math.min(innerHeight-70,guide.box.y-47))}}>{guide.label}</div>}
 </div>,document.body);
}
