import {useLayoutEffect,useState} from 'react';
import {applySolution,solveSketch} from '../../app/pattern/constraints';
import {needsBackgroundCalculation,type Jobs} from '../../app/pattern/tasks';
import {usePatternJob} from './usePatternJob';
import {createVariable,removeVariable,renameVariable} from '../../app/pattern/nodeCommands';
import {arity,idFor,type Constraint,type EditorProps,type PatternDocument,type Relation,type Scalar,type Variable} from '../../app/pattern/model';
import {Choice,Field,Section,TextField,explain,fmt,scalarInput} from './PatternFields';

const labels:Record<Relation,string>={
  distance:'距离',horizontal:'水平',vertical:'竖直',coincident:'重合',collinear:'共线',angle:'角度',
  cocircular:'共圆',equalLength:'等长',parallel:'平行',perpendicular:'垂直',symmetric:'轴对称',equalAngle:'等角',
};
const hints:Partial<Record<Relation,string>>={
  cocircular:'由 A、B、C 定圆，D 在圆上。',angle:'∠ABC，顶点为 B，范围 0° 至 180°。',
  symmetric:'A、B 关于直线 CD 对称。',equalAngle:'∠ABC 和 ∠DEF 相等。',
  distance:'AB 的长度，0 表示两点重合。',
};
export const pointName=(doc:PatternDocument,id:string)=>'P'+(doc.points.findIndex(p=>p.id===id)+1);

function AddRelation({doc,commit,selection}:EditorProps){
  const [kind,setKind]=useState<Relation>(selection.length===3?'collinear':selection.length===4?'equalLength':selection.length===6?'equalAngle':'distance');
  const [points,setPoints]=useState(selection);
  const [value,setValue]=useState<Scalar>(1);
  const order='ABCDEF'.slice(0,arity[kind]).split('');
  const target=kind==='distance'||kind==='angle';
  function add(){
    const constraint:Constraint={id:idFor('c'),kind,points:points.slice(0,order.length),...target?{value}:{}};
    commit({...doc,constraints:[...doc.constraints,constraint]});
  }
  return <>
    <Choice label="约束类型" options={labels} value={kind} onValue={kind=>{
      setKind(kind);
      setValue(kind==='angle'?90:1);
    }}/>
    <div className="pi-points">
      {order.map((letter,i)=><label key={letter}>{letter}
        <select aria-label={'约束点 '+letter} value={points[i]??''} onChange={e=>{
          const next=[...points];next[i]=e.target.value;setPoints(next);
        }}>
          <option value="">选点</option>
          {doc.points.map((point,j)=><option key={point.id} value={point.id}>P{j+1}</option>)}
        </select>
      </label>)}
    </div>
    <small>{hints[kind]??(order.length===4?'按 AB、CD 两条线段的顺序选点。':'按画布选点顺序填入，可更改点位。')}</small>
    {target&&<Field label={kind==='distance'?'距离':'角度 (°)'} value={value} onValue={setValue}/>}
    <button type="button" aria-label="添加约束" disabled={order.some((_,i)=>!doc.points.some(p=>p.id===points[i]))} onClick={add}>添加约束</button>
  </>;
}

function Inverse({doc,commit}:EditorProps){
  const vars=doc.variables.filter(v=>typeof v.value==='number');
  const [name,choose]=useState('');
  const [request,search]=useState<Jobs['inverse']['input']>();
  const variable=vars.find(v=>v.name===name)??vars[0];
  const result=usePatternJob('inverse',request?.doc===doc&&request.name===variable?.name?request:undefined);
  useLayoutEffect(()=>{search(undefined);},[doc]);
  if(!variable)return <small>给点坐标或约束目标填入变量名，可反求变量。</small>;
  const bounded=variable.min!==undefined&&variable.max!==undefined&&variable.min<variable.max;
  return <div className="pi-sub">
    <label className="pi-field"><span>反求变量</span>
      <select aria-label="反求变量" value={variable.name} onChange={e=>{choose(e.target.value);search(undefined);}}>
        {vars.map(v=><option key={v.name}>{v.name}</option>)}
      </select>
    </label>
    {bounded?<small>在 [{variable.min}, {variable.max}] 内满足全部约束。数值坐标固定，公式联动。</small>
      :<small>请先在变量中设置上、下界。</small>}
    {result.pending?<button type="button" onClick={result.stop}>停止反求</button>:
      <button type="button" aria-label="查找候选" disabled={!bounded} onClick={()=>search({doc,name:variable.name})}>查找候选</button>}
    {result.error&&<small role="status">{result.error}</small>}
    {result.value&&<>
      <small>{result.value.length} 个候选满足约束，区间内可能还有其他解。应用后另查母网。</small>
      {result.value.map((item,i)=><button type="button" key={i} title={String(item.values[variable.name])}
        aria-label={'应用候选 '+(i+1)+'，'+variable.name+' = '+item.values[variable.name]}
        onClick={()=>{commit(applySolution(doc,item));search(undefined);}}>
        {fmt(item.values[variable.name])} · 残差 {item.residual.toExponential(1)}
      </button>)}
    </>}
  </div>;
}

