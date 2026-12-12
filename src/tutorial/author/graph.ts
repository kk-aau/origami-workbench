import type {Condition,Diagnostic,TargetKind} from '../contracts';
import {catalog,sameView,type Draft} from './draft';
import {defaultPlacement,type Placement} from './presentation';

export type Family='step'|'module'|'target'|'condition'|'structure';
export type Signal='control'|'target'|'activation'|'result';
export interface Port {id:string;direction:'in'|'out';signal:Signal;targetKinds?:readonly TargetKind[];reserved?:boolean}
export interface ComposerNode {
  id:string;family:Family;label:string;ports:Port[];placement:Placement;
  stepId?:string;moduleId?:string;targetId?:string;occurrence?:number[];enabled?:boolean;group?:string;targetKind?:TargetKind;
}
export type EdgeKind='order'|'target'|'after'|'condition'|'feedback'|'member';
export interface Endpoint {node:string;port:string}
export interface Wire {id:string;kind:EdgeKind;label?:string;from:Endpoint;to:Endpoint}
export interface GraphIssue extends Diagnostic {edgeId?:string;portId?:string}
export interface Projection {stepId?:string;nodes:ComposerNode[];edges:Wire[];issues:GraphIssue[]}
export const nodeKey=(family:string,...parts:(string|number)[])=>JSON.stringify([family,...parts]);
const port=(id:string,direction:Port['direction'],signal:Signal):Port=>({id,direction,signal});
const input=(id:string,s:Signal)=>port(id,'in',s);
const output=(id:string,s:Signal)=>port(id,'out',s);
export const endpoint=(node:string,port:string):Endpoint=>({node,port});
export const wireKey=(a:Endpoint,b:Endpoint)=>JSON.stringify([a.node,a.port,b.node,b.port]);

