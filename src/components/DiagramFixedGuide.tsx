import {Semantic} from './tutorialAuthor/SemanticWorkspace';
import type {DiagramProject} from '../app/diagramProject';
import './DiagramWorkflow.css';

export type FixedPickMode='paper'|'cp'|'ready';

/** This prompt never enters the project, undo stack or teaching event stream. */
export function fixedGuideOwner(project:DiagramProject,generation:number,mode:FixedPickMode){
  const step=project.steps.find(item=>item.id===project.activeStepId);
  const before=project.states.find(state=>state.id===step?.beforeId);
  const after=project.states.find(state=>state.id===step?.afterId);
  if(!step||!before||!after||mode==='ready'&&(!step.foldLink?.enabled||!step.foldLink.fixed))return null;
  return {stepId:step.id,generation,before,after,mode,fixed:step.foldLink?.fixed};
}

export type FixedGuideOwner=NonNullable<ReturnType<typeof fixedGuideOwner>>;

interface Props {
  mode:FixedPickMode;
  afterLabel:string;
  chooseCP:boolean;
  chooseMain:boolean;
  pending:boolean;
  layers:number[];
  selection?:{kind:'vertex'|'face';index:number;faces:number[]};
  selectedWrong?:boolean;
  onDismiss:()=>void;
  onPickLayer:(face:number)=>void;
  onConfirm:(face:number)=>void;
  onMode:(mode:'paper'|'cp')=>void;
  onNext:(event:Event)=>void;
  onReset:()=>void;
}

export default function DiagramFixedGuide({mode,afterLabel,chooseCP,chooseMain,pending,layers,selection,selectedWrong,onDismiss,onPickLayer,onConfirm,onMode,onNext,onReset}:Props){
  const ready=mode==='ready',inCP=mode==='cp',overlap=!ready&&!selection&&layers.length>1;
  const picked=selection&&(selection.kind==='face'?'纸面 F':'顶点 V')+(selection.index+1);
  const title=ready?'固定侧已确定':selection?'已选 '+afterLabel+' · '+picked:overlap?'这里有多层纸':inCP?'在操作后 '+afterLabel+' 选面':'哪一侧保持不动？';
  const help=ready?'下一步将保留这一侧的位置和朝向。':selection?
    (selection.faces.length>1?'选择主图中对应的参考纸层。':'确认固定后，再进入下一步。'):
    overlap?'选择保持不动的纸层。':selectedWrong?'请点操作后 CP 的纸面内部，避开折痕。':
    inCP?'点击保持不动的纸面内部，再确认固定。':'在主图移到想固定的一侧，确认高亮后点击。固定朝向只锁视角。';
  return <section className="diagram-workflow-guide" data-fixed-guide={mode} aria-label="固定侧引导">
    <div className="diagram-workflow-message" role="status" aria-atomic="true"><strong>{title}</strong><span>{help}</span></div>
    <div className="diagram-workflow-options">
      {ready?<><button type="button" disabled={pending} onClick={onReset}>重新选面</button>
        <Semantic anchor="diagram.step.next" role="control" label="进入下一步" itemKey="fixed-guide"><button type="button" disabled={pending} className="diagram-primary" onClick={e=>onNext(e.nativeEvent)}>进入下一步 →</button></Semantic></>:
        <>
          {selection?.faces.map(face=><button key={face} type="button" className="diagram-primary" disabled={pending} onClick={()=>onConfirm(face)}>
            {selection.kind==='face'?'确认固定纸面':'确认固定顶点'}{selection.faces.length>1?' · F'+(face+1):''}
          </button>)}
          {overlap&&layers.map(face=><button key={face} type="button" disabled={pending} onClick={()=>onPickLayer(face)}>固定 F{face+1}</button>)}
          {inCP&&chooseMain&&<button type="button" disabled={pending} onClick={()=>onMode('paper')}>在主图选</button>}
          {!inCP&&chooseCP&&<button type="button" disabled={pending} onClick={()=>onMode('cp')}>在操作后 CP 选</button>}
        </>}
    </div>
    <button className="diagram-workflow-dismiss" type="button" aria-label="关闭固定侧引导" title={ready?'收起引导，保留固定侧':'取消本次选面'} disabled={pending} onClick={onDismiss}>×</button>
  </section>;
}
