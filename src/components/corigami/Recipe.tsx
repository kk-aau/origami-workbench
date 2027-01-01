import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {CoMesh,CoOperation,CoSelection,CoTree} from '../../app/corigami/protocol';
import {changeStep,draftFor,percentage,planOperation,segments,selectedStick,shapingTools,type ManualTool} from '../../app/corigami/recipe';
import {rootedBranches} from '../../app/corigami/tree';
import {Icon} from '../Fields';
import './Recipe.css';

interface Props {
  tree:CoTree;
  mesh:CoMesh;
  selection:CoSelection;
  onSelect:(s:CoSelection)=>void;
  value:CoOperation[];
  onChange:(ops:CoOperation[])=>void;
  onPreview?:(ops:CoOperation[]|null)=>void;
  externalBend?:CoOperation;
  disabled:boolean;
}

const tools:ManualTool[]=['bend','narrow','crimp','reverse','pleat','curve'];
const poseRule='自动姿态须在所有启用的手动步骤之前。';
const rangeKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Home','End']);
type Draft=ReturnType<typeof draftFor>;
type Edit={id:string;target:string;automatic:boolean};
type Drag={owner:number|string;changed:boolean};

function Parameter({label,unit,min,max,text,onChange,drag,cancel,commit}:{
  label:string;unit:string;min:number;max:number;text:string;onChange:(s:string)=>void;
  drag:{current:Drag|null};cancel:()=>void;commit:(automatic:boolean)=>void;
}){
  function finish(owner:number|string){
    const active=drag.current;
    if(active?.owner!==owner)return;
    drag.current=null;
    if(active.changed)commit(true);
  }
  return <div className="co-recipe-param">
    <span>{label}</span>
    <input type="range" aria-label={label+'滑块'} min={min} max={max} value={text||min}
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0||drag.current){e.preventDefault();return;}
        drag.current={owner:e.pointerId,changed:false};
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={e=>finish(e.pointerId)}
      onPointerCancel={e=>{if(drag.current?.owner===e.pointerId)cancel();}}
      onLostPointerCapture={e=>{if(drag.current?.owner===e.pointerId)cancel();}}
      onKeyDown={e=>{
        if(!rangeKeys.has(e.key))return;
        if(!drag.current&&!e.repeat)drag.current={owner:e.key,changed:false};
        if(drag.current?.owner!==e.key)e.preventDefault();
      }}
      onKeyUp={e=>finish(e.key)}
      onChange={e=>{
        if(!drag.current)return;
        drag.current.changed=true;
        onChange(e.target.value);
      }}/>
    <label>
      <input type="number" aria-label={label} min={unit==='°'?-180:unit==='%'?0:min}
        max={unit==='°'?180:unit==='%'?100:max} step={unit==='段'?1:'any'} value={text}
        onKeyDown={e=>{
          if(e.key!=='Enter'||e.nativeEvent.isComposing)return;
          e.preventDefault();
          if(!e.repeat)commit(false);
        }}
        onChange={e=>onChange(e.target.value)}/>
      <span>{unit}</span>
    </label>
  </div>;
}

