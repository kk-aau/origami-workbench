import {bindSlot} from './slots';
import {TutorialError,type Condition,type TargetRef} from '../contracts';
import {catalog,sameView,type AuthorHistory,type Draft} from './draft';
import {project,wireKey,type Endpoint,type GraphIssue} from './graph';

export class ConnectionError extends TutorialError{
  constructor(readonly detail:GraphIssue){super(detail);}
}
export interface Connection {
  stepId:string;from:Endpoint;to:Endpoint;
  // Unbound target proxies explicitly visible on this canvas.
  targets?:readonly string[];
}
export function connect(history:AuthorHistory,revision:number,c:Connection,capabilities:ReadonlySet<string>){
  history.change(d=>applyConnection(d,c,capabilities),revision);
}
function applyConnection(d:Draft,c:Connection,capabilities:ReadonlySet<string>){
  const {stepId,from,to}=c,edgeId=wireKey(from,to);
  const s=d.steps.find(x=>x.id===stepId);
  const graph=s?project(d,stepId,c.targets):undefined;
  const a=graph?.nodes.find(n=>n.id===from.node),b=graph?.nodes.find(n=>n.id===to.node);
  const fail=(code:string,message:string):never=>{throw new ConnectionError({code,message,stepId,edgeId,
    path:'steps.'+stepId,moduleId:b?.moduleId??a?.moduleId,targetId:a?.targetId,portId:to.port});};
  if(!s||!a||!b)return fail('missing','端点不存在或不属于同一步骤');
  const out=a.ports.find(p=>p.id===from.port),input=b.ports.find(p=>p.id===to.port);
  if(!out||!input||out.direction!=='out'||input.direction!=='in'||out.signal!==input.signal||out.reserved||input.reserved)
    return fail('unsupported','端口方向、类型或版本不兼容');
  const source=s.modules.find(m=>m.id===a.moduleId),consumer=s.modules.find(m=>m.id===b.moduleId);
  const refs=new Map(d.targets.map(t=>[t.id,t])),ref=a.targetId?refs.get(a.targetId):undefined;
  for(const m of [source,consumer])if(m){
    const def=catalog.registry.get(m.type);
    if(!m.enabled)return fail('not-ready','请先启用模块');
    if(def.capabilities.some(cap=>!capabilities.has(cap)))return fail('unsupported','工作区缺少模块所需能力');
  }
  if(a.targetId&&d.dynamicSlots?.some(t=>t.id===a.targetId)&&consumer&&to.port==='target.in'){bindSlot(d,s.id,consumer.id,a.targetId);return;}
  if(ref){
    if(!sameView(s,ref))return fail('scope','目标属于其他文档、工作区或视口');
    const parent=b.targetId?refs.get(b.targetId):undefined;
    const def=consumer&&catalog.registry.get(consumer.type);
    if(def?.targetKinds&&!def.targetKinds.includes(ref.kind))return fail('unsupported','模块不支持此类目标');
    const visited=new Set<string>(),active=new Set<string>();
    function walk(t:TargetRef){
      if(t.id===parent?.id||active.has(t.id))return fail('cycle','集合引用成环');
      if(visited.has(t.id))return;
      if(!sameView(t,s!)||parent&&!sameView(parent,t))return fail('scope','集合成员跨视口');
      if(t.id!==ref!.id&&def?.memberKinds&&!def.memberKinds.includes(t.kind))return fail('unsupported','集合成员类型不兼容');
      active.add(t.id);
      for(const id of t.members??[]){const child=refs.get(id);if(!child)return fail('missing','集合成员缺失');walk(child);}
      active.delete(t.id);visited.add(t.id);
    }
    walk(ref);
    if(consumer&&to.port==='target.in'){
      if(!consumer.targetIds.includes(ref.id)){
        const next=[...consumer.targetIds,ref.id],bound=next.map(id=>refs.get(id));
        if(bound.some(t=>!t))return fail('missing','目标引用缺失');
        // Some detectors require multiple targets. Partial drafts may be completed one port at a time.
        try{def?.validateBindings?.(consumer.config,bound as TargetRef[],'draft');}catch(e){return fail('unsupported',String(e));}
        consumer.targetIds=next;
      }
      return;
    }
    if(parent?.members&&to.port==='members'){
      if(!sameView(parent,s))return fail('scope','集合属于其他视口');
      if(!parent.members.includes(ref.id))parent.members.push(ref.id);
      // An existing consumer may impose constraints on nested members.
      for(const step of d.steps)for(const mod of step.modules){
        const kinds=catalog.registry.get(mod.type).memberKinds;if(!kinds)continue;
        const todo=[...mod.targetIds],seen=new Set<string>();
        while(todo.length){const id=todo.pop()!;if(seen.has(id))continue;seen.add(id);const t=refs.get(id);
          for(const child of t?.members??[]){const item=refs.get(child);if(!item||!kinds.includes(item.kind))return fail('unsupported','集合修改会破坏现有模块引用');todo.push(child);}
        }
      }
      return;
    }
  }
  if(!source||catalog.registry.get(source.type).role!=='detector')return fail('unsupported','需要本步真实检测器的输出');
  if(consumer&&to.port==='activation.in'){
    const modules=new Map(s.modules.map(m=>[m.id,m])),seen=new Set([consumer.id]);
    let next:string|undefined=source.id;
    while(next){if(seen.has(next))return fail('cycle','启动依赖成环');seen.add(next);
      const m=modules.get(next);if(!m)return fail('missing','启动依赖缺失');next=m.after;}
    consumer.after=source.id;return;
  }
  if(consumer&&to.port.startsWith('config.')){consumer.config[to.port.slice(7)]=source.id;return;}
  if(to.port==='leaf'&&b.occurrence&&'condition' in s.completion){
    let item:Condition=s.completion.condition;
    for(const index of b.occurrence){if(item.op==='leaf')return fail('stale','条件槽已改变');item=item.children[index];}
    if(item.op!=='leaf')return fail('stale','条件槽已改变');
    item.moduleId=source.id;return;
  }
  if(to.port==='condition.in'&&s.completion.mode==='manual'){
    s.completion={mode:'condition',condition:{op:'leaf',moduleId:source.id}};return;
  }
  return fail('unsupported','此连线会替换条件树或改变流程，请使用对应的结构编辑命令');
}

export function disconnect(history:AuthorHistory,revision:number,c:{stepId:string;edgeId:string;targets?:readonly string[]}){
  history.change(d=>{
    const g=project(d,c.stepId,c.targets),wire=g.edges.find(e=>e.id===c.edgeId);
    if(!wire)throw Error('连线已改变，请重新选择');
    const s=d.steps.find(s=>s.id===c.stepId)!,source=g.nodes.find(n=>n.id===wire.from.node)!,dest=g.nodes.find(n=>n.id===wire.to.node)!;
    const m=s.modules.find(m=>m.id===dest.moduleId);
    if(wire.kind==='target'&&m)m.targetIds=m.targetIds.filter(id=>id!==source.targetId);
    else if(wire.kind==='after'&&m)delete m.after;
    else if(wire.kind==='feedback'&&m)m.config[wire.to.port.slice(7)]='';
    else if(wire.kind==='member'){const collection=d.targets.find(t=>t.id===dest.targetId)!;if(collection.members?.length===1)throw Error('请先为集合选择替代成员');collection.members=collection.members?.filter(id=>id!==source.targetId);}
    else throw Error('请在步骤完成条件中替换检测器，或使用步骤顺序命令');
  },revision);
}
