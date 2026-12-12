import type {Condition,Completion} from '../../tutorial/contracts';
import {catalog,type DraftModule,type DraftStep} from '../../tutorial/author/draft';
import {move} from '../../tutorial/author/commands';
import {enumNames} from './Properties';
type Mode=Completion['mode'];
const leaf=(id=''):Condition=>({op:'leaf',moduleId:id});
export function Tree({value,detectors,onChange,depth=0,graph=false}:{graph?:boolean;value:Condition;detectors:DraftModule[];onChange:(v:Condition)=>void;depth?:number}){
  const first=()=>leaf(detectors[0]?.id??'');
  const detector=value.op==='leaf'&&detectors.find(d=>d.id===value.moduleId),def=detector?catalog.registry.get(detector.type):undefined;
  const descriptor=detector&&def?.pureState?.(detector.config)?def.stateValue:undefined;
  return <div className="author-tree"><select aria-label="条件节点类型" value={value.op} onChange={e=>{const op=e.target.value as Condition['op'];onChange(op==='leaf'?first():{op,children:op==='not'?[value.op==='leaf'?value:value.children[0]??first()]:value.op==='leaf'?[value]:value.children});}}>
    <option value="leaf">检测器</option>{(graph?['all','any','sequence','not']:['all','any','sequence']).map(op=><option key={op} disabled={depth>=10} value={op}>{op==='not'?'非（实时状态）':enumNames[op]}</option>)}</select>
    {value.op==='leaf'?<><select aria-label="条件检测器" value={value.moduleId} onChange={e=>onChange(leaf(e.target.value))}><option value="">选择检测器</option>{!detectors.some(d=>d.id===value.moduleId)&&value.moduleId&&<option value={value.moduleId}>引用已失效</option>}{detectors.map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</select>{graph&&descriptor&&<><label>状态比较<select value={value.comparison?.operator??''} onChange={e=>{const op=e.target.value;onChange(op?{...value,comparison:{operator:op as import('../../tutorial/contracts').Comparison['operator'],value:descriptor.type==='number'?0:descriptor.options?.[0]??true,...(descriptor.unit?{unit:descriptor.unit}:{}),...(['between','near'].includes(op)?{upper:0}:{})}}:leaf(value.moduleId));}}><option value="">检测结果</option>{(descriptor.type==='number'?['eq','ne','lt','lte','gt','gte','between','near']:['eq','ne']).map(op=><option key={op} value={op}>{({eq:'等于',ne:'不等于',lt:'小于',lte:'不大于',gt:'大于',gte:'不小于',between:'闭区间',near:'容差'} as Record<string,string>)[op]}</option>)}</select></label>{value.comparison&&(descriptor.type==='enum'?<select aria-label="比较值" value={String(value.comparison.value)} onChange={e=>onChange({...value,comparison:{...value.comparison!,value:e.target.value}})}>{descriptor.options?.map(o=><option key={o}>{o}</option>)}</select>:<><input aria-label="比较值" type="number" value={Number(value.comparison.value)} onChange={e=>onChange({...value,comparison:{...value.comparison!,value:e.target.valueAsNumber}})}/>{value.comparison.upper!==undefined&&<input aria-label="上限或容差" type="number" value={value.comparison.upper} onChange={e=>onChange({...value,comparison:{...value.comparison!,upper:e.target.valueAsNumber}})}/>} {descriptor.unit}</>)}</>}</>:<>
    {value.children.map((c,i)=><div key={i}><Tree graph={graph} depth={depth+1} value={c} detectors={detectors} onChange={next=>onChange({...value,children:value.children.map((x,j)=>i===j?next:x)})}/><button disabled={!i} onClick={()=>{const children=value.children.slice();move(children,i,-1);onChange({...value,children});}}>条件前移</button><button onClick={()=>onChange({...value,children:value.children.filter((_,j)=>j!==i)})}>移除条件</button></div>)}
    <button disabled={value.op==='not'||depth>=10||value.children.length>=32} onClick={()=>onChange({...value,children:[...value.children,first()]})}>添加子条件</button></>}
  </div>;
}
export function Conditions({step,change,graph=false}:{graph?:boolean;step:DraftStep;change:(f:(s:DraftStep)=>void)=>void}){
  const detectors=step.modules.filter(m=>m.enabled&&catalog.registry.get(m.type).role==='detector');
  return <fieldset><legend>完成条件</legend><label>完成方式<select aria-label="完成方式" value={step.completion.mode} onChange={e=>change(s=>{
    const mode=e.target.value as Mode,old=s.completion;if('condition'in old)s.rememberedCondition=old.condition;if(old.mode==='timer')s.timerMs=old.durationMs;
    s.completion=mode==='manual'?{mode}:mode==='timer'?{mode,durationMs:s.timerMs??2000}:{mode,condition:s.rememberedCondition??leaf(detectors[0]?.id)};
  })}>{(['manual','timer','condition','hybrid'] as Mode[]).map(mode=><option key={mode} value={mode}>{enumNames[mode]}</option>)}</select></label>
    {step.completion.mode==='timer'&&<label>定时秒数<input type="number" min=".001" step=".1" value={step.completion.durationMs/1000} onChange={e=>change(s=>{s.completion={mode:'timer',durationMs:Math.round(Number(e.target.value)*1000)};})}/></label>}
    {'condition'in step.completion&&<Tree graph={graph} value={step.completion.condition} detectors={detectors} onChange={condition=>change(s=>{if('condition'in s.completion)s.completion={...s.completion,condition};})}/>}
  </fieldset>;
}
export function Timing({m,detectors,change}:{m:DraftModule;detectors:DraftModule[];change:(f:(m:DraftModule)=>void)=>void}){
  return <fieldset><legend>模块生命周期</legend><label>启动方式<select aria-label="启动方式" value={m.after!==undefined?'after':m.delayMs?'delay':'immediate'} onChange={e=>change(v=>{delete v.after;v.delayMs=e.target.value==='delay'?500:0;if(e.target.value==='after')v.after=detectors.find(d=>d.id!==m.id)?.id??'';})}><option value="immediate">立即</option><option value="delay">延时</option><option value="after" disabled={!detectors.some(d=>d.id!==m.id)}>检测成功后</option></select></label>
    {m.after!==undefined&&<label>启动依赖<select aria-label="启动依赖" value={m.after} onChange={e=>change(v=>{v.after=e.target.value;})}>{detectors.filter(d=>d.id!==m.id).map(d=><option value={d.id} key={d.id}>{d.label}</option>)}</select></label>}
    {!!m.delayMs&&<label>延时毫秒<input type="number" min={1} value={m.delayMs} onChange={e=>change(v=>{v.delayMs=Number(e.target.value);})}/></label>}
    <label>结束方式<select aria-label="结束方式" value={m.lifetime} onChange={e=>change(v=>{v.lifetime=e.target.value as DraftModule['lifetime'];})}><option value="step">本步骤结束</option><option disabled={catalog.registry.get(m.type).role!=='visual'} value="tutorial">教程结束（视觉模块）</option></select></label></fieldset>;
}
