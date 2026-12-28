import {presetModules,presetFor} from './presets';
import {controlName,recordableControl} from './recordedControls';
import type {Fields,TargetRef} from '../contracts';
import type {PracticeSource} from '../library/practice';
import {linearFlow} from '../graphFlow';
import {addSlot,bindSlot} from './slots';
import {makeStep,makeModule,checkBudget,compile,type Draft,type DraftModule,type DraftStep} from './draft';
import type {RecordingFact,RecordingStatus} from './recording';
export interface Candidate {key:number;fact:RecordingFact;name:string;text:string;detector:string;config:Fields;targets:TargetRef[];issue:string;include:boolean;producer?:number;group?:number;manual?:boolean}
export function recordingCandidates(facts:RecordingFact[],sources:PracticeSource[]):Candidate[]{
 let discontinuity=false;
 const rows:Candidate[]=[],producers=new Map<string,Candidate>();
 for(const f of facts){
  const a=f.action,src=sources.find(s=>s.workspace===f.area);if(!src)throw Error('证据缺少开始来源');
  const refs=(f.targets??[]).filter(t=>!src.from||t.kind==='ui').map(t=>({...t,documentRef:src.document}));
  let name='',text='',detector='',issue='',producer:number|undefined;let config:Fields={},include=true;
  switch(a.kind){
   case 'tool':{
    const label=f.controlLabel??controlName(refs[0]);
    name='切换'+(a.tool==='line'?'线段':a.tool==='select'?'选择':label)+'工具';
    text=a.tool==='line'?'请选择线段工具，准备确定折痕的两个端点。':'请选择「'+(a.tool==='select'?'选择':label)+'」工具。';
    if(['line','select'].includes(a.tool)){detector='core.toolState';config={tool:a.tool};}
    else if(refs.length===1&&recordableControl(refs[0])&&f.work?.after?.tool===a.tool)detector='core.clickCheck';
    else issue='此工具尚无实际状态检测';
    break;
   }
   case 'assignment':name='设置新线类型 '+a.assignment;text='设置新线类型，使接下来画出的折痕使用'+({M:'山折',V:'谷折',A:'辅助',B:'边界',F:'折痕',U:'未指定'})[a.assignment]+'。';detector='core.assignmentState';config={assignment:a.assignment,requireChange:true};break;
   case 'draw':name='绘制指定折痕';text='依次选择模型端点（'+a.a.join('，')+'）和（'+a.b.join('，')+'），提交新折痕。';detector='core.newCrease';config={x1:a.a[0],y1:a.a[1],x2:a.b[0],y2:a.b[1],assignment:a.assignment,tolerance:a.tolerance};if(!['M','V','F','A'].includes(a.assignment))issue='当前检测器不支持此新线类型';break;
   case 'selection':{name='选中刚绘制的折痕';text='切换到选择工具，选中刚才生成的全部折痕段。';detector='core.selectionCheck';const origin=producers.get(a.members[0]);if(origin?.fact.action.kind==='draw'&&origin.fact.action.members.length===a.members.length&&a.members.every(id=>producers.get(id)===origin))producer=origin.key;else{issue='此次选区未完整匹配已录制的新折痕，请重新绑定真实目标';include=false;}break;}
   case 'undo':case 'redo':name=a.kind==='undo'?'撤销操作':'重做操作';issue='历史操作未生成新的绘线证明';include=false;if(a.kind==='undo')for(const row of rows){const v=row.fact.action;if(v.kind==='draw'&&v.after===a.before){row.include=false;row.issue='绘线已被撤销';for(const id of v.members)producers.delete(id);for(const child of rows.filter(c=>c.producer===row.key)){child.include=false;child.issue='引用的绘线已撤销';}}}break;
   case 'open':case 'apply':name=a.kind==='open'?'从折序转入折痕编辑':'采用编辑区 CP';text=a.kind==='open'?'在折痕编辑中打开当前 CP，接下来将在它的副本中绘线。':'应用并返回，将编辑结果写回刚才的来源状态。';detector='core.cpTransfer';config={direction:a.kind,phase:a.phase};break;
   case 'solve':name='计算折图';text='从指定 CP 计算折图，等待几何和层序都完成。';detector='core.solvedCP';config={phase:a.phase};if(!a.solved){include=false;issue='求解未成功提交';}break;
   case 'diagram-start':case 'diagram-line':{
    const stroke=({valley:'谷线',mountain:'峰线',crease:'折痕',auxiliary:'辅助线',boundary:'边界线'} as Record<string,string>)[a.style]??'线段';
    name=a.kind==='diagram-start'?'在主图指定顶点起笔':'在主图画'+stroke;
    const effect=f.work?.after?.foldAction==='precrease'?'预折':'';
    text=a.kind==='diagram-start'?name+'。':'按引导依次点击起点和终点，画出'+effect+stroke+'。点错起点可右击取消。';
    detector=a.kind==='diagram-start'?'core.diagramLineStart':'core.diagramLine';config=a.kind==='diagram-start'?{}:{style:a.style};
    if(refs.length!==(a.kind==='diagram-start'?1:2))issue='当前纸面端点无法可靠绑定，请重新拾取';break;
   }
   case 'observation':name='观察工具栏';text='观察编辑工具栏，然后继续。';break;
   case 'activation':{
    const label=refs[0]?.locator.anchor==='diagram.step.next'?'下一步':f.controlLabel??controlName(refs[0]);
    name='点击「'+label+'」';text=name+(refs[0]?.locator.anchor==='diagram.tool.line'?'，启用两点画线。':'。');
    detector='core.clickCheck';if(refs.length!==1)issue='控件目标需要重新绑定';break;
   }
   case 'boundary':name=a.reason==='paused'?'暂停断点':a.reason==='resumed'?'恢复录制':'待配置的工程变化';issue=name;include=false;if(!['paused','resumed'].includes(a.reason))discontinuity=true;break;
  }
  if(a.kind==='draw'&&refs.length===2)text='按引导依次点击起点和终点，画出'+({V:'谷折线',M:'山折线',F:'折痕',A:'辅助线',B:'边界线',U:'线段'})[a.assignment]+'。';
  if(discontinuity&&a.kind!=='boundary'){issue='前序有未登记的工程变化，需重新录制或人工配置';include=false;}
  const row:Candidate={key:f.seq,fact:f,name,text,detector,config,issue,include,targets:refs,producer};rows.push(row);
  if(a.kind==='draw'&&!issue)for(const member of a.members)producers.set(member,row);
 }
 return rows;
}
function viewport(row:Candidate){const a=row.fact.action;
 if(a.kind==='open'||a.kind==='solve')return row.fact.work&&row.fact.viewport?row.fact.viewport:'card-'+a.phase;
 if(a.kind==='apply'||a.kind==='draw'||a.kind==='selection')return 'edit-canvas';
 return row.targets[0]?.viewportId??row.fact.viewport;
}
function bindTarget(d:Draft,t:TargetRef,name:string){
 const {id,...shape}=t,found=d.targets.find(other=>{const {id:unused,...rest}=other;return JSON.stringify(rest)===JSON.stringify(shape);});
 if(found)return found.id;const key=crypto.randomUUID();d.targets.push({...t,id:key});d.names[key]=name;return key;
}
export const maxRecordingCandidates=500;
export function recordingSummary(rows:Candidate[]){
 const chosen=rows.filter(r=>r.include);
 return {chosen:chosen.length,steps:chosen.filter(r=>!r.group).length,
  pending:chosen.filter(r=>r.issue&&!r.manual).length,excluded:rows.length-chosen.length};
}
export function generateRecording(d:Draft,rows:Candidate[],status:RecordingStatus,graph:boolean,edgeId?:string){
 if(status.phase!=='review')throw Error('必须先停止并审阅录制');
 const chosen=rows.filter(r=>r.include);if(!chosen.length||chosen.length>maxRecordingCandidates)throw Error(`请选择 1 至 ${maxRecordingCandidates} 个候选`);
 const originalFlow=d.flow,entry=originalFlow?.transitions.find(t=>t.id===edgeId&&t.trigger==='completed'&&!t.guard&&!t.onExhausted&&'end' in t.to&&t.to.end==='completed');
 if(originalFlow&&!entry)throw Error('请选择一个无条件的正常终点出口用于追加');
 const originalCount=d.steps.length;
 const needsSlots=chosen.some(r=>!r.manual&&r.producer!==undefined);
 if(needsSlots&&!graph)throw Error('引用绘图结果需要明确同意使用图 Schema 3');
 const generated=new Map<number,{step:DraftStep;detector?:DraftModule}>(),sources=new Map<string,PracticeSource>();
 for(const row of chosen){
  const src=status.sources.find(s=>s.workspace===row.fact.area);if(!src)throw Error('来源缺失');
  const view=viewport(row);const target={workspaceId:src.workspace,viewportId:view,documentRef:src.document};
  const previous=row.group?generated.get(row.group)?.step:undefined;
  if(row.group&&!previous)throw Error('合并的前一步已删除或移到后面');
  if(previous&&(previous.documentRef!==src.document||previous.viewportId!==view||row.producer!==undefined||!row.manual))throw Error('只允许将同一视口的观察说明合并到前一步');
  const step=previous??makeStep(target);if(!previous){step.name=row.name;step.practice='isolated';d.steps.push(step);}
  if(!previous&&row.fact.work)step.work=structuredClone(row.fact.work);
  const scoped=row.targets.filter(t=>t.viewportId===view),ids=scoped.map(t=>bindTarget(d,t,row.name)),dynamic=row.producer!==undefined&&!row.manual;
  const pending=row.issue&&!row.manual,name=row.manual||pending||!row.detector?'观察区域':presetFor(row.detector,row.config.direction);
  const {modules,detector}=presetModules(name,!!ids.length||dynamic);step.modules.push(...modules);
  if(step.work&&detector?.type==='core.diagramLine'){
    const feedback=makeModule('core.feedback');feedback.group=detector.group;
    feedback.config.sourceModule=detector.id;feedback.config.errorText='请核对两端、线型和折线效果，撤销重画或重播本步。';
    step.modules.push(feedback);
  }
  for(const m of modules){if(m.type==='core.text')m.config.body=row.text||row.name;if(['core.highlight','core.text','core.mouseGuide'].includes(m.type))m.targetIds=[...ids];}
  if(pending)step.authorIssue=row.issue;
  else if(detector){Object.assign(detector.config,row.config);if(['core.toolState','core.assignmentState','core.newCrease','core.selectionCheck','core.clickCheck','core.diagramLine','core.diagramLineStart'].includes(row.detector))detector.targetIds=[...ids];
    step.completion={mode:'condition',condition:{op:'leaf',moduleId:detector.id}};}
  generated.set(row.key,{step,detector});sources.set(step.id,{...src,viewports:[view]});
 }
 if(originalFlow&&entry){const chain=linearFlow(d.steps.slice(originalCount));entry.to={stepId:chain.entryStepId};originalFlow.transitions.push(...chain.transitions);}
 if(needsSlots){d.flow??=linearFlow(d.steps.filter(s=>s.enabled));for(const row of chosen.filter(r=>r.producer!==undefined&&!r.manual)){
  const source=generated.get(row.producer!),consumer=generated.get(row.key)!;if(!source?.detector||source.step===consumer.step)throw Error('动态选择依赖已删除或未生成的绘线');
  const slot=addSlot(d,source.step.id,source.detector.id);for(const m of consumer.step.modules)if(['core.highlight','core.text','core.mouseGuide','core.selectionCheck'].includes(m.type))bindSlot(d,consumer.step.id,m.id,slot.id);
 }}
 checkBudget(d);if(!d.steps.some(s=>s.authorIssue))compile(d);
 return sources;
}
