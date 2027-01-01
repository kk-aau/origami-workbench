import {useState} from 'react';
import {group22,symmetryLabels,type Query22,type Symmetry22} from '../../app/explori/protocol';

interface Props{
  value:Query22;onChange:(next:Query22)=>void;disabled:boolean;
  count?:Record<string,number>;width:number;setWidth:(next:number)=>void;
  live:boolean;setLive:(v:boolean)=>void;
}
const modes:Symmetry22[]=['diag','book','none'];
const sizes=[2,3,4,5];
const keys=sizes.flatMap(n=>modes.map(mode=>group22(n,mode)));

function Numeric({title,value,max,onChange,mm=false}:{
  title:string;value:number;max:number;onChange:(n:number)=>void;mm?:boolean;
}){
  const [input,edit]=useState<string>();
  const n=Number(input);
  const invalid=input!==undefined&&(!Number.isFinite(n)||n<=0||n>max||(!mm&&!Number.isSafeInteger(n)));
  return <label className="ex-field"><span>{title}</span>
    <input type="number" aria-label={title} aria-invalid={invalid} title={mm?'以毫米计的方纸边长':'1 到 '+max+' 的整数'}
      min={mm?Number.MIN_VALUE:1} max={max} step={mm?'any':1} value={input??value}
      onChange={e=>edit(e.currentTarget.value)}
      onBlur={()=>{
        if(!invalid&&input!==undefined&&n!==value)onChange(n);
        edit(undefined);
      }}
      onKeyDown={e=>{
        if(e.key==='Escape'){edit(undefined);e.stopPropagation();}
        if(e.key==='Enter'&&!e.nativeEvent.isComposing)e.currentTarget.blur();
      }}/>
    {invalid&&<small role="alert">请输入{mm?'大于 0 且不超过 '+max+' 的边长':'1 到 '+max+' 的整数'}</small>}
  </label>;
}

export default function Filters({value,onChange,disabled,count,width,setWidth,live,setLive}:Props){
  const has=(k:string)=>value.groups.includes(k);
  function toggle(set:string[]){
    const remove=set.every(has);
    onChange({...value,groups:keys.filter(k=>set.includes(k)?!remove:has(k))});
  }
  const total=count&&value.groups.reduce((n,k)=>n+(count[k]??0),0);
  return <fieldset className="ex-settings" disabled={disabled}>
    <div className="ex-subhead">
      <h3>检索范围</h3>
      <button type="button" onClick={()=>toggle(keys)}>{keys.every(has)?'清空选择':'全选'}</button>
    </div>
    <div className="ex-filters" role="group" aria-label="按复杂度和布局对称筛选">
      <span>拓扑</span>
      {modes.map(m=><button type="button" key={m} onClick={()=>toggle(sizes.map(n=>group22(n,m)))}
        aria-label={'切换全部'+symmetryLabels[m]} title={symmetryLabels[m]+' · 切换整列'}>{m==='none'?'不限':symmetryLabels[m]}</button>)}
      {sizes.map(n=><div className="ex-filter-row" key={n}>
        <button type="button" aria-label={'切换拓扑 '+n} onClick={()=>toggle(modes.map(m=>group22(n,m)))}>{n}</button>
        {modes.map(m=>{
          const key=group22(n,m),active=has(key);
          return <button type="button" key={m} aria-label={'拓扑 '+n+' · '+symmetryLabels[m]} aria-pressed={active} onClick={()=>toggle([key])}
            title={'拓扑 '+n+' · '+symmetryLabels[m]+(count?' · '+(count[key]??0)+' 份':'')}>
            <span aria-hidden="true">{active?'✓':'·'}</span>{count&&<small>{count[key]??0}</small>}</button>;
        })}
      </div>)}
    </div>
    <p>已选 {count?total?.toLocaleString('zh-CN')+' 份':value.groups.length+' 组'}。对称约束作用于布局，折线可能不同。</p>
    <div className="ex-config">
      <Numeric title="返回数量" max={100} value={value.limit} onChange={limit=>onChange({...value,limit})}/>
      <Numeric title="精排数量" max={1000} value={value.pool} onChange={pool=>onChange({...value,pool})}/>
      <Numeric title="纸宽 (mm)" max={1000000} value={width} onChange={setWidth} mm/>
      <label className="ex-field"><span>自动检索</span><input type="checkbox" checked={live} onChange={e=>setLive(e.target.checked)}/></label>
    </div>
    <details>
      <summary>如何比对树形</summary>
      <p>看分叉、枝长比例和连接位置。整棵树旋转或等比放大通常不改变排名。只分割一条直枝不会增加纸尖。</p>
      <p>先比较结构特征，再对靠前的候选计入枝数差。精排数量不超过返回数量时，只按特征距离排序。</p>
      <p>计算参考 ExplOri 22.5。使用本地重建的候选库，树图留在当前设备。匹配程度不代表可平折。</p>
    </details>
  </fieldset>;
}