export function Relations(props:EditorProps&{dof?:number;residual?:number}){
  const {doc,selection,commit,select,dof,residual,notice}=props;
  const points=selection.filter(id=>doc.points.some(p=>p.id===id));
  const [adding,setAdding]=useState(false);
  const [request,start]=useState<Jobs['solve']['input']>();
  const solving=usePatternJob('solve',request?.doc===doc?request:undefined);
  useLayoutEffect(()=>{
    if(!request||solving.pending)return;
    if(request.doc===doc){
      if(solving.value)commit(solving.value);
      else if(solving.error)notice(solving.error);
    }
    start(undefined);
  },[doc,request,solving.pending,solving.value,solving.error]);
  function solve(){
    if(needsBackgroundCalculation(doc)){start({doc,pinned:[]});return;}
    try{
      const solution=solveSketch(doc);
      commit(applySolution(doc,solution));
    }catch(err){notice(explain(err));}
  }
  function change(id:string,patch?:{value:Scalar}){
    const constraints=patch?doc.constraints.map(c=>c.id===id?{...c,...patch}:c):doc.constraints.filter(c=>c.id!==id);
    commit({...doc,constraints});
  }
  return <Section label={'几何约束 · '+doc.constraints.length} icon="measurement"
    extra={doc.points.length>=2&&points.length<2&&<button type="button" className="pi-link" aria-label={adding?'收起选点':'新建约束'} onClick={()=>setAdding(!adding)}>{adding?'收起选点':'新建约束'}</button>}>
    {doc.points.length<2?<small>绘制两个点后，按住 Shift 依次选点。</small>:
      (points.length>=2||adding)&&<AddRelation {...props} key={JSON.stringify(points)} selection={points}/>}
    {doc.constraints.map((c,i)=><div key={c.id} className="pi-sub">
      <div className="pi-row">
        <button type="button" className="pi-link" aria-label={'选择'+labels[c.kind]+'约束 '+(i+1)+' 的关联点'} title="在画布中选择关联点" onClick={()=>select([...new Set(c.points)])}>
          {labels[c.kind]} · {c.points.map(id=>pointName(doc,id)).join(' → ')}
        </button>
        <button type="button" className="pi-link" aria-label={'移除'+labels[c.kind]+'约束 '+(i+1)} onClick={()=>change(c.id)}>移除</button>
      </div>
      {c.value!==undefined&&<Field label={c.kind==='angle'?'目标角 (°)':'目标距离'} ariaLabel={'约束 '+(i+1)+' 目标'+labels[c.kind]} value={c.value} onValue={value=>change(c.id,{value})}/>}
    </div>)}
    {!!doc.constraints.length&&<>
      {dof!==undefined&&<small>{dof>0?'欠约束 · 剩余 '+dof+' 个自由度':'自由度 0'}{residual!==undefined?' · 残差 '+residual.toExponential(2):''}</small>}
      {solving.pending?<button type="button" onClick={solving.stop}>停止应用</button>:
        <button type="button" aria-label="求解并应用约束" onClick={solve}>求解并应用约束</button>}
      <Inverse {...props}/>
    </>}
  </Section>;
}

export function Variables({doc,commit,notice}:EditorProps){
  function add(){
    let i=1;
    while(doc.variables.some(v=>v.name==='t'+i))i++;
    try{commit(createVariable(doc,{name:'t'+i,value:1}));}catch(err){notice(explain(err));}
  }
  function change(variable:Variable,patch:Partial<Variable>){
    const updated={...variable,...patch};
    if(updated.min===undefined)delete updated.min;
    if(updated.max===undefined)delete updated.max;
    commit({...doc,variables:doc.variables.map(v=>v===variable?updated:v)});
  }
  return <Section label="变量与公式" icon="nodes" extra={<button type="button" className="pi-link" aria-label="添加变量" onClick={add}>添加变量</button>}>
    {doc.variables.map(v=><div key={v.name} className="pi-sub">
      <div className="pi-row">
        <TextField label={'变量名 '+v.name} value={v.name} onValue={name=>commit(renameVariable(doc,v.name,name))}/>
        <button type="button" className="pi-link" aria-label={'删除变量 '+v.name} onClick={()=>{
          try{commit(removeVariable(doc,v.name));}catch(err){notice(explain(err));}
        }}>删除</button>
      </div>
      <Field label="值或公式" ariaLabel={v.name+' 值或公式'} value={v.value} onValue={value=>change(v,{value})}/>
      <div className="pi-pair">
        {(['min','max'] as const).map(bound=>{
          const label=bound==='min'?'下界':'上界';
          return <label key={bound}>{label}<TextField label={v.name+' '+label} placeholder="不限"
            value={String(v[bound]??'')} onValue={raw=>{
              const n=raw?scalarInput(raw):undefined;
              if(typeof n==='string')throw Error('变量范围需要数值。');
              change(v,{[bound]:n});
            }}/></label>;
        })}
      </div>
    </div>)}
    <small>可在参数中输入公式，如 2 * {doc.variables[0]?.name??'t1'} 或 sin(30)。角度以度为单位。</small>
  </Section>;
}
