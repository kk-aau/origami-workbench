import {PickGrip} from './PickGrip';
import {chooseHit,nextCandidate,type PickSelection} from '../../tutorial/targets/pickCandidates';
import {cancelGesture} from '../../ui/gestures';
import {PickOutlines} from './PickOutlines';
import {usePanelPosition} from '../../ui/usePanelPosition';
import {viewportNames} from './viewNames';
import './pickPanel.css';
import {cloneElement,createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactElement,type Ref} from 'react';
import {createPortal} from 'react-dom';
import {UIAnchors,type AnchorScope,type UIHit} from '../../tutorial/targets/ui';
import {semanticLocator,validSemantic,type SemanticSpec} from '../../tutorial/targets/semantic';
import {captureAuthorInput} from '../../tutorial/targets/pickBarrier';
import {geometrySurfaceAt,pickGeometry,useAuthorSurface,type AuthorSurface} from './surfaces';
import type {Picked} from '../../tutorial/author/draft';
import type {TargetRef} from '../../tutorial/contracts';

interface Context {registry:UIAnchors;scope:AnchorScope}
const Registry=createContext<Context|null>(null);
type Child=ReactElement<{ref?:Ref<HTMLElement>}>;
export function Semantic({anchor,role,label,itemKey,currentValue,children}:SemanticSpec & {currentValue?:Pick<SemanticSpec,'anchor'|'label'>;children:Child}){
  const ctx=useContext(Registry),original=children.props.ref;
  const valueAnchor=currentValue?.anchor,valueLabel=currentValue?.label;
  const bind=useCallback((node:HTMLElement|null)=>{
    if(!node)return;
    const dispose=typeof original==='function'?original(node):undefined;if(original&&typeof original==='object')original.current=node;
    const spec:SemanticSpec={anchor,role,label,...itemKey===undefined?{}:{itemKey}};
    const unregister=ctx&&validSemantic(semanticLocator(spec))?ctx.registry.register(ctx.scope,anchor,node,spec):undefined;
    // A selected control can also expose its group's current value for observation.
    const unregisterValue=ctx&&valueAnchor&&valueLabel?ctx.registry.register(ctx.scope,valueAnchor,node,{anchor:valueAnchor,label:valueLabel,role:'parameter'}):undefined;
    return ()=>{unregisterValue?.();unregister?.();if(typeof dispose==='function')dispose();else if(typeof original==='function')original(null);else if(original)original.current=null;};
  },[ctx,original,anchor,role,label,itemKey,valueAnchor,valueLabel]);
  return ctx?cloneElement(children,{ref:bind}):children;
}
type Mode='prepare'|'strict';
interface Session {
  top?:boolean;
  compact?:boolean;
  kinds?:readonly string[];
  route?:AuthorSurface;
  mode:Mode;
  rows:UIHit[];
  index:number;
  selection:PickSelection;
  reason:string;
  filter:string;
  stack:PickSelection[];
  resetHover:()=>void;
}
const geometryTypes=[['point','顶点'],['edge','原线或子边'],['material-face','物理材料面'],['cp-region','视觉封闭区'],['region','自定义区域'],['geometry','几何集合']];
const roles:Record<string,string>={control:'按钮','menu-item':'菜单项',parameter:'参数或当前值',container:'容器','list-item':'列表项'};
export function SemanticWorkspace({active,workspaceId,documentRef,windowId,source,children}:{active:boolean;workspaceId:'edit'|'diagram';documentRef:string;windowId:string;source:object;children:ReactElement}){
  const marker=useRef<HTMLSpanElement>(null),panel=useRef<HTMLElement>(null);
  const registry=useMemo(()=>new UIAnchors(new Set(),document,count=>marker.current?.setAttribute('data-registered-ui',String(count))),[]);
  const revision=useMemo(()=>crypto.randomUUID(),[source,documentRef]);
  const scope=useMemo(()=>({workspaceId,viewportId:workspaceId+'-window',documentRef,windowId,revision}),[workspaceId,documentRef,windowId,revision]);
  const ctx=useMemo(()=>({registry,scope}),[scope,registry]),adapter=useMemo(()=>registry.adapter(scope),[ctx]);
  const root=()=>marker.current?.nextElementSibling??null;
  const live=useRef<Session|null>(null),dispose=useRef<()=>void>(undefined),[,render]=useState(0);
  const redraw=()=>render(n=>n+1);
  function end(){dispose.current?.();dispose.current=undefined;live.current=null;redraw();}
  function cancel(){end();author.cancel();}
  function options(target:Element|null){
    const session=live.current;
    if(!session||session.kinds&&!session.kinds.includes('ui')||!['auto','control','parameter','container'].includes(session.filter))return [];
    const rows=registry.candidates(scope,target);
    const control=target?.closest('button,input,select,textarea,[role="button"],[role="menuitem"]');
    if(control&&session.filter!=='container'&&!rows.some(r=>r.node===control||control.contains(r.node)))return [];
    return rows.filter(({ref})=>{
      if(session.filter==='container'||session.filter==='parameter')return ref.locator.role===session.filter;
      return session.filter!=='control'||(ref.locator.role!=='container'&&ref.locator.role!=='parameter');
    });
  }
  function missingCandidate(s:Session,target:Element|null){
    if(s.kinds&&!s.kinds.includes('ui'))return '该模块需要实际几何目标，请选择对应画布或新建该视口的步骤';
    if(registry.candidates(scope,target).some(row=>row.ref.locator.role!=='container')){
      if(s.filter==='parameter')return '请选择参数控件或当前选中线型';
      return '此控件与当前目标类型不符，请切换目标类型或选择对应对象';
    }
    return '此对象尚未登记，不能绑定';
  }
  function clear(s:Session){
    s.resetHover();s.reason='';s.selection={chosen:[]};s.stack=[];s.route=undefined;
  }
  function updateSelection(s:Session,next:PickSelection){
    if(next===s.selection)return;
    s.stack.push(s.selection);
    s.selection=next;s.reason='';s.route=undefined;redraw();
  }
  function undoSelection(s:Session){
    const previous=s.stack.pop();
    if(previous){s.selection=previous;s.route=undefined;s.reason='';redraw();}
  }
  function available(hit:UIHit,s:Session){
    const status=adapter.resolveTarget(hit.ref,[]);
    if(status.status!=='resolved'){s.reason=status.reason;redraw();return false;}
    if(!registry.matching(scope,hit.ref)?.rows.some(r=>r.mount===hit.mount)){
      s.reason='目标已经变化，请重新点选';redraw();return false;
    }
    return true;
  }
  function cycle(s:Session){
    const next=nextCandidate(s.selection);
    if(next!==s.selection&&next.pinned){
      const hit=next.pinned.rows[next.pinned.index];
      if(available(hit,s)){
        const index=s.rows.findIndex(row=>row.mount===hit.mount);
        if(index!==-1)s.index=index;
        updateSelection(s,next);
      }
    }else if(!s.selection.chosen.length&&s.rows.length){
      s.index=(s.index+1)%s.rows.length;redraw();
    }
  }
  function choose(target:Element|null,shift:boolean){
    const s=live.current;if(!s)return;
    const choices=options(target);
    const geo=target&&geometrySurfaceAt(target);
    if(geo&&(s.filter==='auto'&&!choices.some(r=>r.ref.locator.role!=='container')||geometryTypes.some(([type])=>type===s.filter))){
      if(s.kinds?.every(kind=>kind==='ui')){s.reason='这个模块只支持控件目标';redraw();return;}
      clear(s);s.route=geo;redraw();return;
    }
    s.route=undefined;
    const old=s.rows[s.index];s.rows=choices;
    s.index=Math.max(0,choices.findIndex(x=>x.mount===old?.mount));
    const hit=choices[s.index];
    if(!hit){s.reason=missingCandidate(s,target);redraw();return;}
    if(available(hit,s))updateSelection(s,chooseHit(s.selection,choices,s.index,shift));
  }
  function begin(kinds?:readonly string[]){
    if(live.current)throw Error('拾取事务已在运行');
    cancelGesture(document);
    let frame=0,pointer:Element|null=null;
    function resetHover(){
      cancelAnimationFrame(frame);frame=0;
      pointer?.removeAttribute('data-author-aim');pointer=null;
      s.rows=[];s.index=0;
    }
    const s:Session={kinds,mode:'strict',rows:[],index:0,selection:{chosen:[]},stack:[],reason:'',filter:'auto',resetHover};
    live.current=s;
    function hoverAt(target:Element){
      if(pointer===target)return;
      pointer?.removeAttribute('data-author-aim');
      pointer=target;
      if(!frame)frame=requestAnimationFrame(()=>{
        frame=0;
        if(live.current!==s||s.mode!=='strict'||!pointer||!pointer.isConnected)return;
        const rows=options(pointer);
        pointer.setAttribute('data-author-aim','');
        if(rows.length!==s.rows.length||rows.some((r,i)=>r.mount!==s.rows[i].mount)){
          s.rows=rows;s.index=0;
          if(rows.length)s.reason='';
          redraw();
        }
      });
    }
    const release=captureAuthorInput(window,{
      strict:()=>s.mode==='strict',
      allow:e=>!!panel.current&&e.composedPath().includes(panel.current),
      handle:e=>{
        if(e.type==='keydown'){
          const k=e as KeyboardEvent;
          if(k.key==='Escape'){
            if(panel.current?.querySelector('[data-active-gesture]'))cancelGesture(document);
            else cancel();
          }else if(k.key==='Tab'){
            if(k.shiftKey||(!s.rows.length&&!s.selection.pinned))panel.current?.querySelector('button')?.focus();
            else cycle(s);
          }else if((k.ctrlKey||k.metaKey)&&k.key.toLowerCase()==='z')undoSelection(s);
          else if(k.key==='Enter'){
            if(s.selection.chosen.length)confirm();
            else if(s.rows[s.index])choose(s.rows[s.index].node,false);
          }
          return;
        }
        if(e.type==='pointermove'&&e.target instanceof Element)hoverAt(e.target);
        if(e.type==='click'&&e.isTrusted&&(e as MouseEvent).button===0)choose(e.target as Element,(e as MouseEvent).shiftKey);
      }
    });
    dispose.current=()=>{release();resetHover();};redraw();
  }
  const author=useAuthorSurface(scope,windowId,revision+'-'+active,()=>{const node=root();return active&&node?{node,adapter}:undefined;},begin,end);
  useEffect(()=>{return ()=>{dispose.current?.();live.current=null;};},[scope,active]);
  const state=live.current;
  function confirm(){
    const s=live.current;if(!s?.selection.chosen.length)return;
    const rows:Picked[]=[];
    for(const h of s.selection.chosen){
      const matched=registry.matching(scope,h.ref),resolved=adapter.resolveTarget(h.ref,[]);
      if(resolved.status!=='resolved'||!matched?.rows.some(r=>r.mount===h.mount)){s.reason='候选已失效或重新挂载，请清空并重新拾取';redraw();return;}
      rows.push({ref:h.ref,name:h.label});
    }
    let selected=rows[0].ref.id;
    if(rows.length>1){const t:TargetRef={...rows[0].ref,id:crypto.randomUUID(),kind:'collection',locator:{},members:rows.map(x=>x.ref.id)};rows.push({ref:t,name:'控件集合'});selected=t.id;}
    if(author.commit(rows,selected))end();else cancel();
  }
  const position=usePanelPosition(panel,!!state);
  if(!state)return <Registry.Provider value={active?ctx:null}><span hidden ref={marker}/>{children}</Registry.Provider>;
  const {chosen,pinned}=state.selection;
  const hover=state.rows[state.index],strict=state.mode==='strict',full=strict&&!state.compact;
  const focus=pinned?.rows[pinned.index]??hover;
  const count=pinned?.rows.length??state.rows.length;
  const selected=chosen.map(h=>h.label).join('、');
  const canCycle=pinned?nextCandidate(state.selection)!==state.selection:count>1;
  const route=state.route;
  const surfaceName=route&&(viewportNames[route.view.viewportId]??route.view.viewportId);
  return <Registry.Provider value={active?ctx:null}><span hidden ref={marker}/>{children}
    {createPortal(<>
    {strict&&<PickOutlines hover={hover} chosen={chosen}/>}
    <section className="semantic-pick-panel" style={position.style??(state.top?{bottom:'auto',top:8}:undefined)} ref={panel}
      data-tutorial-author-input="" data-mode={state.mode} data-compact={!full} aria-label="工作台目标拾取"
      onPointerDown={e=>{
        // The native select must keep its default action. Other picker buttons
        // must not blur a menu that was opened during preparation.
        if(!(e.target instanceof Element&&e.target.closest('label,select')))e.preventDefault();
      }}
      onKeyUp={e=>e.stopPropagation()} onKeyDown={e=>{
        e.stopPropagation();
        if(e.key==='Escape'&&!(CSS.supports('selector(select:open)')&&panel.current?.querySelector('select:open')))cancel();
      }}>
      <div className="pick-main">
        <PickGrip position={position}/>
        <strong title={(workspaceId==='edit'?'折痕编辑':'折序绘图')+' · 整窗'}>{strict?'严格拾取':'准备目标'}</strong>
        {full&&<label>目标类型<select value={state.filter} onChange={e=>{state.filter=e.target.value;clear(state);redraw();}}>
          <option value="auto">自动</option>
          {(!state.kinds||state.kinds.includes('ui'))&&<><option value="control">控件</option><option value="parameter">参数或当前值</option><option value="container">容器</option></>}
          {geometryTypes.filter(([kind])=>!state.kinds||state.kinds.includes(kind==='geometry'?'collection':kind)).map(([k,label])=><option key={k} value={k}>{label}</option>)}
        </select></label>}
        <button title={strict?'先打开需要的菜单或工具组。准备期间会真实操作软件':'锁定业务操作，仅选取目标'}
          onClick={()=>{state.mode=strict?'prepare':'strict';clear(state);redraw();}}>{strict?'准备目标':'进入严格拾取'}</button>
        {strict&&<button aria-expanded={!state.compact} onClick={()=>{state.compact=!state.compact;redraw();}}>{state.compact?'展开选取条':'折叠选取条'}</button>}
        <button onClick={()=>{position.reset();state.top=!state.top;redraw();}}>{state.top?'停靠底边':'停靠顶边'}</button>
        <span className="pick-spacer"/>
        {strict&&route?<button className="pick-commit" title={surfaceName} onClick={()=>{
          try{pickGeometry(route,state.filter==='auto'?'geometry':state.filter,state.kinds);}
          catch(err){state.reason=String(err);redraw();}
        }}>在此几何视口拾取并绑定本步</button>:strict&&<button className="pick-commit" title="Enter 确认" disabled={!chosen.length} onClick={confirm}>确认目标</button>}
        <button title="Esc 取消" onClick={cancel}>取消选取</button>
      </div>
      {full&&<div className="pick-selection">
        <span className="pick-summary" title={selected||focus?.label}>
          {route?'几何视口 · '+surfaceName:chosen.length?<>{selected} · Shift 加减</>:hover?hover.label+' · '+(roles[String(hover.ref.locator.role)]??'已登记控件'):'点击目标 · Shift 多选'}
        </span>
        {count>1&&!route&&<button disabled={!canCycle} onClick={()=>cycle(state)} aria-label="切换候选" title="Tab 切换同一位置的候选">
          切换候选 <b>{(pinned?.index??state.index)+1}/{count}</b>
        </button>}
        <span className="pick-spacer"/>
        {state.stack.length>0&&<button onClick={()=>undoSelection(state)} title="Ctrl+Z 撤回上次选取">撤回暂存</button>}
        {chosen.length>0&&<button onClick={()=>updateSelection(state,{chosen:[]})}>清空</button>}
      </div>}
      <output aria-live="polite">{strict?state.reason:'准备期间会执行真实操作。展开所需工具后，进入严格拾取。'}</output>
    </section></>,document.body)}
  </Registry.Provider>;
}
