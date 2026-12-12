import {strokeContributors,type StrokeReceipt} from './dynamicSlots';
import {coversStroke,type segmentState} from './business';
import {ModuleRegistry,type ModuleProperty,type ModuleDefinition,type ModuleContext,type ModuleInstance,type Fields,type TargetKind} from './contracts';

const kinds:TargetKind[]=['point','edge','material-face','cp-region','region','collection','ui'];
const color=(label:string,value:string):ModuleProperty=>({label,type:'color',default:value});
const number=(label:string,value:number,min:number,max:number,unit?:string,integer=false):ModuleProperty=>({label,type:'number',default:value,min,max,unit,integer});
const choice=(label:string,value:string,...options:string[]):ModuleProperty=>({label,type:'enum',default:value,options});
const bool=(label:string,value:boolean):ModuleProperty=>({label,type:'boolean',default:value});
const text=(label:string,value:string):ModuleProperty=>({label,type:'text',default:value});
const maskFields={
  mask:choice('外部蒙版','off','off','dim','spotlight'),maskColor:color('蒙版颜色','#515760'),
  opacity:number('蒙版不透明度',.52,0,1),priority:number('蒙版优先级',0,-100,100,undefined,true),padding:number('洞口外扩',0,0,48,'px')
};
const highlightFields={outline:bool('显示轮廓',true),color:color('轮廓颜色','#007f82'),width:number('轮廓宽度',2.5,.5,18,'px'),
  dash:bool('虚线',false),fill:bool('显示填充',false),fillColor:color('填充颜色','#00a69b'),fillOpacity:number('填充不透明度',.2,0,1),
  animation:choice('动画','none','none','breathe','blink','marching-dash'),frequency:number('动画频率',.6,.1,2,'Hz'),
  amplitude:number('变化幅度',.35,0,.8),loops:number('循环次数，0 为持续',0,0,100,undefined,true),
  geometryMode:choice('几何显示','individual','individual','union'),...maskFields};
const textFields={title:text('标题',''),body:text('正文','观察目标'),layout:choice('文字位置','bubble','bubble','anchor','subtitle','card'),
  side:choice('首选方向','right','right','left','top','bottom'),offset:number('间距',10,0,80,'px'),maxWidth:number('最大宽度',240,100,640,'px'),
  fontSize:number('字号',14,10,32,'px'),color:color('文字颜色','#ffffff'),background:color('背景颜色','#263b3e'),dismissible:bool('允许关闭',false)};
const mouseFields={gesture:choice('示范动作','click','click','drag'),duration:number('每轮时长',1500,300,20000,'ms'),
  hold:number('停留时长',200,0,5000,'ms'),loop:bool('重复示范',true),color:color('指针颜色','#cc6725'),
  path:{type:'points',label:'已有路径点',default:[]} as ModuleProperty};
const clickFields={keyboard:bool('允许控件键盘激活',true),button:choice('鼠标按钮','primary','primary','middle','secondary'),count:number('完成轮数',1,1,100,undefined,true),
  strategy:choice('目标匹配','any','any','all','sequence'),repeat:bool('允许重复对象',true),
  onError:choice('错误处理','keep','keep','reset'),errorText:text('错点反馈','请点击指定目标'),successText:text('成功反馈','目标已命中')};
const markerFields={symbol:choice('标记','arrow','arrow','circle','label','dashed-line'),label:text('标记文字','1'),
  size:number('标记尺寸',32,8,160,'px'),angle:number('模型方向',0,-360,360,'°'),width:number('线宽',2,0.5,10,'px'),color:color('标记颜色','#a94b20')};
