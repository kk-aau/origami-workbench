import {addSlot} from '../../tutorial/author/slots';
import {runMarks,type RunDisplay} from './RunInspector';
import {memo,useEffect,useMemo,useRef,useState} from 'react';
import {Background,Controls,Handle,MarkerType,MiniMap,Position,ReactFlow,ReactFlowProvider,SelectionMode,useReactFlow,type Node,type NodeProps,type XYPosition} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {nodeKey,project,type ComposerNode,type EdgeKind} from '../../tutorial/author/graph';
import {connect,disconnect} from '../../tutorial/author/connections';
import {canvasLayout,copyNodes,deleteNodes,pasteNodes,type Clipboard} from '../../tutorial/author/canvasCommands';
import {type AuthorHistory} from '../../tutorial/author/draft';
import {viewName} from './viewNames';
import {enumNames} from './Properties';

const family={step:'步骤',module:'功能',condition:'条件',target:'目标',structure:'流程'};
const wireNames:Record<EdgeKind,string>={order:'顺序',target:'目标引用',after:'满足后启动',condition:'完成条件',feedback:'反馈来源',member:'集合成员'};
const colors={order:'#c5d4df',target:'#77cdb2',after:'#97baff',condition:'#ffbc74',feedback:'#dfa4d7',member:'#83d3c5'};
const names:Record<string,string>={'activation.in':'启动','target.in':'接收目标','target.out':'目标','stroke.out':'新增折痕结果','producer.in':'生产来源',completed:'完成',error:'错误',skipped:'跳过','control.in':'进入','default-out':'下一步','named-out':'分支预留','satisfied':'满足后','result':'结果','condition.in':'完成条件','members':'成员','leaf':'检测结果'};
type Tile=Node<{row:ComposerNode;summary:string;badge?:string},'semantic'>;
const Card=memo(function Card({data}:NodeProps<Tile>){
  const {row,summary,badge}=data;
  return <div className={'composer-node '+row.family+(row.enabled===false?' disabled':'')} data-run-state={badge} data-family={row.family} data-semantic={row.id} onDoubleClickCapture={e=>{if(row.family==='step'){e.stopPropagation();e.currentTarget.dispatchEvent(new CustomEvent('composer-enter',{bubbles:true,detail:row.stepId}));}}}>
    <small>{family[row.family]}{row.enabled===false?' · 停用，运行时跳过':''}</small><b>{row.label}</b>
    {badge&&<strong className="composer-run-badge">{badge}</strong>}{!row.placement.collapsed&&<span>{summary}</span>}
    <div className="composer-ports">{row.ports.map(p=><div key={p.id} className={'port '+p.direction}>
      <Handle type={p.direction==='in'?'target':'source'} position={p.direction==='in'?Position.Left:Position.Right} id={p.id} isConnectable={!p.reserved} aria-label={names[p.id]??p.id}/>{names[p.id]??p.id}{p.id==='target.in'&&row.moduleId&&<button className="nodrag" aria-label="从目标端口拾取" onClick={e=>{e.stopPropagation();e.currentTarget.dispatchEvent(new CustomEvent('composer-pick',{bubbles:true,detail:row.moduleId}));}}>拾取</button>}
    </div>)}</div></div>;
});
const nodeTypes={semantic:Card};
export interface GraphLocation {scope?:string;node:string;edge?:string}
interface Props {locate?:GraphLocation;display?:RunDisplay;pick:(id:string)=>void;history:AuthorHistory;scope?:string;targets:string[];caps:ReadonlySet<string>;tell:(s:string)=>void;enter:(s?:string)=>void;choose:(rows:ComposerNode[])=>void;add:(type:string,at?:XYPosition,index?:number)=>void}
export function GraphCanvas(props:Props){return <ReactFlowProvider><Canvas key={props.scope??'main'} {...props}/></ReactFlowProvider>;}
function Canvas({display,locate,history:h,scope,targets,caps,tell,enter,choose,add,pick}:Props){
  const d=h.current,revision=h.revision;
  const [hidden,setHidden]=useState<string[]>([]),[edge,setEdge]=useState('');
  const shown=useMemo(()=>targets.filter(id=>!hidden.includes(id)),[targets,hidden]);
  const graph=useMemo(()=>project(d,scope,shown),[d,scope,shown]);
  const marks=useMemo(()=>display?runMarks(display):undefined,[display]);
  const byId=useMemo(()=>new Map(graph.nodes.map(n=>[n.id,n])),[graph]);
  const step=d.steps.find(s=>s.id===scope);
  const [ids,setIds]=useState<string[]>([]),[positions,setPositions]=useState<Record<string,XYPosition>>({});
  const measured=useRef(new Map<string,{width:number;height:number}>());
  const [filterEdge,setFilterEdge]=useState(''),[query,search]=useState('');
  const returnView=useRef<{x:number;y:number;zoom:number}|undefined>(undefined);
  const [snap,setSnap]=useState(true),[zoom,setZoom]=useState(1);
  const flow=useReactFlow(),clipboard=useRef<Clipboard|null>(null),gesture=useRef(revision),anchor=useRef<HTMLDivElement>(null);
  const programmaticFocus=useRef(false);
  useEffect(()=>{
    if(!locate||scope!==locate.scope)return;
    const node=byId.get(locate.node);
    if(!node)return;
    let live=true;const frame=requestAnimationFrame(()=>{programmaticFocus.current=true;setIds([node.id]);choose([node]);setEdge(locate.edge??'');if(locate.edge){setFilterEdge('');window.dispatchEvent(new CustomEvent('tutorial-route-properties',{detail:locate.edge}));}void flow.fitView({nodes:[{id:encodeURIComponent(node.id)}],maxZoom:1.15}).finally(()=>{if(live)programmaticFocus.current=false;});});
    return ()=>{live=false;cancelAnimationFrame(frame);programmaticFocus.current=false;};
  },[locate,scope,flow]);
  const viewport=(scope?d.presentation?.steps[scope]:d.presentation?.main)?.viewport;
  function selection(next:string[]){setEdge('');setIds(next);const rows=next.flatMap(id=>byId.get(id)??[]);choose(rows);}
  useEffect(()=>{if(!ids.some(id=>!byId.has(id)))return;selection(ids.filter(id=>byId.has(id)));},[byId]);
  useEffect(()=>{if(viewport){void flow.setViewport(viewport);setZoom(viewport.zoom);}else{void flow.setViewport({x:10,y:10,zoom:.8});setZoom(.8);}},[viewport?.x,viewport?.y,viewport?.zoom,scope]);
  useEffect(()=>{const {stepId,moduleId}=h.selection;
    if(ids.length>1||ids.length===1&&['target','structure'].includes(byId.get(ids[0])?.family??'')||ids.length===1&&byId.get(ids[0])?.occurrence)return;
    const row=graph.nodes.find(n=>scope?moduleId&&n.moduleId===moduleId:stepId&&n.stepId===stepId);if(row&&!ids.includes(row.id))setIds([row.id]);
  },[scope,h.selection.stepId,h.selection.moduleId]);
  const selected=ids.flatMap(id=>byId.get(id)??[]);
  const protect=(f:()=>unknown)=>{try{f();tell('');}catch(e){tell(String(e));}};
  function shift(dx:number,dy:number){h.layout(revision,p=>{const c=canvasLayout(p,scope);for(const n of selected)c.nodes[n.id]={...n.placement,x:n.placement.x+dx,y:n.placement.y+dy};});}
  function layout(){
    h.layout(revision,p=>{
      const canvas=canvasLayout(p,scope),columns=new Map<string,number>(),out=new Map<string,string[]>(),incoming=new Set<string>();
      for(const e of graph.edges){if(!scope&&e.kind!=='order')continue;incoming.add(e.to.node);const list=out.get(e.from.node)??[];list.push(e.to.node);out.set(e.from.node,list);}
      const queue=graph.nodes.filter(n=>!incoming.has(n.id)).map(n=>n.id);
      for(const id of queue)columns.set(id,0);
      for(let i=0;i<queue.length;i++){const id=queue[i];for(const to of out.get(id)??[]){if(!columns.has(to)){columns.set(to,columns.get(id)!+1);queue.push(to);}}}
      let tail=Math.max(0,...columns.values())+1;
      const ordered=new Map<number,ComposerNode[]>();
      for(const n of graph.nodes){const col=columns.get(n.id)??tail++;const group=ordered.get(col)??[];group.push(n);ordered.set(col,group);}
      const bands=new Map<number,number>();let base=64;
      for(const col of [...ordered.keys()].sort((a,b)=>a-b)){
        const band=Math.floor(col/12);if(!bands.has(band))bands.set(band,base);
        let y=bands.get(band)!;
        for(const n of ordered.get(col)!){
          canvas.nodes[n.id]={...n.placement,x:64+(col%12)*292,y};
          y+=Math.max(measured.current.get(n.id)?.height??0,95+n.ports.length*18)+58;
        }
        base=Math.max(base,y+64);
      }
    });
  }
  const copy=()=>{clipboard.current=copyNodes(d,scope,selected);};
  const paste=()=>{if(!clipboard.current)throw Error('请先复制当前画布节点');h.change(next=>h.select(pasteNodes(next,clipboard.current!,scope,h.selection.stepId)),revision);};
  const remove=()=>{if(!selected.length)return;const proxies=selected.filter(n=>n.targetId);if(proxies.length){if(proxies.length!==selected.length)throw Error('请单独选择目标代理');if(proxies.some(n=>graph.edges.some(w=>w.from.node===n.id||w.to.node===n.id)))throw Error('目标仍在本步使用，请先断开引用');setHidden(old=>[...old,...proxies.map(n=>n.targetId!)]);selection([]);return;}if(!window.confirm('删除选中的 '+selected.length+' 个节点？'))return;h.change(next=>deleteNodes(next,scope,selected),revision);selection([]);};
  function collapse(){h.layout(revision,p=>{const c=canvasLayout(p,scope);const fold=selected.some(n=>!n.placement.collapsed);for(const n of selected)c.nodes[n.id]={...n.placement,collapsed:fold};});}
  const stepMap=useMemo(()=>new Map(d.steps.map((s,i)=>[s.id,{s,i}])),[d.steps]);
  const nodes:Tile[]=useMemo(()=>graph.nodes.map(row=>{
    const info=stepMap.get(row.stepId??''),st=scope?step:info?.s,m=row.moduleId?st?.modules.find(m=>m.id===row.moduleId):undefined;
    const summary=row.family==='step'?'第 '+((info?.i??0)+1)+' 步 · '+viewName(st!.workspaceId,st!.viewportId)+' · '+st!.modules.length+' 个模块 · '+(enumNames[st!.completion.mode]??st!.completion.mode):
      m?m.targetIds.length+' 个目标 · '+(m.after?'依赖启动':m.delayMs?m.delayMs+' ms':'并行启动')+' · '+(m.lifetime==='tutorial'?'跨步保留':'本步有效')+(m.group?' · 已编组':''):row.targetKind??(row.occurrence?'条件位置 '+(row.occurrence.join('.')||'根'):'');
    return {id:encodeURIComponent(row.id),type:'semantic',initialWidth:202,initialHeight:Math.max(62,53+row.ports.length*16),measured:measured.current.get(row.id),data:{row,summary,badge:marks?.node(row)},position:positions[row.id]??row.placement,selected:ids.includes(row.id),ariaLabel:family[row.family]+' '+row.label};
  }),[graph,positions,ids,marks]);
  const edges=useMemo(()=>graph.edges.filter(w=>!filterEdge||w.kind===filterEdge).map(w=>({id:encodeURIComponent(w.id),source:encodeURIComponent(w.from.node),target:encodeURIComponent(w.to.node),sourceHandle:w.from.port,targetHandle:w.to.port,type:'smoothstep',label:(w.label??wireNames[w.kind])+(marks?.edge(w)?' · 经过 '+marks.edge(w)+' 次':''),labelStyle:{fill:'#ecf4fa',fontSize:10},labelBgStyle:{fill:'#263540'},style:{stroke:marks?.edge(w)?'#63dec0':colors[w.kind],strokeWidth:marks?.edge(w)?3.5:2,strokeDasharray:w.kind==='after'||w.kind==='member'?'5 3':undefined},markerEnd:{type:MarkerType.ArrowClosed,color:colors[w.kind]},deletable:false})),[graph,marks,filterEdge]);
  useEffect(()=>{const root=anchor.current;if(!root)return;
    const drop=(event:Event)=>{const {type,x,y}=(event as CustomEvent<{type:string;x:number;y:number}>).detail;
      const id=(event.target as Element).closest('.react-flow__edge')?.getAttribute('data-id'),edge=graph.edges.find(e=>encodeURIComponent(e.id)===id);let index:number|undefined;
      if(!scope&&edge){const next=byId.get(edge.to.node);index=next?.stepId?d.steps.findIndex(s=>s.id===next.stepId):d.steps.length;if(!window.confirm('将步骤插入第 '+(index+1)+' 位？'))return;}
      add(type,flow.screenToFlowPosition({x,y}),index);};
    root.addEventListener('composer-drop',drop);return ()=>root.removeEventListener('composer-drop',drop);},[graph,add,scope]);
  useEffect(()=>{const root=anchor.current;if(!root)return;const go=(event:Event)=>enter((event as CustomEvent<string>).detail);root.addEventListener('composer-enter',go);return ()=>root.removeEventListener('composer-enter',go);},[enter]);
  useEffect(()=>{const root=anchor.current;if(!root)return;const request=(e:Event)=>{const id=(e as CustomEvent<string>).detail;const row=graph.nodes.find(n=>n.moduleId===id);if(row){selection([row.id]);pick(id);}};root.addEventListener('composer-pick',request);return ()=>root.removeEventListener('composer-pick',request);},[graph,pick]);
  const dragRev=useRef(revision),connectionDraft=useRef(d);
  function connectionRevision(){const before=connectionDraft.current,now=h.current;return before.id===now.id&&before.steps===now.steps&&before.flow===now.flow&&before.targets===now.targets&&before.dynamicSlots===now.dynamicSlots?h.revision:dragRev.current;}
  return <div className="composer-graph" tabIndex={0} ref={anchor} onKeyDown={e=>{
    if(e.nativeEvent.isComposing||(e.target as Element).closest('input,textarea,select,[contenteditable=true]'))return;
    const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
    const keyActions:Record<string,()=>unknown>=ctrl?{c:copy,v:paste,z:()=>e.shiftKey?h.redo():h.undo(),y:()=>h.redo(),a:()=>selection(graph.nodes.map(n=>n.id))}:
      {delete:remove,backspace:remove,enter:()=>{if(selected[0]?.family==='step')enter(selected[0].stepId);},arrowup:()=>shift(0,-16),arrowdown:()=>shift(0,16),arrowleft:()=>shift(-16,0),arrowright:()=>shift(16,0),escape:()=>selection([])};
    if(keyActions[k]){e.preventDefault();e.stopPropagation();protect(keyActions[k]);}
  }}>
  <div className="graph-tools"><details className="graph-find"><summary>查找与连线</summary><label>查找当前图<input type="search" value={query} onChange={e=>search(e.target.value)}/></label>{query&&graph.nodes.filter(n=>(n.label+' '+family[n.family]).includes(query)).slice(0,30).map(n=><button key={n.id} onClick={()=>{returnView.current??=flow.getViewport();selection([n.id]);programmaticFocus.current=true;void flow.fitView({nodes:[{id:encodeURIComponent(n.id)}],maxZoom:1.15}).finally(()=>{programmaticFocus.current=false;});}}>{family[n.family]} · {n.label}</button>)}<button disabled={!returnView.current} onClick={()=>{const v=returnView.current;if(v){programmaticFocus.current=true;void flow.setViewport(v).finally(()=>{programmaticFocus.current=false;});returnView.current=undefined;search('');}}}>返回浏览位置</button><label>显示连线<select value={filterEdge} onChange={e=>setFilterEdge(e.target.value)}><option value="">全部连线</option>{Object.entries(wireNames).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label></details><button onClick={()=>protect(layout)}>自动排列</button><button onClick={()=>void flow.fitView({padding:.14})}>适应全图</button><button disabled={!selected.length} onClick={()=>void flow.fitView({nodes:ids.map(id=>({id:encodeURIComponent(id)})),maxZoom:1.1})}>定位</button>
    <button aria-pressed={snap} onClick={()=>setSnap(!snap)}>吸附</button><button disabled={!selected.length} onClick={()=>protect(collapse)}>折叠 / 展开</button><button disabled={!selected.length} onClick={()=>protect(copy)}>复制</button><button onClick={()=>protect(paste)}>粘贴</button><button disabled={!selected.length} onClick={()=>protect(remove)}>删除</button><button disabled={!selected.some(n=>n.group)} onClick={()=>{const groups=selected.map(n=>n.group).filter(Boolean);selection(graph.nodes.filter(n=>n.group&&groups.includes(n.group)).map(n=>n.id));}}>选择整组</button>{hidden.length>0&&<button onClick={()=>setHidden([])}>显示目标代理</button>}{edge&&scope&&<button onClick={()=>protect(()=>{disconnect(h,revision,{stepId:scope,edgeId:edge,targets:shown});setEdge('');})}>断开所选引用</button>}<span>{Math.round(zoom*100)}%</span></div>
  <ReactFlow<Tile> nodes={nodes} edges={edges} nodeTypes={nodeTypes} deleteKeyCode={null} autoPanOnNodeFocus={false} zoomOnDoubleClick={false} nodesFocusable edgesFocusable={false} nodesConnectable={!!scope||!!d.flow} minZoom={.15} maxZoom={2.5} defaultViewport={viewport??{x:10,y:10,zoom:.8}} onlyRenderVisibleElements={graph.nodes.length>80} snapToGrid={snap} snapGrid={[16,16]} panOnDrag={[1,2]} selectionOnDrag selectionMode={SelectionMode.Partial} multiSelectionKeyCode={['Control','Meta','Shift']} disableKeyboardA11y
    onNodesChange={changes=>{const sel=new Set(ids),next:Record<string,XYPosition>={};let has=false,chosen=false;for(const ch of changes){if(!('id' in ch))continue;const id=decodeURIComponent(ch.id);if(ch.type==='dimensions'&&ch.dimensions)measured.current.set(id,ch.dimensions);if(ch.type==='position'&&ch.position&&ch.dragging){next[id]=ch.position;has=true;}if(ch.type==='select'){if(ch.selected)sel.add(id);else sel.delete(id);chosen=true;}}if(has)setPositions(old=>({...old,...next}));if(chosen)selection([...sel]);}}
    onEdgeClick={(_,w)=>{const id=decodeURIComponent(w.id),t=!scope&&d.flow?.transitions.find(t=>t.id===id);if(t){selection([nodeKey('step',t.fromStepId)]);requestAnimationFrame(()=>window.dispatchEvent(new CustomEvent('tutorial-route-properties',{detail:id})));}else selection([]);setEdge(id);}} onNodeDoubleClick={(_,n)=>{if(n.data.row.family==='step')enter(n.data.row.stepId);}}
    onNodeDragStart={()=>{gesture.current=h.revision;}} onNodeDragStop={(_,node,group)=>{protect(()=>h.layout(gesture.current,p=>{const c=canvasLayout(p,scope);for(const n of group.length?group:[node]){const id=decodeURIComponent(n.id);c.nodes[id]={...byId.get(id)!.placement,...n.position};}}));setPositions({});}}
    onMoveEnd={(event,v)=>{setZoom(v.zoom);if(programmaticFocus.current)return;if(event||JSON.stringify(v)!==JSON.stringify(viewport)&&anchor.current?.contains(document.activeElement))protect(()=>h.layout(h.revision,p=>{canvasLayout(p,scope).viewport=v;}));}}
    onConnectEnd={(_,state)=>{if(scope&&!state.toNode&&state.fromHandle?.id==='stroke.out'){const row=byId.get(decodeURIComponent(state.fromNode!.id));if(row?.moduleId)protect(()=>h.change(v=>{addSlot(v,scope,row.moduleId!);},connectionRevision()));}}}
    onConnectStart={()=>{dragRev.current=h.revision;connectionDraft.current=h.current;}} onConnect={c=>protect(()=>{if(!scope&&d.flow&&c.sourceHandle&&c.targetHandle==='control.in'){const source=byId.get(decodeURIComponent(c.source)),target=byId.get(decodeURIComponent(c.target)),trigger=c.sourceHandle;
      if(!source||!target)throw Error('路由端点失效');h.change(v=>{if(!v.flow)throw Error('当前草稿不是图流程');if(!source.stepId&&target.stepId&&source.label==='开始'){v.flow.entryStepId=target.stepId;return;}if(!source.stepId||!['completed','error','skipped'].includes(trigger)||(!target.stepId&&!['结束','退出本次练习'].includes(target.label)))throw Error('路由方向无效');const siblings=v.flow.transitions.filter(t=>t.fromStepId===source.stepId&&t.trigger===trigger);v.flow.transitions.push({id:crypto.randomUUID(),fromStepId:source.stepId,to:target.stepId?{stepId:target.stepId}:{end:target.label==='结束'?'completed':'exited'},trigger:trigger as import('../../tutorial/graphFlow').Trigger,priority:Math.max(0,...siblings.map(t=>t.priority))+1,...trigger==='error'?{errorCode:'wrong-assignment',detectorId:v.steps.find(s=>s.id===source.stepId)?.modules.find(m=>m.type==='core.newCrease')?.id}:{} });},dragRev.current);return;}
      if(!scope||!c.sourceHandle||!c.targetHandle)throw Error('请选择步骤内相容的端口');connect(h,connectionRevision(),{stepId:scope,from:{node:decodeURIComponent(c.source),port:c.sourceHandle},to:{node:decodeURIComponent(c.target),port:c.targetHandle},targets},caps);})}
    onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';}} onDrop={e=>{e.preventDefault();const type=e.dataTransfer.getData('application/x-origami-node');if(!type)return;const hit=(e.target as Element).closest('.react-flow__edge'),edge=edges.find(x=>x.id===hit?.getAttribute('data-id'));let index:number|undefined;if(!scope&&edge){const next=byId.get(decodeURIComponent(edge.target))!;index=next.stepId?d.steps.findIndex(s=>s.id===next.stepId):d.steps.length;if(!window.confirm('将新步骤插入执行顺序第 '+(index+1)+' 位？'))return;}add(type,flow.screenToFlowPosition({x:e.clientX,y:e.clientY}),index);}}>
    <MiniMap pannable zoomable nodeColor={n=>({step:'#a6b4c4',module:'#73a6dc',condition:'#e5ac70',structure:'#94a1a7',target:'#79c4a4'})[(n as Tile).data.row.family]} maskColor="#15202a99"/><Controls showInteractive={false}/><Background color="#526574" gap={20}/>
  </ReactFlow></div>;
}