// Each invocation projects just the requested canvas. Edges are never stored.
export function project(d:Draft,stepId?:string,showTargets:readonly string[]=[]):Projection{
  const result:Projection={stepId,nodes:[],edges:[],issues:[]};
  const layout=stepId===undefined?d.presentation?.main:d.presentation?.steps[stepId];
  const nodes=new Map<string,ComposerNode>();
  function add(node:Omit<ComposerNode,'placement'>){
    const row={...node,placement:{...(layout?.nodes[node.id]??defaultPlacement(nodes.size))}};
    nodes.set(row.id,row);result.nodes.push(row);
  }
  function edge(kind:EdgeKind,from:Endpoint,to:Endpoint,path:string,slot?:number){
    const id=slot===undefined?wireKey(from,to):JSON.stringify([from,to,slot]),a=nodes.get(from.node),b=nodes.get(to.node);
    if(!a||!b||!a.ports.some(p=>p.id===from.port)||!b.ports.some(p=>p.id===to.port)){
      result.issues.push({code:'missing-reference',path,stepId,moduleId:b?.moduleId,targetId:a?.targetId,edgeId:id,message:'引用缺失或端口不兼容'});return;
    }
    if(a.targetId&&stepId){
      const t=refs.get(a.targetId);
      const consumer=b.moduleId?moduleMap.get(b.moduleId):undefined;
      const kinds=consumer&&catalog.registry.get(consumer.type).targetKinds;
      if(t&&(!sameView(t,s!)||kinds&&!kinds.includes(t.kind)))
        result.issues.push({code:!sameView(t,s!)?'scope':'unsupported',stepId,moduleId:b.moduleId,targetId:t.id,edgeId:id,path,message:'目标视口或模块类型不匹配'});
    }
    result.edges.push({id,kind,from,to});
  }
  const start=nodeKey('start'),end=nodeKey('end');
  if(stepId===undefined){
    add({id:start,family:'structure',label:'开始',ports:[output('default-out','control')]});
    const inner=new Set(d.subflows?.templates.flatMap(t=>t.steps));
    for(const s of d.steps.filter(s=>!inner.has(s.id)))add({id:nodeKey('step',s.id),family:'step',stepId:s.id,label:s.name,enabled:s.enabled,
      ports:[input('control.in','control'),output('default-out','control'),{...output('named-out','control'),reserved:true}]});
    add({id:end,family:'structure',label:'结束',ports:[input('control.in','control')]});
    if(d.flow){
      const exit=nodeKey('exit');add({id:exit,family:'structure',label:'退出本次练习',ports:[input('control.in','control')]});
      for(const n of result.nodes)if(n.stepId)n.ports=[input('control.in','control'),...['completed','error','skipped'].map(k=>output(k,'control'))];
      for(const c of d.subflows?.calls.filter(c=>!c.owner)??[])add({id:nodeKey('step',c.id),family:'structure',label:'调用 · '+(d.subflows!.templates.find(t=>t.id===c.template)?.name??'失效'),ports:[input('control.in','control'),output('return','control')]});
      for(const c of d.subflows?.calls.filter(c=>!c.owner)??[])edge('order',endpoint(nodeKey('step',c.id),'return'),endpoint('stepId' in c.next?nodeKey('step',c.next.stepId):c.next.end==='completed'?end:exit,'control.in'),'subflows');
      edge('order',endpoint(start,'default-out'),endpoint(nodeKey('step',d.flow.entryStepId),'control.in'),'flow.entryStepId');
      for(const t of d.flow.transitions.filter(t=>!inner.has(t.fromStepId))){const target='stepId' in t.to?nodeKey('step',t.to.stepId):t.to.end==='completed'?end:exit;if(!nodes.has(target)||!nodes.has(nodeKey('step',t.fromStepId))){result.issues.push({code:'route',message:'路由端点已删除',edgeId:t.id,stepId:t.fromStepId});continue;}
        result.edges.push({id:t.id,kind:'order',from:endpoint(nodeKey('step',t.fromStepId),t.trigger),to:endpoint(target,'control.in'),label:({completed:'完成',error:'错误',skipped:'跳过'}[t.trigger])+' · '+(t.guard?'优先级 '+t.priority:'默认')+(t.maxTraversals?' · 最多 '+t.maxTraversals+' 次':'')});}
      return result;
    }
    for(let i=1;i<result.nodes.length;i++)edge('order',endpoint(result.nodes[i-1].id,'default-out'),endpoint(result.nodes[i].id,'control.in'),'steps');
    return result;
  }
  const s=d.steps.find(x=>x.id===stepId);
  if(!s)throw Error('步骤不存在 '+stepId);
  const moduleMap=new Map(s.modules.map(m=>[m.id,m]));
  const finish=nodeKey('finish',stepId),moduleKey=(id:string)=>nodeKey('module',stepId,id),targetKey=(id:string)=>nodeKey('target',stepId,id);
  add({id:finish,stepId,family:'structure',label:'本步完成',ports:[input('condition.in','result')]});
  for(const m of s.modules){
    const def=catalog.registry.get(m.type),detector=def.role==='detector';
    const ports=[input('activation.in','activation'),{...input('target.in','target'),targetKinds:def.targetKinds}];
    if(d.flow&&m.type==='core.newCrease')ports.push(output('stroke.out','target'));
    if(detector)ports.push(output('satisfied','activation'),output('result','result'));
    for(const [key,p] of Object.entries(def.properties??{}))if(p.reference==='detector')ports.push(input('config.'+key,'result'));
    add({id:moduleKey(m.id),family:detector?'condition':'module',label:m.label,stepId,moduleId:m.id,enabled:m.enabled,group:m.group,ports});
  }
  for(const slot of d.dynamicSlots??[])if(slot.stepId===s.id||s.modules.some(m=>m.targetIds.includes(slot.id))||showTargets.includes(slot.id)){
    add({id:targetKey(slot.id),family:'target',label:'动态 · '+slot.name,stepId,targetId:slot.id,targetKind:'collection',ports:[input('producer.in','target'),output('target.out','target')]});
    if(slot.stepId===s.id)edge('target',endpoint(moduleKey(slot.moduleId),'stroke.out'),endpoint(targetKey(slot.id),'producer.in'),'dynamicSlots');
  }
  const refs=new Map(d.targets.map(t=>[t.id,t])),seen=new Set<string>();
  const pending=[...showTargets,...s.modules.flatMap(m=>m.targetIds)];
  while(pending.length){
    const id=pending.pop()!;if(seen.has(id))continue;seen.add(id);
    const ref=refs.get(id);if(!ref)continue;
    const ports:Port[]=[{...output('target.out','target'),targetKinds:[ref.kind]}];
    if(ref.members){ports.push(input('members','target'));pending.push(...ref.members);}
    add({id:targetKey(id),family:'target',stepId,targetId:id,targetKind:ref.kind,label:d.names[id]??id,ports});
  }
  for(const id of seen)for(const child of refs.get(id)?.members??[])
    edge('member',endpoint(targetKey(child),'target.out'),endpoint(targetKey(id),'members'),'targets.'+id+'.members');
  for(const m of s.modules){
    const to=(p:string)=>endpoint(moduleKey(m.id),p),path='modules.'+m.id;
    m.targetIds.forEach((id,i)=>edge('target',endpoint(targetKey(id),'target.out'),to('target.in'),path+'.targetIds.'+i,i));
    if(m.after)edge('after',endpoint(moduleKey(m.after),'satisfied'),to('activation.in'),path+'.after');
    for(const [key,p] of Object.entries(catalog.registry.get(m.type).properties??{})){
      const id=m.config[key];if(p.reference==='detector'&&typeof id==='string'&&id)
        edge('feedback',endpoint(moduleKey(id),'result'),to('config.'+key),path+'.config.'+key);
    }
  }
  function condition(c:Condition,occurrence:number[],parent:Endpoint){
    const id=nodeKey('condition',s!.id,...occurrence),leaf=c.op==='leaf';
    const ports=leaf?[input('leaf','result')]:c.children.map((_,i)=>input('child.'+i,'result'));
    add({id,family:'condition',stepId,label:leaf?'检测结果':c.op,occurrence,ports:[...ports,output('result','result')]});
    const path='completion.condition'+occurrence.map(i=>'.children.'+i).join('');
    edge('condition',endpoint(id,'result'),parent,path);
    if(leaf)edge('condition',endpoint(moduleKey(c.moduleId),'result'),endpoint(id,'leaf'),path+'.moduleId');
    else c.children.forEach((n,i)=>condition(n,[...occurrence,i],endpoint(id,'child.'+i)));
  }
  if('condition' in s.completion)condition(s.completion.condition,[],endpoint(finish,'condition.in'));
  return result;
}

