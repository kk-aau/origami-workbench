import {createContext,useContext,useEffect,useMemo,useRef,useState} from 'react';
import {Background,Controls,Handle,MiniMap,Position,ReactFlow,ReactFlowProvider,useReactFlow,useUpdateNodeInternals,
  type Connection,type Edge,type Node,type NodeChange,type NodeProps} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import '../../ui/workbenchPanels.css';
import {evaluateScalar} from '../../app/pattern/expressions';
import {nodeLayout} from '../../app/pattern/nodeLayout';
import type {EditorProps,PatternDocument,XY} from '../../app/pattern/model';
import {changeOperation,connectPort,createVariable,disconnectPort,editPort,moveNodes,operationFormula,operations,
  patternGraph,reconnectPort,removeVariable,renameVariable,unbindPort,type Item,type Link,type Operation,type Port} from '../../app/pattern/nodeCommands';
import {FieldsContext,TextField,explain,fmt,scalarInput} from './PatternFields';
import './PatternNodes.css';

type Card=Node<{item:Item},'parameter'>;
type Wire=Edge<{link:Link}>;
type Positions=Record<string,XY>;
type Editor=Pick<EditorProps,'doc'|'values'|'notice'> & {apply:(action:()=>PatternDocument)=>void};
const EditorContext=createContext<Editor>(null!);
const operators=Object.keys(operations) as Operation[];
const fitOptions={padding:.12,maxZoom:1.05};
const labels={
  'controls.ariaLabel':'节点视图','controls.zoomIn.ariaLabel':'放大','controls.zoomOut.ariaLabel':'缩小',
  'controls.fitView.ariaLabel':'适合视图','minimap.ariaLabel':'节点小地图','handle.ariaLabel':'连接端口',
  'node.a11yDescription.default':'按回车选中，方向键移动，删除键移除变量。',
  'edge.a11yDescription.default':'按回车选中，删除键断开。',
  'node.a11yDescription.ariaLiveMessage':({x,y}:XYPosition)=>'节点位置 '+x+'，'+y
};
type XYPosition={x:number;y:number};
// React Flow looks up handles with a quoted attribute selector. Geometry IDs
// come from the file, so encode selector delimiters at the view boundary only.
const flowId=(id:string)=>id.replace(/[%\\"]/g,encodeURIComponent);

function PortRow({item,port}:{item:Item;port:Port}){
  const {doc,values,apply}=useContext(EditorContext);
  const {value,key,inactive}=port;
  const disabled=inactive||item.locked;
  const label=item.title+' '+port.label;
  const formula=typeof value==='string';
  let result:string|undefined;
  if(formula){
    try{result=fmt(evaluateScalar(value,values));}catch{result='待检查';}
  }
  const candidates=doc.variables.filter(v=>v!==item.variable);
  return <div className={'pn-port nodrag'+(formula?' pn-bound':'')}>
    <Handle type="target" position={Position.Left} id={key} isConnectable={!disabled} title={'输入 · '+label}/>
    <span title={label}>{port.label}</span>
    <TextField label={label} value={String(value)} disabled={disabled} hint={formula?value+' = '+result:'输入数值或公式'}
      onValue={text=>apply(()=>{
        const next=scalarInput(text);
        if(formula&&typeof next==='number')throw Error('请先断开关联，再输入数值。');
        return editPort(doc,item.id,key,next);
      })}/>
    {formula?<button type="button" disabled={item.locked} aria-label={'解除 '+label+' 关联'} title={'断开并保留 '+result}
      onClick={()=>apply(()=>unbindPort(doc,item.id,key))}>断开</button>:
      <select aria-label={'绑定 '+label} value="" title={candidates.length?'选择变量或运算结果':'请先创建变量或运算'}
        disabled={!candidates.length||disabled}
        onChange={e=>apply(()=>connectPort(doc,{source:e.target.value,target:item.id,port:key}))}>
        <option value="" disabled>绑定</option>
        {candidates.map(v=><option key={v.name} value={v.name}>{v.name} · {fmt(values[v.name])}</option>)}
      </select>}
    {formula&&<small title={value+' = '+result}>{inactive?'已停用':'= '+result}</small>}
  </div>;
}

function ParameterNode({data:{item},id}:NodeProps<Card>){
  const {doc,values,apply}=useContext(EditorContext);
  const {variable,op,ports}=item;
  const refresh=useUpdateNodeInternals();
  // Let React Flow measure all cards together on mount. A per-card refresh
  // would consume the initial fit request with only one measured card.
  const signature=ports.map(p=>p.key).join(',');
  const lastPorts=useRef(signature);
  useEffect(()=>{
    if(lastPorts.current!==signature)refresh(id);
    lastPorts.current=signature;
  },[refresh,id,signature]);
  return <div className={'pn-card '+(op?'pn-op':variable?'pn-variable':'pn-target')}>
    <div className="pn-head">
      {variable?<><span title="拖动标题移动节点">{op?operations[op]:'变量'}</span>
        <div className="nodrag">
          <TextField label={'节点名称 '+item.title} hint="改名并同步更新所有引用" value={variable.name}
            onValue={name=>apply(()=>renameVariable(doc,variable.name,name))}/>
        </div>
        <button type="button" className="nodrag" title="移除节点" aria-label={'删除节点 '+item.title}
          onClick={()=>apply(()=>removeVariable(doc,variable.name))}>×</button>
      </>:<strong title={item.title}>{item.title}</strong>}
    </div>
    {ports.map(port=><PortRow item={item} port={port} key={port.key}/>)}
    {variable&&<div className="pn-out">
      {op?<select className="nodrag" aria-label={'运算方式 '+item.title} value={op}
        onChange={e=>apply(()=>changeOperation(doc,item.title,e.target.value as Operation))}>
        {operators.filter(key=>key.length===op.length).map(key=><option key={key} value={key}>{operations[key]} {key}</option>)}
      </select>:<span>输出</span>}
      <b title={String(values[item.title]??'待检查')}>{fmt(values[item.title])}</b>
      <Handle type="source" position={Position.Right} id="out" title={'输出 · '+item.title}/>
    </div>}
  </div>;
}
const nodeTypes={parameter:ParameterNode};

function connection(c:Connection):Link{
  if(!c.source.startsWith('v:')||c.sourceHandle!=='out'||!c.targetHandle)throw Error('请从输出端连接到输入端。');
  return {source:c.source.slice(2),target:decodeURIComponent(c.target),port:c.targetHandle};
}

function Graph({doc,mesh,commit,notice,values,select,selection}:EditorProps){
  const flow=useReactFlow<Card,Wire>();
  const {items,links}=useMemo(()=>patternGraph(doc,mesh),[doc,mesh]);
  const byId=useMemo(()=>new Map(items.map(i=>[i.id,i])),[items]);
  const {positions:layout,connected}=useMemo(()=>nodeLayout(items,links,doc.layout),[items,links,doc.layout]);
  const linkedNodes=useMemo(()=>[...connected].map(id=>({id:flowId(id)})),[connected]);
  const [sizes,setSizes]=useState<Record<string,{width:number;height:number}>>({});
  const [preview,setPreview]=useState<Positions>({});
  const [selected,setSelected]=useState<string>();
  const [wire,setWire]=useState<string>();
  const [op,setOp]=useState<Operation>('+');
  const [miniMap,setMiniMap]=useState(true);
  const gesture=useRef<PatternDocument|null|undefined>(undefined);
  const focus=useRef<string|undefined>(undefined);
  const nodes=useMemo<Card[]>(()=>items.map(item=>{
    const [x,y]=preview[item.id]??layout[item.id];
    return {id:flowId(item.id),type:'parameter',position:{x,y},data:{item},measured:sizes[item.id],
      ariaLabel:item.title,selected:item.id===selected||(!selected&&!wire&&!!item.point&&selection.includes(item.point))};
  }),[items,layout,preview,sizes,selected,wire,selection]);
  const edges=useMemo<Wire[]>(()=>links.map(link=>{
    const {source,target,port}=link,id=JSON.stringify([source,target,port]);
    const item=byId.get(target)!;
    const from='v:'+source;
    const [x,y]=preview[from]??layout[from],[tx,ty]=preview[target]??layout[target];
    // Descend in the gap after the source when a connection skips over
    // the operation column, keeping it clear of the operator's input ports.
    const bypass=tx-x>450&&ty-y>90;
    return {id,source:from,target:flowId(target),sourceHandle:'out',targetHandle:port,data:{link},selected:id===wire,
      ...(bypass?{type:'smoothstep',pathOptions:{stepPosition:0,borderRadius:12}}:{}),
      ariaLabel:source+' → '+item.title+' '+item.ports.find(p=>p.key===port)?.label};
  }),[byId,links,wire,layout,preview]);
  const active=edges.find(e=>e.id===wire);
  const variable=items.find(i=>i.id===selected)?.variable;
  function apply(action:()=>PatternDocument){
    try{commit(action());}catch(err){notice(explain(err));}
  }
  function choose(id?:string){
    setSelected(id);setWire(undefined);
    const point=items.find(i=>i.id===id)?.point;
    select(point?[point]:[]);
  }
  function locate(id:string){
    choose(id);
    void flow.fitView({...fitOptions,nodes:[{id:flowId(id)}]});
  }
  function add(operation?:Operation){
    const prefix=operation?operations[operation]:'变量';
    let index=1;
    while(doc.variables.some(v=>v.name===prefix+index))index++;
    const name=prefix+index;
    apply(()=>{
      const next=createVariable(doc,{name,value:operation?operationFormula(operation):1});
      focus.current='v:'+name;
      choose(focus.current);
      return next;
    });
  }
  useEffect(()=>{
    const id=focus.current;
    if(!id||!sizes[id])return;
    focus.current=undefined;
    void flow.fitView({...fitOptions,nodes:items.length>9?[{id}]:undefined});
  },[flow,sizes,items]);
  function cancel(){
    if(gesture.current){gesture.current=null;setPreview({});}
  }
  useEffect(()=>{
    window.addEventListener('blur',cancel);
    window.addEventListener('pointercancel',cancel);
    return ()=>{window.removeEventListener('blur',cancel);window.removeEventListener('pointercancel',cancel);};
  },[]);
  function changed(changes:NodeChange<Card>[]){
    const moved:Positions={},measured:typeof sizes={};
    let dragging=false;
    for(const c of changes){
      if(c.type==='dimensions'&&c.dimensions)measured[decodeURIComponent(c.id)]=c.dimensions;
      if(c.type==='select'&&c.selected)choose(decodeURIComponent(c.id));
      if(c.type==='position'&&c.position){
        moved[decodeURIComponent(c.id)]=[c.position.x,c.position.y];
        dragging=!!c.dragging;
      }
    }
    if(Object.keys(measured).length)setSizes(prev=>({...prev,...measured}));
    if(!Object.keys(moved).length)return;
    if(dragging){
      if(gesture.current===doc)setPreview(moved);
      return;
    }
    setPreview({});
    if(gesture.current===undefined||gesture.current===doc)apply(()=>moveNodes(doc,{...layout,...moved}));
    gesture.current=undefined;
  }
  function remove(){
    if(active)apply(()=>disconnectPort(doc,active.data!.link));
    else if(variable)apply(()=>removeVariable(doc,variable.name));
  }
  return <FieldsContext.Provider value={{notice,values}}>
    <EditorContext.Provider value={{doc,values,apply,notice}}>
    <div className="pattern-nodes wb-fields" onKeyDown={event=>{
      if(event.target instanceof HTMLElement&&event.target.closest('input,select,button'))return;
      if(event.key==='Escape'){cancel();choose();}
      if(event.key==='Delete'||event.key==='Backspace'){
        event.preventDefault();event.stopPropagation();remove();
      }
    }}>
      <div className="pn-toolbar">
        <button type="button" onClick={()=>add()}>＋ 变量</button>
        <select aria-label="运算类型" value={op} onChange={e=>setOp(e.target.value as Operation)}>
          {operators.map(key=><option value={key} key={key}>{operations[key]} {key}</option>)}
        </select>
        <button type="button" onClick={()=>add(op)}>＋ 运算</button>
        <select aria-label="定位节点" value="" disabled={!items.length} onChange={e=>locate(e.target.value)}>
          <option disabled value="">定位节点</option>
          {items.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <button type="button" disabled={!links.length} title="显示所有连线和两端节点"
          onClick={()=>void flow.fitView({...fitOptions,nodes:linkedNodes})}>定位联动</button>
        <button type="button" disabled={!items.length} onClick={()=>{
          apply(()=>moveNodes(doc,nodeLayout(items,links,{}).positions));
          requestAnimationFrame(()=>void flow.fitView({...fitOptions,nodes:links.length?linkedNodes:undefined}));
        }}>整理布局</button>
        <button type="button" aria-pressed={miniMap} onClick={()=>setMiniMap(!miniMap)}>小地图</button>
        {active?<button type="button" title={active.ariaLabel} onClick={remove}>断开连线</button>:
          <small>从右侧输出拖向左侧输入，也可点「绑定」</small>}
      </div>
      <div className="pn-surface">
        <ReactFlow<Card,Wire> nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView
          fitViewOptions={links.length?{...fitOptions,nodes:linkedNodes}:
            {...fitOptions,minZoom:.62,nodes:nodes.length>9?nodes.slice(0,5):undefined}} minZoom={.06} maxZoom={2.5}
          onlyRenderVisibleElements={items.length>50} ariaLabelConfig={labels}
          deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null} zoomOnDoubleClick={false}
          onNodesChange={changed} onNodeDragStart={()=>{gesture.current=doc;}}
          onEdgesChange={changes=>{
            for(const c of changes)if(c.type==='select'&&c.selected){choose();setWire(c.id);}
          }}
          onPaneClick={()=>choose()} onNodeClick={(_,node)=>choose(node.data.item.id)}
          onConnect={c=>apply(()=>connectPort(doc,connection(c)))}
          onReconnect={(edge,c)=>apply(()=>reconnectPort(doc,edge.data!.link,connection(c)))}
          onEdgeDoubleClick={(_,edge)=>apply(()=>disconnectPort(doc,edge.data!.link))}>
          <Background color="var(--line)" gap={18} size={1.2}/>
          <Controls showInteractive={false} fitViewOptions={fitOptions}/>
          {miniMap&&<MiniMap position="bottom-left" pannable zoomable nodeColor="var(--accent)" maskColor="var(--pn-mask)"/>}
        </ReactFlow>
        {!items.length&&<p>添加变量或运算，切换折法或绘制点后即可绑定。</p>}
      </div>
    </div>
    </EditorContext.Provider>
  </FieldsContext.Provider>;
}

export default function PatternNodes(props:EditorProps){
  return <ReactFlowProvider><Graph {...props}/></ReactFlowProvider>;
}