export default function Recipe({tree,mesh,selection,onSelect,value,onChange,onPreview,externalBend,disabled}:Props){
  const [draft,setDraft]=useState(()=>draftFor('bend'));
  const [editing,setEditing]=useState<Edit>();
  const editor=useRef<HTMLSelectElement>(null);
  const drag=useRef<Drag|null>(null);
  const preview=useRef<Props['onPreview']>(undefined);
  const submitted=useRef<CoOperation|null>(null);
  const fromForm=useRef<CoOperation|undefined>(undefined);
  const names=useMemo(()=>{
    const result=new Map<string,string>();
    for(const [key,{from,to}] of rootedBranches(tree))
      result.set(key,(from.name||'#'+from.id)+' → '+(to.name||'#'+to.id));
    return result;
  },[tree]);
  const selected=selectedStick(tree,selection,mesh)??'';
  // Display the gesture owned by the 3D view without replacing the sidebar
  // draft. A cancelled drag must restore the previous tool and step.
  const external=externalBend?.kind==='bend'?externalBend:undefined;
  const target=external?.target??editing?.target??selected;
  const index=value.findIndex(op=>op.id===editing?.id);
  const previous=value[index];
  const inactive=!external&&previous?.enabled===false;
  const {kind,position,angle}=external?draftFor('bend',external):draft;
  const curve=kind==='curve',inclusive=curve||kind==='pleat';
  const plan=planOperation(value,target,draft,editing?.id);
  const error=external?'':plan.error;
  const missing=target&&!names.has(target);
  const river=mesh.regions.some(r=>r.kind==='river'&&r.sticks.includes(target));
  const hint=kind==='pleat'?'半径或河道宽度至少 2 格。正角先山后谷，负角先谷后山。'
    :kind==='bend'?(river?'从河岸向内':'从瓣根向尖端')+'按格定位。角度控制转向，折度固定为 75%。'
    :curve?'优先选非根纸瓣。角度为总弯曲量。'
    :kind==='crimp'||kind==='reverse'?'优先选非根纸瓣。位置由根到尖，正负角对应相反折向。'
    :river?'从河岸向内定位，正负角对应相反折向。':'从瓣根向尖端定位，正负角对应相反折向。';
  const first=value.findIndex(op=>op.enabled);
  const pose=value.findIndex(op=>op.enabled&&op.kind==='pose');
  const canApply=!external&&!disabled&&!missing&&!!plan.changed;

  function clearPreview(){
    const notify=preview.current;
    preview.current=undefined;
    notify?.(null);
  }
  function discard(){
    if(external)return;
    drag.current=null;
    clearPreview();
    // Esc/blur cancel numeric input. The branch picker already published
    // its selection to every other view and must keep that same target.
    setDraft(previous?.kind===kind?draftFor(kind,previous):draftFor(kind));
  }
  function startNew(tool:ManualTool){
    drag.current=null;
    submitted.current=null;
    clearPreview();
    setEditing(undefined);
    setDraft(draftFor(tool));
  }
  function chooseTool(tool:ManualTool){
    if(kind===tool)return;
    // An explicit history edit may change the operator in place. Automatic
    // tracking after a drag only follows further edits to that same tool.
    if(!editing||editing.automatic){startNew(tool);return;}
    clearPreview();
    setDraft(draftFor(tool));
  }
  function update(next:Draft){
    if(disabled||external)return;
    submitted.current=null;
    setDraft(next);
    const proposal=planOperation(value,target,next,editing?.id);
    if(inactive||missing||!proposal.changed||!proposal.operations){clearPreview();return;}
    preview.current=onPreview;
    onPreview?.(proposal.operations);
  }
  function commit(automatic:boolean){
    if(!canApply||!plan.operations||!plan.op){
      if(automatic)discard();
      return;
    }
    // The controller promotes/replaces its preview when this request starts.
    preview.current=undefined;
    submitted.current=automatic?plan.op:null;
    onChange(plan.operations);
  }

  // A preview changes the display mesh only. Bind an automatic edit once
  // the matching operation actually appears in accepted document history.
  const history=JSON.stringify(value);
  const source=useRef({history,selected,mesh});
  useLayoutEffect(()=>{
    const before=source.current;
    if(external){
      // The parent already replaced any sidebar preview. An extra clear
      // callback here would race the new gesture.
      drag.current=null;
      preview.current=undefined;
      submitted.current=null;
      fromForm.current=external;
      if(before.history===history)return;
    }
    const bend=fromForm.current;
    if(!disabled||before.history!==history)fromForm.current=undefined;
    source.current={history,selected,mesh};
    if(before.history!==history){
      const expected=bend??submitted.current;
      // The release position may differ by a pixel from the last move.
      // Adopt the final values from the accepted operation only.
      const accepted=expected&&value.find(op=>op.id===expected.id&&op.kind===expected.kind&&
        op.target===expected.target&&(bend||op.at===expected.at&&op.angle===expected.angle));
      startNew(draft.kind);
      if(accepted&&accepted.kind!=='pose'&&selected===accepted.target){
        setEditing({id:accepted.id,target:accepted.target,automatic:true});
        setDraft(draftFor(accepted.kind,accepted));
      }
    }else if(before.selected!==selected&&editing?.target!==selected){
      startNew(kind);
    }else if(before.mesh!==mesh||disabled&&(drag.current||preview.current)){
      discard();
    }
  },[history,selected,mesh,disabled,external]);

  const cancel=useRef(discard);
  useLayoutEffect(()=>{cancel.current=discard;});
  useLayoutEffect(()=>{
    const doc=editor.current!.ownerDocument,win=doc.defaultView;
    const abort=()=>cancel.current();
    const hide=()=>{if(doc.hidden)abort();};
    win?.addEventListener('blur',abort);
    doc.addEventListener('visibilitychange',hide);
    return ()=>{
      win?.removeEventListener('blur',abort);
      doc.removeEventListener('visibilitychange',hide);
      clearPreview();
    };
  },[]);

  function edit(index:number){
    const op=value[index];
    if(op.kind==='pose')return;
    startNew(op.kind);
    setEditing({id:op.id,target:op.target,automatic:false});
    setDraft(draftFor(op.kind,op));
    if(names.has(op.target))onSelect({stick:op.target});
    editor.current?.focus();
  }
  function change(index:number,action:Parameters<typeof changeStep>[2]){
    const next=changeStep(value,index,action);
    if(next)onChange(next);
  }

  return <fieldset className="co-recipe" disabled={disabled||!!external} data-external={!!external} aria-label="整形工具和历史"
    onKeyDown={e=>{if(e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();discard();}}}
    onBlur={e=>{
      if(!e.target.closest('.co-recipe-param,.co-recipe-apply'))return;
      if(e.target.matches('input[type=range]')&&drag.current||
        !e.relatedTarget?.closest?.('.co-recipe-param,.co-recipe-apply'))discard();
    }}>
    <div className="co-recipe-head">
      <h2>{external?'三维弯折':editing?'编辑第 '+(index+1)+' 步':'局部整形'}</h2>
      {external?<strong>{position}% · {angle}°</strong>:editing&&<button type="button" onClick={()=>startNew(kind)}>新建操作</button>}
    </div>
    <label className="co-recipe-target">部位
      <select ref={editor} aria-label="整形部位" value={target} title={target} onChange={e=>{
        const stick=e.target.value;
        if(editing&&!editing.automatic)setEditing({...editing,target:stick});
        else startNew(kind);
        onSelect({stick});
      }}>
        <option disabled value="">选择骨枝或纸瓣</option>
        {missing&&<option disabled value={target}>失效 · {target}</option>}
        {[...names].map(([id,label])=><option key={id} value={id}>{label} · {id}</option>)}
      </select>
    </label>
    <div className="co-recipe-tools" role="group" aria-label="整形方式">
      {tools.map(tool=><button key={tool} type="button" aria-pressed={kind===tool}
        onClick={()=>chooseTool(tool)}>{shapingTools[tool].name}</button>)}
    </div>
    <Parameter label={curve?'分段':'位置'} unit={curve?'段':'%'} min={curve?2:kind==='crimp'?1:0}
      max={curve?5:inclusive?100:99} text={position} drag={drag} cancel={discard} commit={commit}
      onChange={position=>update({...draft,position})}/>
    <Parameter label="角度" unit="°" min={inclusive?-180:-179} max={inclusive?180:179}
      text={angle} drag={drag} cancel={discard} commit={commit} onChange={angle=>update({...draft,angle})}/>
    <p className="co-recipe-tip" aria-live="polite" data-error={!!error||!!missing}>
      {missing?'原骨枝已失效，请重新选择部位。':error||(inactive?'当前步骤已停用。可修改参数，启用后才会更新图形。'
        :!target?'在图中点选部位，或从上方列表选一根骨枝。':hint)}
    </p>
    <button type="button" className="primary co-recipe-apply" disabled={!canApply} onClick={()=>commit(false)}>
      {external?'正在三维视图中调整':editing?'更新第 '+(index+1)+' 步'+(previous?.enabled?'':'（已停用）'):'应用'+shapingTools[kind].name}
    </button>
    <p className="co-recipe-help">{external?'在三维视图松手或按回车确认。':editing?.automatic?'继续拖动将更新此步骤。':'松开滑块即提交，输入数值后按回车。'} Esc 取消。</p>
    <div className="co-recipe-head co-recipe-history">
      <h2>整形步骤 <small>{value.length}</small></h2>
      {value.length>0&&<button type="button" title="停用所有步骤，保留整形参数" disabled={first<0}
        onClick={()=>onChange(value.map(op=>({...op,enabled:false})))}>还原基形</button>}
    </div>
    {!value.length&&<p className="co-recipe-tip">应用后可在这里调整步骤。</p>}
    {value.some(op=>op.kind!=='pose')&&<p className="co-recipe-tip">点击步骤名称可修改部位和参数。</p>}
    <ol>
      {value.map((op,i)=>{
        const auto=op.kind==='pose',lost=!auto&&!names.has(op.target);
        const name=shapingTools[op.kind].name;
        const label=auto?'整个骨架':lost?'失效 · '+op.target:names.get(op.target);
        const summary=auto?poseRule:label+' · '+op.target+' · '+(op.kind==='curve'?segments(op.at)+' 段':percentage(op.at)+'%')+' · '+op.angle+'°';
        const lockToggle=!op.enabled&&(auto?pose>=0||(first>=0&&i>first):pose>i);
        const lockUp=op.enabled&&pose>=0&&pose===i-1;
        const lockDown=op.enabled&&auto&&!!value[i+1]?.enabled;
        const details=<><span>{i+1}. {name}{!auto&&' '+op.angle+'°'}</span><small data-error={lost}>{label}</small></>;
        return <li key={op.id} data-editing={!external&&editing?.id===op.id} data-enabled={op.enabled}>
          <input type="checkbox" checked={op.enabled} onChange={()=>change(i,'toggle')}
            disabled={lockToggle||(!op.enabled&&lost)} aria-label={'启用第 '+(i+1)+' 步'}
            title={lockToggle?poseRule:lost?'目标已失效':op.enabled?'停用':'启用'}/>
          {auto?<span className="co-recipe-step" title={summary}>{details}</span>
            :<button type="button" className="co-recipe-step" aria-label={'编辑第 '+(i+1)+' 步'+name}
              title={'点击修改 · '+summary} onClick={()=>edit(i)}>{details}</button>}
          <button type="button" disabled={!i||lockUp} title={lockUp?poseRule:'上移'}
            aria-label={'上移第 '+(i+1)+' 步'} onClick={()=>change(i,'up')}>↑</button>
          <button type="button" disabled={i===value.length-1||lockDown} title={lockDown?poseRule:'下移'}
            aria-label={'下移第 '+(i+1)+' 步'} onClick={()=>change(i,'down')}>↓</button>
          <button type="button" className="co-recipe-delete" title="删除"
            aria-label={'删除第 '+(i+1)+' 步'} onClick={()=>change(i,'delete')}><Icon name="trash"/></button>
        </li>;
      })}
    </ol>
  </fieldset>;
}
