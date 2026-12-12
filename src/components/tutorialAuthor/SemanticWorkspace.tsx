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
interface Session {top?:boolean;compact?:boolean;kinds?:readonly string[];route?:AuthorSurface;mode:Mode;rows:UIHit[];index:number;chosen:UIHit[];reason:string;filter:string;stack:UIHit[][]}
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
      return session.filter!=='control'||ref.locator.role!=='container';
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
  function choose(target:Element|null,shift:boolean){
    const s=live.current;if(!s)return;
    const geo=target&&geometrySurfaceAt(target);
    if(geo&&['auto','geometry','point','edge','material-face','cp-region','region'].includes(s.filter)&&(!options(target).some(r=>r.ref.locator.role!=='container')||s.filter!=='auto')){
      s.route=geo;s.chosen=[];s.reason='将本步骤关联至 '+geo.view.viewportId+' 的实际几何视口';redraw();return;
    }
    s.route=undefined;
    const choices=options(target),old=s.rows[s.index];s.rows=choices;
    s.index=Math.max(0,choices.findIndex(x=>x.mount===old?.mount));
    const hit=choices[s.index];
    if(!hit){s.reason=missingCandidate(s,target);redraw();return;}
    const status=adapter.resolveTarget(hit.ref,[]);if(status.status!=='resolved'){s.reason=status.reason;redraw();return;}
    const existing=s.chosen.findIndex(r=>r.mount===hit.mount);s.stack.push([...s.chosen]);
    s.chosen=shift?(existing<0?[...s.chosen,hit]:s.chosen.filter(r=>r.mount!==hit.mount)):[hit];s.reason='';redraw();
  }
  function begin(kinds?:readonly string[]){
    if(live.current)throw Error('拾取事务已在运行');
    const s:Session={kinds,mode:'strict',rows:[],index:0,chosen:[],stack:[],reason:'',filter:'auto'};live.current=s;
    let frame=0,pointer:Element|null=null;
    const release=captureAuthorInput(window,{strict:()=>s.mode==='strict',allow:e=>!!panel.current&&e.composedPath().includes(panel.current),handle:e=>{
      if(e.type==='keydown'){const k=e as KeyboardEvent;if(k.key==='Escape')cancel();else if(k.key==='Tab'){if(k.shiftKey||!s.rows.length)panel.current?.querySelector('button')?.focus();else{s.index=(s.index+1)%s.rows.length;redraw();}}else if(k.key==='Enter'){if(s.chosen.length)confirm();else if(s.rows[s.index])choose(s.rows[s.index].node,false);}return;}
      if(e.type==='pointermove'){pointer=e.target as Element;if(!frame)frame=requestAnimationFrame(()=>{frame=0;const rows=options(pointer);if(rows.length!==s.rows.length||rows.some((r,i)=>r.mount!==s.rows[i].mount)){s.rows=rows;s.index=0;s.reason=rows.length?'':missingCandidate(s,pointer);redraw();}});}
      if(e.type==='click'&&e.isTrusted&&(e as MouseEvent).button===0)choose(e.target as Element,(e as MouseEvent).shiftKey);
    }});
    dispose.current=()=>{release();cancelAnimationFrame(frame);};redraw();
  }
  const author=useAuthorSurface(scope,windowId,revision+'-'+active,()=>{const node=root();return active&&node?{node,adapter}:undefined;},begin,end);
  useEffect(()=>{return ()=>{dispose.current?.();live.current=null;};},[scope,active]);
  const state=live.current;
  function confirm(){
    const s=live.current;if(!s?.chosen.length)return;
    const rows:Picked[]=[];
    for(const h of s.chosen){
      const matched=registry.matching(scope,h.ref),resolved=adapter.resolveTarget(h.ref,[]);
      if(resolved.status!=='resolved'||!matched?.rows.some(r=>r.mount===h.mount)){s.reason='候选已失效或重新挂载，请清空并重新拾取';redraw();return;}
      rows.push({ref:h.ref,name:h.label});
    }
    let selected=rows[0].ref.id;
    if(rows.length>1){const t:TargetRef={...rows[0].ref,id:crypto.randomUUID(),kind:'collection',locator:{},members:rows.map(x=>x.ref.id)};rows.push({ref:t,name:'控件集合'});selected=t.id;}
    if(author.commit(rows,selected))end();else cancel();
  }
  const hover=state?.rows[state.index],rect=hover?.node.isConnected?hover.node.getBoundingClientRect():undefined;
  return <Registry.Provider value={active?ctx:null}><span hidden ref={marker}/>{children}
    {state&&createPortal(<>{rect&&state.mode==='strict'&&<div aria-hidden="true" style={{position:'fixed',pointerEvents:'none',zIndex:2147483645,border:'2px solid #008d80',boxSizing:'border-box',left:rect.x,top:rect.y,width:rect.width,height:rect.height}}/>}
    <section className="semantic-pick-panel" style={state.top?{bottom:'auto',top:8}:undefined} ref={panel} data-tutorial-author-input="" aria-label="工作台目标拾取"
      onPointerDown={e=>{
        // base-select sends pointer events to the option itself. Preserve the picker default action.
        if(!(e.target instanceof Element&&e.target.closest('label,select')))e.preventDefault();
      }}
      onKeyUp={e=>e.stopPropagation()} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'&&!(CSS.supports('selector(select:open)')&&panel.current?.querySelector('select:open')))cancel();}}>
      <strong>{state.mode==='strict'?'严格拾取':'准备目标 · 当前为正常软件操作'}</strong><span>{workspaceId==='edit'?'折痕编辑':'折序绘图'} · 整窗</span>
      <button onClick={()=>{state.mode=state.mode==='prepare'?'strict':'prepare';state.rows=[];state.chosen=[];state.stack=[];state.route=undefined;state.reason='';redraw();}}>{state.mode==='strict'?'准备目标':'进入严格拾取'}</button>
      <button onClick={()=>{state.top=!state.top;redraw();}}>{state.top?'停靠底边':'停靠顶边'}</button><button aria-expanded={!state.compact} onClick={()=>{state.compact=!state.compact;redraw();}}>{state.compact?'展开选取条':'折叠选取条'}</button>
      {state.mode==='strict'&&!state.compact&&<><label>目标类型<select value={state.filter} onChange={e=>{state.filter=e.target.value;state.index=0;state.rows=[];state.chosen=[];state.stack=[];state.route=undefined;state.reason='';redraw();}}><option value="auto">自动</option>{(!state.kinds||state.kinds.includes('ui'))&&<><option value="control">控件</option><option value="parameter">参数或当前值</option><option value="container">容器</option></>}{[['point','顶点'],['edge','原线或子边'],['material-face','物理材料面'],['cp-region','视觉封闭区'],['region','自定义区域'],['geometry','几何集合']].filter(([kind])=>!state.kinds||state.kinds.includes(kind==='geometry'?'collection':kind)).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>
      <span>{hover?hover.label+' · '+({control:'按钮 · 观察、激活','menu-item':'菜单项 · 观察、激活',parameter:'参数 · 观察',container:'容器 · 观察','list-item':'已有条目 · 观察'}[String(hover.ref.locator.role)]??'已登记控件'):'指向已登记的真实控件'}</span><button disabled={state.rows.length<2} onClick={()=>{state.index=(state.index+1)%state.rows.length;redraw();}}>切换候选</button>
      <span>{state.chosen.map(h=>h.label).join('、')||'尚未选取'} · Shift 加减</span>
      <button disabled={!state.stack.length} onClick={()=>{state.chosen=state.stack.pop()!;redraw();}}>撤回暂存</button><button disabled={!state.chosen.length} onClick={()=>{state.stack.push(state.chosen);state.chosen=[];redraw();}}>清空</button>
      {state.route&&<button onClick={()=>{try{pickGeometry(state.route!,state.filter==='auto'?'geometry':state.filter,state.kinds);}catch(err){state.reason=String(err);redraw();}}}>在此几何视口拾取并绑定本步</button>}<button disabled={!state.chosen.length} onClick={confirm}>确认目标</button></>}
      <button onClick={cancel}>取消选取</button><output>{state.reason}</output>
    </section></>,document.body)}</Registry.Provider>;
}
