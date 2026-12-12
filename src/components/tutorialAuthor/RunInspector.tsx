import {useMemo,useState} from 'react';
import type {ComposerNode,Wire} from '../../tutorial/author/graph';
import type {DebugAction,Detail,RunHeader} from '../../tutorial/author/runView';

export interface RunDisplay {header:RunHeader;rows:Detail[]}
const labels:Record<string,string>={
 active:'运行中',idle:'等待工作台启动',entering:'正在进入',saving:'正在确认保存',paused:'已暂停',blocked:'受阻',stopped:'已退出',finished:'已结束',
 starting:'启动中',waiting:'等待',delayed:'延时',completed:'完成',skipped:'已跳过','debug-skipped':'调试跳过',back:'回看',replay:'重播',retry:'重试',error:'错误',exited:'纠错退出',
 true:'满足',false:'未满足',unknown:'值未知',available:'已产生',matched:'检测满足',resolved:'已解析',step:'步骤',edge:'已走连线',visit:'转换',guard:'分支判断',
 module:'模块',condition:'条件',slot:'结果槽',member:'集合成员',diagnostic:'诊断',lease:'视觉租约',target:'目标',preview:'预览',debug:'调试',trial:'试播草稿',learn:'正式学习',
 'not-ready':'视口未就绪，请展开工作区对应工具或视口','missing':'当前目标不可用，请核对前序产出或重新绑定','ambiguous':'目标有多个匹配，请重新绑定','hidden':'控件当前隐藏，请展开对应菜单或面板后重试','invalid':'目标已失效，请检查来源和定义','timeout':'工作区准备超时，请检查窗口后重试','route':'路由未确认，请核对条件值、出口或访问上限','event-budget':'本步输入已达预算，请重新进入本步',
 'stale':'工程版本已改变，请在工作台确认后重试','unsupported':'当前工作区缺少该能力','save':'进度保存失败，请保留练习窗口并重试','navigation':'请返回本步要求的工作区','module-failed':'模块执行失败，请检查绑定和真实业务结果',
 sequence:'按顺序',leaf:'检测结果',not:'取反',all:'全部满足',any:'任一满足',range:'范围',compare:'比较'
};
const buttons:Record<DebugAction,string>={pause:'暂停运行',resume:'继续运行',observe:'单步观察',back:'回看上一步',replay:'重播本步',retry:'重试本步','debug-skip':'调试跳过',stop:'停止播放'};
const t=(v:string)=>labels[v]??v;
export function origin(id:string):string{
 if(!id.startsWith('instance/'))return id;
 try{const parts:unknown=JSON.parse(id.slice(9));if(Array.isArray(parts)&&parts.length>=3&&parts.every(p=>typeof p==='string'))return parts[parts.length-1] as string;}catch{/* Non-instance IDs retain their original identity. */}
 return id;
}
export function runMarks(display:RunDisplay){
 const {header,rows}=display,nodes=new Map<string,string>(),edgeCounts=new Map<string,number>(),linearEdges=new Map<string,number>(),visits=new Map<string,number>();
 for(const row of rows){
   const step=origin(row.step);
   if(row.kind==='visit'){
     if(!row.id&&row.value&&['completed','skipped','debug-skipped'].includes(row.state)){const key=JSON.stringify([row.step,row.value]);linearEdges.set(key,(linearEdges.get(key)??0)+1);}
     visits.set(step,(visits.get(step)??0)+1);nodes.set('step/'+step,t(row.state)+' · '+visits.get(step)+' 次转换');
   } else if(row.kind==='edge')edgeCounts.set(origin(row.id),(edgeCounts.get(origin(row.id))??0)+row.count);
   else if(row.kind==='target'&&row.step===header.step)nodes.set('target/'+row.id,'已解析');
   else if(row.kind==='slot')nodes.set('target/'+row.id,'已产生 · '+row.count+' 条折痕');
   else if(row.kind==='module'&&row.step===header.step)nodes.set('module/'+origin(row.id),t(row.state));
   else if(row.kind==='condition'&&row.step===header.step)nodes.set('condition/'+step+'/'+row.id,t(row.state)+(row.value==='sequence'?' · 游标 '+row.count:''));
   else if(row.kind==='diagnostic'&&row.id)nodes.set('diagnostic/'+origin(row.id),'有诊断');
 }
 if(header.step)nodes.set('step/'+origin(header.step),t(header.status)+(header.visit?' · 访问 '+header.visit:''));
 return {
   step:(id:string)=>nodes.get('step/'+id),
   node:(row:ComposerNode)=>row.family==='step'?nodes.get('step/'+row.stepId):row.family==='condition'?nodes.get('condition/'+row.stepId+'/'+(row.occurrence??[]).join('.')):row.moduleId?nodes.get('module/'+row.moduleId)??nodes.get('diagnostic/'+row.moduleId):row.targetId?nodes.get('target/'+row.targetId)??nodes.get('diagnostic/'+row.targetId):undefined,
   edge:(wire:Wire)=>{
     const count=edgeCounts.get(wire.id);if(count||wire.kind!=='order')return count;
     const from=JSON.parse(wire.from.node),to=JSON.parse(wire.to.node);
     return linearEdges.get(JSON.stringify([from[1],to[1]]));
   }
 };
}
export function RunInspector({display,stale,control,locate,busy}:{display:RunDisplay;stale:boolean;control:(action:DebugAction)=>void;locate:(row:Detail)=>void;busy:boolean}){
 const {header,rows}=display,[page,setPage]=useState(0),[kind,setKind]=useState('');
 const filtered=useMemo(()=>kind?rows.filter(r=>r.kind===kind):rows,[kind,rows]),offset=Math.min(page,Math.max(0,Math.ceil(filtered.length/20)-1))*20;
 return <section className="author-run-inspector" aria-label="运行调试">
 <div role="status">{t(header.mode)} · {t(header.status)}{header.entry?' · 步骤访问 '+header.entry:''} · 计时器 {header.timers}{stale&&' · 运行的是旧快照'}</div>
 <div>{header.actions.map(a=><button key={a} disabled={busy||stale&&a!=='stop'} onClick={()=>control(a)}>{buttons[a]}</button>)}</div>
 <details><summary>运行记录 · {rows.length<header.count?rows.length+' / ':''}{header.count}</summary><label>记录类型<select value={kind} onChange={e=>{setKind(e.target.value);setPage(0);}}><option value="">全部记录</option>{[...new Set(rows.map(r=>r.kind))].map(k=><option value={k} key={k}>{t(k)}</option>)}</select></label>
 <ol start={offset+1}>{filtered.slice(offset,offset+20).map((r,i)=><li key={i} data-record-kind={r.kind} data-record-step={r.step} data-record-id={r.id} data-record-state={r.state} data-record-value={r.value}><strong>{t(r.kind)} · {t(r.state)}</strong> {t(r.value)} {r.count>1&&'×'+r.count} <small>{r.step} {r.id}</small> {(r.step||r.id)&&!stale&&<button onClick={()=>locate(r)}>定位</button>}</li>)}</ol>
 <button disabled={!offset} onClick={()=>setPage(offset/20-1)}>上一页</button> <span>{offset+Math.min(filtered.length-offset,20)} / {filtered.length}</span> <button disabled={offset+20>=filtered.length} onClick={()=>setPage(offset/20+1)}>下一页</button>
 <button onClick={()=>void navigator.clipboard.writeText(JSON.stringify({mode:header.mode,status:header.status,visit:header.visit,records:rows.filter(r=>r.kind==='diagnostic').map(r=>({code:r.value,kind:r.kind}))}))}>复制诊断</button>
 </details></section>;
}
