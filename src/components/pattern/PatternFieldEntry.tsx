import {useId,useMemo,useState} from 'react';
import type {DesignControlsProps,DesignTarget} from '../../app/pattern/fieldTypes';
import {designRules,topology} from '../../app/pattern/fieldCommands';
import {listDesignRules,removeDesignRule} from '../../app/pattern/fieldEditing';
import type {Mesh,PatternDocument} from '../../app/pattern/model';
import {changeMethod} from '../../app/pattern/methods';
import {createGrid} from '../../app/pattern/operations';
import {evaluatePattern} from '../../app/pattern/evaluate';
import AppDialog from '../AppDialog';
import './PatternFieldEntry.css';

export type WeaveSetup={kind:'plain'|'kite'}|
  {kind:'recognized';arms:number;layers:number;turn:number;withCap:boolean};

/** Pointer selections are ephemeral. Do not transfer an index to a new
 * arrangement merely because the new mesh happens to have the same size. */
export function meshBinding(mesh:Mesh,doc:PatternDocument){
  return JSON.stringify([doc.source,doc.fold.method,mesh.faceIds,mesh.vertexIds,mesh.faces]);
}

export function fieldProblem(reason:string,mesh:Mesh):DesignTarget|undefined{
  const match=reason.match(/母(面|点|边)\s*([1-9]\d*)(?:[–-]([1-9]\d*))?(?!\d)/u);
  if(!match)return;
  const index=Number(match[2])-1;
  if(match[1]==='面'&&mesh.faces[index])return {type:'face',index};
  if(match[1]==='点'&&mesh.vertices[index])return {type:'vertex',index};
  const b=Number(match[3])-1;
  if(match[1]==='边'&&mesh.vertices[index]&&mesh.vertices[b]&&
     topology(mesh).edges.has(Math.min(index,b)+'/'+Math.max(index,b)))return {type:'edge',a:index,b};
}

export function FieldStart({open,draw}:{open:(setup:WeaveSetup)=>void;draw:()=>void}){
  return <div className="ps-welcome" aria-label="从空白开始">
    <strong>从母网开始</strong>
    <div>
      <button type="button" onClick={draw}>
        <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 22 8 8l13-4 6 14-8 9zM8 8l11 19m2-23-2 23"/>
          <circle cx="8" cy="8" r="2.5"/><circle cx="19" cy="27" r="2.5"/><circle cx="21" cy="4" r="2.5"/></svg>
        绘制多边形
      </button>
      <button type="button" onClick={()=>open({kind:'plain'})}>
        <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 4h24v24H4zM10 4v6m0 4v14m4-24v6m0 4v14m5-24v14m0 4v6m4-24v14m0 4v6M4 10h24M4 14h24M4 18h6m4 0h14M4 22h6m4 0h14"/></svg>
        建立平纹编织
      </button>
      <button type="button" onClick={()=>open({kind:'kite'})}>
        <svg viewBox="0 0 32 32" aria-hidden="true">{Array.from({length:6},(_,i)=>
          <path key={i} transform={'rotate('+i*60+' 16 16)'} d="M16 13 14 8 19 3 21 10Z"/>)}</svg>
        建立风筝编织
      </button>
    </div>
  </div>;
}