markerFields.label.visibleWhen={field:'symbol',equals:'label'};
highlightFields.fillOpacity.visibleWhen={field:'fill',equals:true};
highlightFields.fillColor.visibleWhen={field:'fill',equals:true};
highlightFields.width.visibleWhen={field:'outline',equals:true};
type Properties=Record<string,ModuleProperty>;
function definition(type:string,role:ModuleDefinition['role'],properties:Properties,minTargets:number,
  create:(ctx:ModuleContext,c:Fields)=>ModuleInstance,capabilities=['overlay.local']):ModuleDefinition{
  return {type:'core.'+type,version:1,role,capabilities,properties,minTargets,targetKinds:kinds,
    validateBindings(c,targets,phase='complete'){
      if(type!=='mouseGuide'&&targets.some(t=>t.kind==='region'&&t.locator.shape==='guide-point'))throw Error('鼠标路径点仅用于引导，请另选真实操作目标');
      if(phase==='complete'&&type==='mouseGuide'&&c.gesture==='drag'&&targets.length===1&&Array.isArray(c.path)&&!c.path.length)throw Error('拖动示范需要终点或模型路径');
      if(type==='clickCheck'&&!c.repeat){
        const distinct=new Set(targets.map(t=>t.id)).size;
        if(c.strategy!=='any'&&Number(c.count)>1||phase==='complete'&&c.strategy==='any'&&Number(c.count)>distinct||c.strategy==='sequence'&&targets.length!==distinct)throw Error('不允许重复时目标数量与完成轮数冲突');
      }
      if(type==='selectionCheck'&&targets.some(t=>t.kind==='edge'&&t.locator.grain!==(t.workspaceId==='edit'?'source':'atomic')))throw Error('选择检测需要该工作区实际可选的折痕粒度');
    },
    ...(role==='detector'?{detection:'latched' as const}:{}),
    defaults:()=>Object.fromEntries(Object.entries(properties).map(([k,p])=>[k,structuredClone(p.default)])),
    validate(c){
      for(const [k,v] of Object.entries(c)){
        const p=Object.hasOwn(properties,k)?properties[k]:undefined;
        if(!p)throw Error('未知模块参数 '+k);
        let valid=false;
        switch(p.type){
          case 'enum':valid=typeof v==='string'&&!!p.options?.includes(v);break;
          case 'boolean':valid=typeof v==='boolean';break;
          case 'number':valid=typeof v==='number'&&Number.isFinite(v)&&v>=p.min!&&v<=p.max!&&(!p.integer||Number.isInteger(v));break;
          case 'text':valid=typeof v==='string'&&v.length<=8000;break;
          case 'color':valid=typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);break;
          case 'points':valid=Array.isArray(v)&&v.length<=64&&v.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)));break;
        }
        if(!valid)throw Error(p.label+' 的取值无效');
      }
      if(type==='mouseGuide'&&Number(c.hold)>=Number(c.duration))throw Error('停留时间必须小于每轮时长');
    },create};
}
function visual(kind:string,properties:Properties,minTargets=1,role:ModuleDefinition['role']='visual'){
  return definition(kind,role,properties,minTargets,(ctx,c)=>{let release:(()=>void)|undefined;return {activate(){release=ctx.show({kind,...c});},updatePreview(config){release?.();release=ctx.show({kind,...config});},dispose(){release?.();}};});
}
function clickCheck(ctx:ModuleContext,c:Fields):ModuleInstance{
  let rounds=0,slot=0;const matched=new Set<string>(),used=new Set<string>();
  return {activate(){},dispose(){matched.clear();used.clear();},event(e){
    if(!['pointer.click','ui.activated'].includes(e.type)||e.type==='ui.activated'&&e.payload.activation==='keyboard'&&!c.keyboard)return;
    const targets=ctx.targets().flatMap(r=>r.status==='resolved'?[r.identity]:[]);
    const hits=Array.isArray(e.payload.identities)?e.payload.identities:[];
    const candidates=targets.filter(t=>hits.includes(t));
    const id=c.strategy==='sequence'?candidates.find(t=>t===targets[slot]):
      candidates.find(t=>(c.repeat||!used.has(t))&&(c.strategy!=='all'||!matched.has(t)))??candidates[0];
    if(!id||e.payload.button!==c.button||(!c.repeat&&used.has(id))||(c.strategy==='sequence'&&targets[slot]!==id)){
      if(c.onError==='reset'){rounds=slot=0;matched.clear();used.clear();}
      ctx.feedback?.('mismatch',String(c.errorText));return;
    }
    used.add(id);matched.add(id);slot++;
    if(c.strategy==='all'&&matched.size<new Set(targets).size||c.strategy==='sequence'&&slot<targets.length)return;
    matched.clear();slot=0;
    if(++rounds<Number(c.count))return;
    ctx.feedback?.('satisfied',String(c.successText));return true;
  }};
}
const selectionKinds:TargetKind[]=['point','edge','material-face','collection'];
function selectionCheck(ctx:ModuleContext,c:Fields):ModuleInstance{
  let order:string[]=[];
  return {activate(){},dispose(){order=[];},event(event){
    if(event.type!=='selection.changed')return;
    const ids=event.payload.identities,added=event.payload.added;
    if(!Array.isArray(ids)||!Array.isArray(added))return;
    order=order.filter(id=>ids.includes(id));
    if(event.payload.ordered===true&&added.length===1&&typeof added[0]==='string'&&!order.includes(added[0]))order.push(added[0]);
    const wanted=[...new Set(ctx.targets().flatMap(t=>t.status==='resolved'?
      (Array.isArray(t.geometry.selectionIdentities)?t.geometry.selectionIdentities.map(String):[t.identity]):[]))];
    const matching=wanted.every(id=>ids.includes(id))&&(c.match==='contains'||ids.length===wanted.length)
      &&(!c.quantity||ids.length===c.quantity)&&(!c.ordered||JSON.stringify(order.filter(id=>wanted.includes(id)))===JSON.stringify(wanted));
    ctx.feedback?.(matching?'satisfied':'mismatch',matching?'所选对象符合要求':String(c.errorText));
    return matching;
  }};
}
function presentation(type:string,kind:'view'|'policy',properties:Properties){
  return definition(type,'action',properties,1,(ctx,c)=>({activate(){if(!ctx.present)throw Error('当前工作区没有呈现端口');ctx.present(kind,c);},dispose(){}}),['presentation.'+kind]);
}
function diagramDrawingDetector(finish:boolean):ModuleDefinition{
  const type=finish?'diagramLine':'diagramLineStart',count=finish?2:1;
  const properties:Properties={tolerance:number('端点容差',1,.001,20,'mm'),
    errorText:text('纠正提示',finish?'请从指定起点向终点画出所需线型。画错时可撤销重画。':'请使用线段工具在指定顶点起笔；起笔位置有误可右击取消。')};
  if(finish)properties.style=choice('要求线型','valley','valley','mountain','crease','auxiliary','boundary');
  const def=definition(type,'detector',properties,count,(ctx,c)=>{
    let lineId='',started=false;
    const close=(actual:unknown,index:number)=>{
      const ref=ctx.targets()[index];
      if(ref?.status!=='resolved'||ref.kind!=='point'||!Array.isArray(actual)||actual.length!==2)return false;
      const p=(ref.geometry.rings as number[][][]|undefined)?.[0]?.[0];
      return !!p&&Math.hypot(actual[0]-p[0],actual[1]-p[1])<=Number(c.tolerance);
    };
    const current=()=>{
      if(!finish)return started&&close(ctx.read('drawing.start'),0);
      if(!lineId)return false;
      const [start,end]=ctx.targets();
      if(start?.status!=='resolved'||end?.status!=='resolved'||start.identity===end.identity)return false;
      const line=ctx.read('drawing.line/'+lineId);
      return !!line&&typeof line==='object'&&!Array.isArray(line)&&line.style===c.style&&close(line.a,0)&&close(line.b,1)&&!close(line.a,1)&&!close(line.b,0);
    };
    return {activate(){},dispose(){},current,event(e){
      if(e.type!==(finish?'diagram.lineCommitted':'diagram.lineStarted'))return;
      if(finish)lineId=typeof e.payload.id==='string'?e.payload.id:'';
      else started=close(ctx.read('drawing.start'),0);
      const ok=current();
      ctx.feedback?.(ok?'satisfied':'mismatch',ok?(finish?'指定线段已画入当前折序步骤':'已在指定顶点起笔'):String(c.errorText));return ok;
    }};
  },['business.diagramLine']);
  return {...def,detection:'state',targetKinds:['point'],validateBindings(_config,targets,phase='complete'){
    if((phase==='complete'?targets.length!==count:targets.length>count)||targets.some(t=>t.workspaceId!=='diagram'||t.viewportId!=='diagram-main')||new Set(targets.map(t=>t.id)).size!==targets.length)
      throw Error(finish?'依次绑定主图中的起点与终点':'请绑定一个折序主图顶点');
  }};
}
export function coreModules(){
  const defs=[visual('highlight',highlightFields),visual('mask',{...maskFields,mask:choice('蒙版模式','dim','dim','spotlight')}),
    visual('text',textFields,0),visual('marker',markerFields),visual('foldGuide',{angle:markerFields.angle,size:markerFields.size,width:markerFields.width,color:markerFields.color,symbol:choice('折叠符号','valley','valley','mountain','direction','flip')},1,'guide'),visual('mouseGuide',mouseFields,1,'guide'),definition('clickCheck','detector',clickFields,1,clickCheck,['input.click']),
    {...definition('selectionCheck','detector',{match:choice('选择匹配','exact','exact','contains'),quantity:number('所选数量，0 为自动',0,0,10000,undefined,true),ordered:bool('依次新增目标',false),errorText:text('纠正提示','请核对所选对象及顺序')},1,selectionCheck,['input.selection']),targetKinds:selectionKinds,memberKinds:selectionKinds},
    definition('confirm','detector',{label:text('确认文案','我已完成')},0,(ctx,c)=>({activate(){ctx.show({kind:'confirm',...c});},event:e=>e.type==='tutorial.confirmed'&&e.payload.moduleId===ctx.moduleId,dispose(){}})),
    visual('feedback',{sourceModule:{...text('检测模块 ID，空值接收全部',''),reference:'detector'},errorText:text('替代错误文案',''),successText:text('替代成功文案',''),errorColor:color('纠正提示颜色','#933c25'),successColor:color('成功提示颜色','#166745'),duration:number('显示时间',3500,300,15000,'ms')},0,'feedback'),
    presentation('view','view',{zoom:number('目标缩放倍率',1.5,.25,8),restore:bool('离开时恢复视图',true)}),
    presentation('interactionPolicy','policy',{mode:choice('限制纸面、顶点及边的选择','off','off','allow-targets')})];
  const software=[
    definition('workspaceReached','detector',{workspace:choice('到达工作区','edit','edit','diagram'),viewport:choice('到达视口','edit-canvas','edit-canvas','edit-toolbar','edit-line-tool','diagram-line-tool','diagram-main','main-before','main-after','diagram-toolbar','card-before','card-after','compare-before','compare-after')},0,(_ctx,c)=>({activate(){},event(e){if(e.type==='workspace.arrived')return e.payload.workspace===c.workspace&&e.payload.viewport===c.viewport;},dispose(){}}),['navigation.workspace']),
    definition('cpTransfer','detector',{direction:choice('传递操作','open','open','apply'),phase:choice('来源折序状态','before','before','after')},0,(_ctx,c)=>({activate(){},event(e){if(e.type==='workspace.arrived')return e.payload.operation===c.direction&&e.payload.phase===c.phase&&e.payload.committed===true;},dispose(){}}),['practice.transfer']),
    {...definition('creaseCount','detector',{minimum:number('最少折线数',1,0,100000,'条',true)},0,(ctx,c)=>{
      const read=()=>{const lines=ctx.read('segments');return Array.isArray(lines)?(lines as ReturnType<typeof segmentState>).filter(s=>s.assignment==='M'||s.assignment==='V').length:undefined;};
      const current=()=>{const n=read();return n===undefined?undefined:n>=Number(c.minimum);};
      return {activate(){},value:read,current,event(e){if(e.type==='business.draw')return current();},dispose(){}};
    },['business.edit']),detection:'state' as const,stateValue:{type:'number' as const,unit:'条'},pureState:()=>true},
    {...definition('activeTool','detector',{tool:choice('当前工具','line','line','select')},0,(ctx,c)=>{
      const read=()=>{const tool=ctx.read('tool');return tool==='line'||tool==='select'?tool:undefined;};
      const current=()=>{const v=read();return v===undefined?undefined:v===c.tool;};
      return {activate(){},value:read,current,event(e){if(e.type==='business.tool')return current();},dispose(){}};
    },['business.edit']),detection:'state' as const,stateValue:{type:'enum' as const,options:['line','select']},pureState:()=>true},
    {...definition('assignmentState','detector',{assignment:choice('要求的新线类型','V','M','V','B','A','F'),requireChange:bool('要求本步真实切换',true),errorText:text('纠正提示','请选择指定的新线类型')},0,(ctx,c)=>{
      let lastAction:string|undefined;const read=()=>{const value=ctx.read('assignment');return typeof value==='string'&&['M','V','B','A','F'].includes(value)?value:undefined;};
      return {activate(){},value:read,current(){const value=read();return value===undefined?undefined:(!c.requireChange||!!lastAction&&lastAction===ctx.read('assignmentAction'))&&value===c.assignment;},
        event(e){if(e.type!=='business.assignment'||!e.actionId||e.payload.assignment!==read())return;lastAction=e.actionId;const ok=read()===c.assignment;ctx.feedback?.(ok?'satisfied':'mismatch',ok?'新线类型已切换':String(c.errorText));return ok;},dispose(){}};
    },['business.assignment']),detection:'state' as const,stateValue:{type:'enum' as const,options:['M','V','B','A','F']},pureState:(c:Fields)=>c.requireChange===false},
    {...definition('toolState','detector',{tool:choice('目标工具','line','line','select'),errorText:text('纠正提示','请选择指定工具')},0,(ctx,c)=>{let used=false;return {activate(){},event(e){if(e.type!=='business.tool')return;used=e.payload.tool===c.tool;ctx.feedback?.(used?'satisfied':'mismatch',used?'工具已切换':String(c.errorText));return used;},current:()=>used&&ctx.read('tool')===c.tool,dispose(){}};},['business.edit']),detection:'state' as const},
    {...definition('newCrease','detector',{x1:number('起点 X',0,-1e6,1e6,'mm'),y1:number('起点 Y',0,-1e6,1e6,'mm'),x2:number('终点 X',200,-1e6,1e6,'mm'),y2:number('终点 Y',200,-1e6,1e6,'mm'),tolerance:number('端点容差',1,.001,20,'mm'),assignment:choice('要求线型','V','M','V','F','A'),errorText:text('纠正提示','线的位置或线型不符，可撤销后再画')},0,(ctx,c)=>{
      type Lines=ReturnType<typeof segmentState>;const lines=()=>(ctx.read('segments')??[]) as Lines;let sourceRevision:unknown;let baseline=new Set<string>(),matches=new Set<string>(),businessError:'wrong-assignment'|'wrong-position'|undefined,receipt:StrokeReceipt|undefined;
      return {activate(){baseline=new Set(lines().map(s=>s.id));sourceRevision=ctx.read('editRevision');},event(e){if(e.type!=='business.draw'||e.payload.tool!=='line')return;businessError=undefined;receipt=undefined;const added=new Set(e.payload.added as string[]),fresh=lines().filter(s=>added.has(s.id)&&!baseline.has(s.id));const previous=(ctx.read('priorSegments')??[]) as Lines;const ok=coversStroke(fresh,c)&&!coversStroke(previous.map(s=>({...s,assignment:c.assignment as Lines[number]['assignment']})),c);if(ok){const proof=ctx.read('drawReceipt') as unknown as StrokeReceipt|undefined;const origins=new Map<string,number>();for(const {pieces} of proof?.lineage??[])for(const id of pieces)origins.set(id,(origins.get(id)??0)+1);const parts=strokeContributors(fresh.filter(s=>origins.get(s.id)===1),previous,c);if(parts.length&&proof&&proof.actionId===e.actionId&&proof.sourceRevision===sourceRevision&&proof.resultRevision===ctx.read('editRevision'))receipt={...proof,surfaceRevision:e.revision,segments:structuredClone(parts)};matches=new Set((receipt?parts:fresh).map(s=>s.id));}else if(fresh.length&&e.actionId){businessError=coversStroke(fresh.map(s=>({...s,assignment:c.assignment as Lines[number]['assignment']})),c)?'wrong-assignment':'wrong-position';}ctx.feedback?.(ok?'satisfied':'mismatch',ok?'已提交指定折痕':String(c.errorText));return ok;},businessError:()=>businessError,strokeReceipt:()=>receipt,current:()=>coversStroke(lines().filter(s=>matches.has(s.id)),c),dispose(){}};
    },['business.edit']),detection:'state' as const,validateBindings(c:Fields){if(Math.hypot(Number(c.x1)-Number(c.x2),Number(c.y1)-Number(c.y2))<=Number(c.tolerance))throw Error('两端距离必须大于容差');}},
    diagramDrawingDetector(false),diagramDrawingDetector(true),
    definition('solvedCP','detector',{phase:choice('计算来源','before','before','after'),errorText:text('纠正提示','请从指定 CP 成功计算折图')},0,(ctx,c)=>({activate(){},event(e){if(e.type!=='business.solve')return;const ok=e.payload.phase===c.phase&&e.payload.solved===true;ctx.feedback?.(ok?'satisfied':'mismatch',ok?'已生成平折模型':String(c.errorText));return ok;},dispose(){}}),['business.diagram'])
  ];
  const registry=new ModuleRegistry();for(const def of [...defs,...software])registry.add(def);return {registry,definitions:defs,software};
}
