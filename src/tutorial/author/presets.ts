import {catalog,makeModule,type DraftStep} from './draft';
const templates={
 '观察区域':{key:'observe',modules:['highlight','text'],areas:[],purpose:'观察真实对象后手动继续'},
 '点击目标':{key:'activate',modules:['highlight','text','mouseGuide','clickCheck','feedback'],areas:[],purpose:'激活绑定的控件或几何目标'},
 '观察局部层序':{key:'local-order',modules:['highlight','mouseGuide','text','layerOrder','feedback'],areas:['diagram'],purpose:'在主图标记处悬停，核对右上角显示的纸层'},
 '表层观察与选面':{key:'paper-scope',modules:['text','paperScope','feedback'],areas:['diagram'],purpose:'观察主图表层与操作后 CP 的对应关系'},
 '观看步骤动画':{key:'step-animation',modules:['text','stepAnimation'],areas:['diagram'],purpose:'观看指定步骤的动画并关闭'},
 '折序结果检测':{key:'diagram-result',modules:['text','diagramResult'],areas:['diagram'],purpose:'完成指定步骤的折序操作'},
 '实体折叠确认':{key:'physical',modules:['foldGuide','text','confirm'],areas:[],purpose:'作者说明与人工确认'},
 '切换工具':{key:'tool',modules:['highlight','text','mouseGuide','toolState'],areas:['edit'],purpose:'实际切换线段或选择工具'},
 '设置山谷折':{key:'assignment',modules:['highlight','text','mouseGuide','assignmentState'],areas:['edit'],purpose:'确认新折痕类型或本步实际切换'},
 '绘制折痕':{key:'crease',modules:['highlight','text','mouseGuide','newCrease','feedback'],areas:['edit'],purpose:'用端点、线型和提交结果检测新折痕'},
 '主图线段起笔':{key:'diagram-start',modules:['highlight','text','mouseGuide','diagramLineStart'],areas:['diagram'],purpose:'在指定真实纸面顶点起笔'},
 '主图画线提交':{key:'diagram-stroke',modules:['highlight','text','mouseGuide','diagramLine'],areas:['diagram'],purpose:'实际提交指定端点及样式的线段'},
 '选择纸面或折痕':{key:'selection',modules:['highlight','text','mouseGuide','selectionCheck'],areas:[],purpose:'检测实际选区，需可选择的材料面或折痕'},
 '点击区域':{key:'region-click',modules:['highlight','text','mouseGuide','clickCheck','feedback'],areas:[],purpose:'只检测区域内点击'},
 '执行折图计算':{key:'solve',modules:['highlight','text','mouseGuide','solvedCP'],areas:['diagram'],purpose:'确认指定状态已实际求解'},
 '切换工作区':{key:'navigate',modules:['text','workspaceReached'],areas:[],purpose:'确认实际到达登记的工作视口'},
 '转出 CP':{key:'open-cp',modules:['highlight','text','cpTransfer'],areas:['diagram'],purpose:'将真实折序 CP 转入折痕编辑'},
 '回写 CP':{key:'apply-cp',modules:['text','cpTransfer'],areas:['edit'],purpose:'实际应用编辑结果并返回来源状态'}
};
export type Preset=keyof typeof templates;
export const presets=Object.fromEntries(Object.entries(templates).map(([k,v])=>[k,v.modules])) as Record<Preset,string[]>;
const targetHints:Record<Preset,string>={
 '观察局部层序':'在主图圈选区域，按从上到下的顺序填写面号',
 '表层观察与选面':'开启选面、主图悬停或操作后 CP 选表层',
 '观看步骤动画':'指定折序步号，无需绑定目标','折序结果检测':'指定折序步号，可从目标提取坐标',
 '观察区域':'共享一个可解析的区域或对象','点击目标':'共享可激活的控件或几何目标','实体折叠确认':'折叠引导目标，可单独绑定',
 '切换工具':'线段或选择工具按钮','设置山谷折':'新线类型控件','绘制折痕':'两个模型端点，可输出本次新增边集合',
 '主图线段起笔':'一个真实主图顶点','主图画线提交':'两个真实主图端点','选择纸面或折痕':'可选材料面、点或线段集合',
 '点击区域':'可点击的面域','执行折图计算':'当前状态的计算控件','切换工作区':'步骤指定的工作视口','转出 CP':'来源状态的转出控件','回写 CP':'返回来源状态的业务结果'
};
export function presetInfo(name:Preset){
 const template=templates[name],definitions=template.modules.map(k=>catalog.registry.get('core.'+k));
 return {...template,version:1,name,targets:targetHints[name],completion:definitions.find(m=>m.role==='detector')?.type??'manual',
  requires:[...new Set(definitions.flatMap(m=>m.capabilities))],fields:definitions.map(m=>({type:m.type,version:m.version,properties:m.properties,targetKinds:m.targetKinds,minTargets:m.minTargets??0}))};
}
export function presetAvailable(name:Preset,step:Pick<DraftStep,'workspaceId'>,caps:ReadonlySet<string>){
 const t=templates[name];return (!t.areas.length||(t.areas as string[]).includes(step.workspaceId))&&t.modules.every(k=>catalog.registry.get('core.'+k).capabilities.every(c=>caps.has(c)));
}
export function presetFor(detector:string,dir:unknown):Preset{
 if(detector==='core.cpTransfer')return dir==='open'?'转出 CP':'回写 CP';
 return (Object.keys(templates) as Preset[]).find(k=>templates[k].modules.includes(detector.replace(/^core\./,'')))??'观察区域';
}
export function presetModules(name:Preset,visualTargets=true){
 const group=crypto.randomUUID(),modules=templates[name].modules.filter(k=>visualTargets||!['highlight','mouseGuide','foldGuide'].includes(k)).map(k=>makeModule('core.'+k));
 for(const m of modules)m.group=group;
 const detector=modules.find(m=>catalog.registry.get(m.type).role==='detector');
 const feedback=modules.find(m=>m.type==='core.feedback');if(feedback&&detector)feedback.config.sourceModule=detector.id;
 const text=modules.find(m=>m.type==='core.text');if(text)text.config.body=templates[name].purpose+'。';
 if(name==='观察局部层序'&&visualTargets)modules.find(m=>m.type==='core.mouseGuide')!.config.gesture='hover';
 if(name==='点击目标'&&visualTargets)Object.assign(modules[0].config,{fill:true,animation:'breathe',mask:'dim'});
 if(detector?.type==='core.cpTransfer')detector.config.direction=name==='转出 CP'?'open':'apply';
 return {modules,detector};
}
export function insertPreset(step:DraftStep,name:Preset,completion:'keep'|'replace'|'all'='keep',visualTargets=true){
 const {modules,detector}=presetModules(name,visualTargets),prior=step.completion;
 if(detector){const leaf={op:'leaf' as const,moduleId:detector.id};
  if(completion==='all'&&'condition'in prior)step.completion={mode:'condition',condition:{op:'all',children:[prior.condition,leaf]}};
  else if(completion==='replace'||!step.modules.length||prior.mode==='manual')step.completion={mode:'condition',condition:leaf};
 }
 if(['观察局部层序','表层观察与选面','观看步骤动画','折序结果检测','切换工具','设置山谷折','绘制折痕','执行折图计算','转出 CP','回写 CP'].includes(name))step.practice='isolated';
 step.modules.push(...modules);
 return name==='观察局部层序'||name==='表层观察与选面'||name==='观看步骤动画'||name==='折序结果检测'?detector!.id:modules[0].id;
}
