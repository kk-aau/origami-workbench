import {useMemo,useState} from 'react';
import {
  createFaceGroup,sharedFaceGroup,similarFaces,sourceFaces,updateFaceGroup,
  type GroupKey as Key,type SharedFaceGroup as Shared,
} from '../../app/pattern/fieldGroups';
import {readFaceRule} from '../../app/pattern/fieldCommands';
import {evaluateScalar,evaluateVariables} from '../../app/pattern/expressions';
import type {DesignControlsProps} from '../../app/pattern/fieldTypes';
import {Choice,Field,TextField,explain,fmt,scalarInput} from './PatternFields';

type Props={
  design:DesignControlsProps;
  indices:number[];
  start:Record<Key,number|undefined>;
  bound:Record<Key,boolean>;
};
const names={angle:'角度',scale:'缩放'};
const modes={same:'同向',alternate:'邻接交替',mirror:'镜像旋向',series:'按选择顺序递推'};
const select=(design:DesignControlsProps,indices:number[])=>design.pick(indices.map(index=>({type:'face',index})));

function sample(design:DesignControlsProps,axis:Key,seed:number,indices:number[]){
  const {doc,mesh}=design;
  try{
    const values=doc===design.base?design.values:evaluateVariables(doc.variables);
    const faces=[seed,...indices.filter(i=>i!==seed).slice(0,2)];
    return faces.map(i=>{
      const formula=readFaceRule(doc,mesh,i)[axis];
      if(formula===undefined)return '';
      const value=fmt(evaluateScalar(formula,values));
      return '面 '+(i+1)+' '+value+(axis==='angle'?'°':'');
    }).filter(Boolean).join(' · ')+(indices.length>faces.length?' …':'');
  }catch{return undefined;}
}

function SharedParameter({design,seed,axis,group}:{
  design:DesignControlsProps;seed:number;axis:Key;group:Shared;
}){
  const {min,max,name,value,indices}=group;
  const {base,mesh,preview,commit,notice}=design;
  function change(next?:number,save=false){
    if(next===undefined){preview();return;}
    try{
      const doc=updateFaceGroup(base,mesh,seed,axis,next);
      if(save)commit(doc);
      else preview(doc);
    }catch(error){
      if(!save)preview();
      notice(explain(error));
    }
  }
  // Free-form formulas may use a parameter in arbitrary units. Only offer
  // a slider when the command can establish a range for the whole group.
  const slider=!group.readonly&&min!==undefined&&max!==undefined&&max>min?
    {min,max,step:Math.min(axis==='angle'?.1:.001,(max-min)/100),preview:change}:undefined;
  const example=sample(design,axis,seed,indices);
  return <div className="pi-lock">
    <div className="pi-reading">
      <span>变量 <output>{name}</output></span>
      <button type="button" className="pi-link" aria-label={'选中'+names[axis]+'联动组'}
        onClick={()=>select(design,indices)}>选中 {indices.length} 个面</button>
    </div>
    <Field label={'共享'+names[axis]} numeric value={value} disabled={group.readonly}
      hint={'修改 '+name+' 会影响所有引用它的参数'} slider={slider} onValue={v=>change(Number(v),true)}/>
    {example&&<small>设定 · {example}</small>}
    {group.readonly&&<small>该变量由公式计算，请在变量或节点中调整。</small>}
  </div>;
}

// Keep an invalid draft visible. Blurring onto “建立联动” must never create
// a group from the value that was there before the edit.
function numberDraft(text:string){
  try{
    const value=scalarInput(text);
    if(typeof value==='number')return value;
  }catch{return undefined;}
}