export function FieldSourceDialog({doc,setup,close,create,existing}:{
  doc:PatternDocument;setup:WeaveSetup;close:()=>void;create:(next:PatternDocument)=>void;existing:boolean;
}){
  const form=useId(),plain=setup.kind==='plain',identified=setup.kind==='recognized';
  const [a,setA]=useState(String(identified?setup.arms:plain?4:12));
  const [b,setB]=useState(String(identified?setup.layers:plain?4:7));
  const initialRatio=plain ? .4 : .5421316843774445;
  const [amount,setAmount]=useState<string>();
  const [reverse,setReverse]=useState(false);
  const [error,fail]=useState('');
  const title=identified?'识别到规则风筝网':plain?'建立平纹编织':'建立风筝编织';
  function build(){
    const m=Number(a),n=Number(b),value=amount===undefined?initialRatio:Number(amount)/100;
    if(!Number.isInteger(m)||!Number.isInteger(n))throw Error('请输入整数。');
    const origin=plain?createGrid(m,n):{...doc,source:'spiral' as const,
      spiral:{arms:m,shift:0,layers:n,align:false,turn:180/m,subdivide:false}};
    const next=changeMethod(origin,'weave');
    const {paper, ...fold}=next.fold;
    const settings=designRules(next);
    if(plain){
      fold.width=value;
      fold.design={...settings,over:reverse?'horizontal':'vertical'};
    }else{
      fold.angle=69.95;
      fold.scale=value;
      fold.design={...settings,handed:reverse?-1:1};
    }
    const result:PatternDocument={...next,fold,name:existing?doc.name:plain?m+' × '+n+' 平纹编织':m+' 臂风筝编织'};
    const check=evaluatePattern(result);
    if(!check.params)throw Error(check.error||'无法识别当前母网。');
    create(result);
  }
  return <AppDialog title={title} size="small" onClose={close} footer={<>
    <button type="button" onClick={close}>取消</button>
    <button type="submit" form={form} className="primary">{identified?'按识别结果建立':'建立并预览'}</button>
  </>}>
    <form className="pattern-source-form wb-fields" id={form}
      onSubmit={e=>{e.preventDefault();try{build();}catch(err){fail(err instanceof Error?err.message:String(err));}}}>
      <label>{plain?'列数':'臂数'}<input type="number" min={plain?2:5} max={plain?31:24} value={a} readOnly={identified} required
        onChange={e=>setA(e.target.value)}/></label>
      <label>{plain?'行数':'递推层数'}<input type="number" min={plain?2:3} max={plain?31:undefined} value={b} readOnly={identified} required
        onChange={e=>setB(e.target.value)}/></label>
      <label>{plain?'带宽占格距 %':'风筝格缩放 %'}
        <input type="number" min={plain?5:40} max={plain?90:65} step="any" required
          value={amount??Number((initialRatio*100).toFixed(5))} onChange={e=>setAmount(e.target.value)}/></label>
      <label>{plain?'首个交点':'旋向'}
        <select value={reverse?'reverse':'forward'} onChange={e=>setReverse(e.target.value==='reverse')}>
          <option value="forward">{plain?'竖带在上':'正向'}</option>
          <option value="reverse">{plain?'横带在上':'反向'}</option>
        </select>
      </label>
      <p>{plain?'以最小格距为基准。建立后，可拖动某一条母边调节整条织带。':
        '风筝网按半个臂距递推'+(Number(a)>0?'，步进角 '+Number((180/Number(a)).toFixed(5))+'°':'')+'。相邻层交替扭转，内外圈单独收口。'}</p>
      {identified&&<p>已核对完整的顶点和连边。{setup.withCap?'已包含补心轮廓。':'生成时将补齐中心过渡面。'}递推网按单位半径和标准朝向建立。原草图可随时切回。</p>}
      {existing&&<p>{plain?'将替换当前草图、约束和折法设置，可撤销。':'将更新递推参数与折法，保留草图。'}新设计使用原边界。</p>}
      {error&&<p role="alert">{error}</p>}
    </form>
  </AppDialog>;
}

function picked(a:DesignTarget|undefined,targets:DesignTarget[]){
  if(!a)return false;
  return targets.some(t=>a.type==='edge'?t.type==='edge'&&
    (a.a===t.a&&a.b===t.b||a.b===t.a&&a.a===t.b):a.type===t.type&&a.index===t.index);
}
export function RuleList({base,mesh,targets,disabled,pick,commit}:DesignControlsProps){
  const rules=useMemo(()=>listDesignRules(base,mesh),[base,mesh]);
  if(!rules.length)return null;
  return <section className="ps-rules" aria-label="当前局部规则">
    <h3>局部规则 <span>{rules.length}</span></h3>
    <div>{rules.map(rule=>{
      const label=rule.label+' · '+rule.values.join(' ');
      const target=rule.target;
      return <div className="ps-rule" key={rule.kind+':'+rule.key} data-stale={!target}>
        <button type="button" disabled={disabled||!target} title={label} aria-label={'定位'+rule.label}
          aria-pressed={picked(target,targets)} onClick={()=>{if(target)pick([target]);}}>
          <span>{rule.label}</span><small>{rule.values.join(' ')}</small>
        </button>
        <button type="button" disabled={disabled} title={'移除'+label} aria-label={'移除'+rule.label+'规则'}
          onClick={()=>commit(removeDesignRule(base,rule))}>×</button>
      </div>;
    })}</div>
  </section>;
}
