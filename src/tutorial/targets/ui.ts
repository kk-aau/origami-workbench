import type {Resolution,TargetRef,WorkspaceContext} from '../contracts';
import type {TargetAdapter} from './adapter';
import {semanticLocator,validSemantic,type SemanticSpec} from './semantic';
import {controlAccess,revealControls,type LiveControl} from './controlAccess';
export type AnchorScope=Pick<WorkspaceContext,'workspaceId'|'documentRef'|'windowId'|'revision'>&{viewportId:string};
const key=(s:AnchorScope,anchor:string,role?:unknown,item?:unknown)=>JSON.stringify(role?[s.windowId,s.workspaceId,s.documentRef,s.viewportId,anchor,role,item??null]:[s.windowId,s.workspaceId,s.documentRef,s.viewportId,anchor]);
export function uiReference(s:AnchorScope,anchor:string,id=crypto.randomUUID() as string):TargetRef{
  return {id,kind:'ui',workspaceId:s.workspaceId,documentRef:s.documentRef,viewportId:s.viewportId,phase:'main',locator:{anchor,windowId:s.windowId}};
}
export interface UIHit {ref:TargetRef;node:HTMLElement;label:string;mount:symbol}
interface Registration {spec?:SemanticSpec;anchor:string;key:string;node:HTMLElement;mount:symbol}
export class UIAnchors {
  private nodes=new Map<string,Set<Registration>>();
  private direct=new WeakMap<Element,Set<Registration>>();
  constructor(private readonly known:ReadonlySet<string>,readonly owner:Document,private readonly onSize?:(count:number)=>void){}
  get size(){return this.nodes.size;}
  register(s:AnchorScope,anchor:string,node:HTMLElement,spec?:SemanticSpec){
    if(node.ownerDocument!==this.owner||(spec?spec.anchor!==anchor||!validSemantic(semanticLocator(spec)):!this.known.has(anchor)))throw Error('控件或所属窗口不匹配');
    const k=key(s,anchor,spec?.role,spec?.itemKey),group=this.nodes.get(k)??new Set(),direct=this.direct.get(node)??new Set();
    const row={spec,anchor,key:k,node,mount:Symbol()};group.add(row);direct.add(row);this.nodes.set(k,group);this.direct.set(node,direct);this.onSize?.(this.nodes.size);
    return ()=>{direct.delete(row);group.delete(row);if(!group.size&&this.nodes.get(k)===group)this.nodes.delete(k);this.onSize?.(this.nodes.size);};
  }
  candidates(s:AnchorScope,hit:Element|null):UIHit[]{
    const rows:UIHit[]=[];
    for(let node=hit;node;node=node.parentElement){
      for(const r of this.direct.get(node)??[]){
        if(r.key!==key(s,r.anchor,r.spec?.role,r.spec?.itemKey))continue;
        const ref=uiReference(s,r.anchor);if(r.spec)ref.locator=semanticLocator(r.spec);
        rows.push({ref,node:r.node,label:r.spec?.label??r.anchor,mount:r.mount});
      }
    }return rows;
  }
  matching(s:AnchorScope,ref:TargetRef){
    const loc=ref.locator,name=loc.anchor,semantic=loc.locatorVersion===2;
    if(ref.kind!=='ui'||ref.phase!=='main'||s.workspaceId!==ref.workspaceId||s.documentRef!==ref.documentRef||s.viewportId!==ref.viewportId||typeof name!=='string'||
      (semantic?!validSemantic(loc):loc.locatorVersion!==undefined||s.windowId!==loc.windowId||!this.known.has(name)))return;
    const identity=key(s,name,semantic?loc.role:undefined,loc.itemKey);
    return {identity,rows:[...this.nodes.get(identity)??[]].filter(r=>r.node.isConnected)};
  }
  adapter(s:AnchorScope):TargetAdapter{
    const disclosures=()=>{
      const result:LiveControl[]=[];
      for(const rows of this.nodes.values()){
        if(rows.size!==1)continue;
        const r=rows.values().next().value;
        if(!r?.spec||r.spec.role!=='control'||!r.node.isConnected||r.key!==key(s,r.anchor,r.spec.role,r.spec.itemKey))continue;
        if(r.node.localName==='summary'||r.node.hasAttribute('aria-expanded'))result.push({element:r.node,label:r.spec.label});
      }
      return result;
    };
    const semanticAccess=(ref:TargetRef)=>{
      if(ref.locator.locatorVersion!==2)return;
      const matches=this.matching(s,ref);
      if(!matches||matches.rows.length>1)return;
      const item=matches.rows[0];
      if(item?.spec){
        const direct=controlAccess({element:item.node,label:item.spec.label},disclosures);
        if(direct||item.node.getClientRects().length)return direct;
      }
      for(const parent of revealControls(ref)){
        const locator=semanticLocator({...parent,role:'control',label:''});
        const menu=this.matching(s,{...ref,locator})?.rows;
        if(menu?.length!==1||!menu[0].spec||menu[0].node.getAttribute('aria-expanded')!=='false')continue;
        const next=controlAccess({element:menu[0].node,label:menu[0].spec.label},disclosures,true);
        if(next)return next;
      }
    };
    const context=()=>({workspaceId:s.workspaceId,documentRef:s.documentRef,windowId:s.windowId,revision:s.revision,viewportIds:[s.viewportId],active:true,canvasReady:true});
    const resolveTarget=(ref:TargetRef,members:readonly Resolution[]=[]):Resolution=>{
      if(ref.kind==='collection'&&ref.workspaceId===s.workspaceId&&ref.documentRef===s.documentRef&&ref.viewportId===s.viewportId&&members.length){
        const parts:number[][][]=[],ids:string[]=[];
        for(const member of members){if(member.status!=='resolved')return member;if(member.geometry.space!=='client'||!Array.isArray(member.geometry.rect))return {status:'unsupported',reason:'仅支持此视口内的独立 UI 区域'};const [x,y,w,h]=member.geometry.rect as number[];parts.push([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);ids.push(member.identity);}
        return {status:'resolved',kind:'collection',identity:JSON.stringify(ids),revision:s.revision,geometry:{space:'client-regions',outlines:parts.map(r=>[r]),toClient:[1,0,0,1,0,0],selectionIdentities:ids}};
      }
      const matched=this.matching(s,ref);
      if(!matched)return {status:'missing',reason:'控件身份或所属窗口、文档、视口不匹配'};
      if(matched.rows.length>1)return {status:'ambiguous',reason:'作用域内有多个同键控件'};
      const node=matched.rows[0]?.node;if(!node)return {status:'not-ready',reason:'控件尚未挂载，请展开对应菜单或面板'};
      if(node.closest('[hidden],[inert],[aria-hidden="true"]')||!node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})||!node.getClientRects().length)return {status:'not-ready',reason:'控件隐藏，请展开对应菜单或面板'};
      if(node.matches(':disabled,[aria-disabled="true"]'))return {status:'not-ready',reason:'控件已禁用'};
      const {left,top,width,height}=node.getBoundingClientRect();
      if(ref.locator.locatorVersion===2){
        const win=this.owner.defaultView;if(!win)return {status:'not-ready',reason:'工作台已关闭'};
        const x0=Math.max(0,left),y0=Math.max(0,top),x1=Math.min(win.innerWidth,left+width),y1=Math.min(win.innerHeight,top+height);
        if(x1<=x0||y1<=y0)return {status:'not-ready',reason:'目标在可视范围外，请滚动到目标'};
        const visible=[.5,.04,.96].some(u=>[.5,.04,.96].some(v=>node.contains(this.owner.elementFromPoint(x0+(x1-x0)*u,y0+(y1-y0)*v))));
        if(!visible)return {status:'not-ready',reason:'目标被遮挡或已滚出面板'};
      }
      return {status:'resolved',kind:'ui',identity:matched.identity,revision:s.revision,geometry:{space:'client',rect:[left,top,width,height],toClient:[1,0,0,1,0,0]}};
    };
    return {context,semanticAccess,semanticLabel:ref=>this.matching(s,ref)?.rows[0]?.spec?.label,
      semanticReference:e=>{const hit=this.candidates(s,e.target instanceof Element?e.target:null).find(h=>h.ref.locator.role!=='container');if(hit&&resolveTarget(hit.ref).status==='resolved')return hit.ref;},
      semanticNodes:ref=>this.matching(s,ref)?.rows.map(r=>r.node)??[],
      semanticActivation:e=>{const hit=this.candidates(s,e.target instanceof Element?e.target:null).find(h=>h.ref.locator.role!=='container');if(!hit||!['control','menu-item'].includes(String(hit.ref.locator.role)))return;const r=resolveTarget(hit.ref);return r.status==='resolved'?r.identity:undefined;},
      capabilities:new Set(['target.ui',...(s.viewportId.endsWith('-window')?['target.semantic-ui.v2']:[])]),resolveTarget,hitTest:(v,[x,y],kinds)=>
      v===s.viewportId&&kinds.includes('ui')?this.candidates(s,this.owner.elementFromPoint(x,y)).map(h=>h.ref).filter(r=>resolveTarget(r).status==='resolved'):[]};
  }
}