function CreateGroup({design,indices,start,axis}:Omit<Props,'bound'>&{axis:Key}){
  const {base,mesh,commit,notice}=design;
  const [mode,setMode]=useState<keyof typeof modes>('same');
  const [first,setFirst]=useState<string>();
  const angle=axis==='angle',series=mode==='series';
  const [increment,setStep]=useState(angle?'1':'0.95');
  const value=first===undefined?start[axis]:numberDraft(first),step=numberDraft(increment);
  const invalid=value===undefined||(series&&step===undefined);
  const seed=indices[0]+1;
  const order=indices.slice(0,5).map(i=>i+1).join(' → ')+(indices.length>5?' …':'');
  function create(){
    try{
      const next=createFaceGroup(base,mesh,indices,{key:axis,mode,start:value,...(series?{step}:{})});
      commit(next);
    }catch(error){notice(explain(error));}
  }
  return <>
    {angle?<Choice label="联动方式" value={mode} options={modes} onValue={setMode}/>:
      <Choice label="联动方式" value={series?'series':'same'} options={{same:'统一缩放',series:modes.series}}
        onValue={next=>setMode(next)}/>}
    <label className="pi-field"><span>{angle?'基准角度 (°)':'基准缩放'}</span>
      <TextField label={angle?'基准角度 (°)':'基准缩放'} value={first??String(value??'')}
        display={value===undefined?undefined:fmt(value)} invalid={value===undefined}
        hint={'默认取母面 '+seed+' 的'+names[axis]} onValue={setFirst}/>
    </label>
    {series&&<label className="pi-field"><span>{angle?'每步增量 (°)':'每步公比'}</span>
      <TextField label={angle?'每步增量 (°)':'每步公比'} value={increment} invalid={step===undefined} onValue={setStep}/>
    </label>}
    {invalid&&<small role="alert">请输入有效的数值。</small>}
    <small>{series?'母面顺序 '+order:mode==='mirror'?'以母面 '+seed+' 为准，其余所选面反向。':
      mode==='alternate'?'所选面沿共边交替旋转，各连通区域从首选面开始。':
      '所选面共用一个'+names[axis]+'变量。'}</small>
    <button type="button" className="pi-create-group" disabled={invalid} onClick={create}>建立{names[axis]}联动</button>
  </>;
}

export default function PatternFieldGroups({design,indices,start,bound}:Props){
  const {base,mesh,notice}=design,seed=indices[0];
  const [preferred,choose]=useState<Key>('angle');
  const groups=useMemo(()=>({
    angle:sharedFaceGroup(base,mesh,seed,'angle'),
    scale:sharedFaceGroup(base,mesh,seed,'scale'),
  }),[base,mesh,seed]);
  const linked=!!(groups.angle||groups.scale);
  const [open,toggle]=useState(linked);
  const multiple=indices.length>1;
  const axis=bound.angle?'scale':bound.scale?'angle':preferred;
  function expand(source:boolean){
    try{
      const faces=(source?sourceFaces:similarFaces)(mesh,seed);
      if(faces.length<2){notice('母面 '+(seed+1)+' 没有其他'+(source?'同源实例。':'同形面。'));return;}
      select(design,faces);
    }catch(error){notice(explain(error));}
  }
  return <details className="pi-groups" open={open} onToggle={e=>toggle(e.currentTarget.open)}>
    <summary>{linked?'共享参数与选组':multiple?'面组联动':'选同形面或同源实例'}</summary>
    <div className="pi-group-body">
      <div className="pi-pair">
        <button type="button" title="包括旋转、镜像和相似缩放的面" onClick={()=>expand(false)}>选同形面</button>
        <button type="button" title="选取来自同一源面的实例" onClick={()=>expand(true)}>选同源实例</button>
      </div>
      {linked&&<>
        <small>母面 {seed+1} · 修改共享值会更新所有引用。</small>
        {groups.angle&&<SharedParameter {...{design,seed}} axis="angle" group={groups.angle}/>}
        {groups.scale&&<SharedParameter {...{design,seed}} axis="scale" group={groups.scale}/>}
      </>}
      {!multiple&&!linked&&<small>按 Shift 加选母面，可建立角度或缩放联动。</small>}
      {multiple&&<>
        {(bound.angle||bound.scale)&&<small>{bound.angle&&bound.scale?'角度和缩放':bound.angle?'角度':'缩放'}须先解除公式才能重新编组。</small>}
        {!(bound.angle&&bound.scale)&&<>
          {!bound.angle&&!bound.scale&&<div className="wb-segment pi-actions" role="group" aria-label="联动参数">
            <button type="button" aria-pressed={axis==='angle'} onClick={()=>choose('angle')}>角度</button>
            <button type="button" aria-pressed={axis==='scale'} onClick={()=>choose('scale')}>缩放</button>
          </div>}
          <CreateGroup key={axis} {...{design,indices,start,axis}}/>
        </>}
      </>}
    </div>
  </details>;
}
