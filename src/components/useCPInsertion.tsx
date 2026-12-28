import {useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {distance} from '../core/geometry';
import {checkTransformPoint} from '../core/pointTransform';
import {alignCPPlacement,applyCPPlacement,placementMatrix,type CPPlacement} from '../app/cpPlacement';
import {beginStageDrag,changeStage,dragStage,fitStage,moveStage,pivotStage,stageHit,stageNodeAt,
  stagePoint,unstagePoint,type StageDrag,type StagePointer,type StageView} from '../app/cpStage';
import {stageBoundaryNodes,type StageNode} from '../app/cpStageBoundary';
import type {CPInsertChoice} from '../app/cpModelCatalog';
import type {DisplayLayers} from '../app/displayLayers';
import type {Doc,Point} from '../core/types';
import type {CPInsertInteraction} from './CreaseCanvas';
import {pickModelPoint} from './CPModelPreview';
import CPStageOverlay,{type Alignment} from './CPStageOverlay';
import CPPlacementBar from './CPPlacementBar';

interface Options {
  active:boolean;doc:Doc;scope:number;tool:string;commandToken:number;layers:DisplayLayers;
  onStart:()=>void;
  commit:(next:Doc,segments:Set<string>,circles:Set<string>)=>Doc|undefined;
  inform:(text:string)=>void;
}
type Owner=Pick<Options,'doc'|'scope'|'commandToken'>;
interface Session extends Owner,CPInsertChoice {
  id:string;initialAnchor:Point;drag?:StageDrag;alignment?:Alignment;selected?:StageNode;fixed?:StageNode;
  repeat:boolean;overwrite:boolean;error?:string;
}
const message=(error:unknown)=>error instanceof Error?error.message:String(error);

function alignedPreview(s:Session):CPPlacement{
  const f=s.alignment;
  if(!f?.to||!f.a||!f.b)return s.pose;
  const next={...s.pose,anchor:f.a,at:f.to,match:undefined};
  if(f.hover&&distance(f.to,f.hover)>1e-6)return alignCPPlacement(next,f.b,f.to,f.hover);
  return next;
}

export function useCPInsertion(options:Options){
  const {active,doc,scope,commandToken,tool}=options;
  const [picker,setPicker]=useState<Owner>();
  const [last,remember]=useState<CPInsertChoice>();
  const [state,render]=useState<Session>();
  const live=useRef<Session|undefined>(undefined);
  const view=useRef<StageView|undefined>(undefined);
  const taps=useRef<{session:string;node:string;handled:boolean;time:number}|undefined>(undefined);
  const owner=(item:Owner|undefined)=>!!item&&active&&item.doc===doc&&item.scope===scope&&item.commandToken===commandToken;
  const session=tool==='select'&&owner(state)?state:undefined;
  const source=session?.source,aux=session?.pose.includeAuxiliary;
  const nodes=useMemo(()=>source?stageBoundaryNodes(source,!!aux):[],[source,aux]);
  const set=useCallback((next?:Session)=>{live.current=next;render(next);},[]);
  const cancel=useCallback(()=>{setPicker(undefined);set();taps.current=undefined;},[set]);
  const open=useCallback(()=>{
    if(!active)return;
    set();setPicker({doc,scope,commandToken});
  },[active,doc,scope,commandToken,set]);
  useLayoutEffect(()=>{
    if(state&&!session)set();
    if(picker&&!owner(picker))setPicker(undefined);
  },[session,state,picker,active,doc,scope,commandToken,set]);
  useLayoutEffect(()=>{remember(undefined);},[scope]);
  function begin(choice:CPInsertChoice){
    if(!active||picker&&!owner(picker))return;
    options.onStart();setPicker(undefined);
    set({...choice,id:crypto.randomUUID(),initialAnchor:choice.pose.anchor,scope,doc,commandToken,repeat:false,overwrite:false});
  }
  const current=()=>{
    const s=live.current;
    return s&&s.id===session?.id&&owner(s)?s:undefined;
  };
  function preview(s:Session,pose:CPPlacement,extra:Partial<Session>={}){
    placementMatrix(pose);
    if(!Number.isFinite(pose.scale*Math.max(1,s.source.bounds.maxX-s.source.bounds.minX,s.source.bounds.maxY-s.source.bounds.minY)))
      throw Error('预放尺寸超出可显示范围。');
    set({...s,pose,error:undefined,...extra});
  }
  function update(patch:Partial<CPPlacement>){
    const s=current();if(!s||s.drag||s.alignment)return;
    try{
      let pose=changeStage(s.pose,patch);
      let {fixed,selected}=s;
      if(patch.includeAuxiliary===false&&(fixed||selected)){
        const remaining=stageBoundaryNodes(s.source,false);
        if(fixed&&!remaining.some(n=>n.id===fixed?.id)){pose=pivotStage(pose,s.initialAnchor);fixed=undefined;}
        if(selected&&!remaining.some(n=>n.id===selected?.id))selected=undefined;
      }
      preview(s,pose,{fixed,selected});
    }catch(error){set({...s,error:message(error)});}
  }
  function move(point:Point){
    const s=current();if(!s||s.drag||s.alignment)return;
    try{preview(s,moveStage(s.pose,point));}
    catch(error){set({...s,error:message(error)});}
  }
  function fit(s:Session){
    if(!view.current)return;
    try{
      const fitted=fitStage(doc,s.source,s.pose,view.current);
      preview(s,s.fixed?{...fitted,at:s.pose.at}:fitted,{autoFit:false});
    }
    catch(error){set({...s,autoFit:false,error:message(error)});}
  }
  function togglePin(s:Session,node:StageNode){
    const fixed=node.id===s.fixed?.id?undefined:node;
    preview(s,pivotStage(s.pose,fixed?.point??s.initialAnchor),{fixed,selected:node,drag:undefined});
  }
  function confirm(){
    const s=current();if(!s||s.drag||s.alignment||s.autoFit)return;
    try{
      const result=applyCPPlacement(doc,s.source,s.pose,{layers:options.layers,overwrite:s.overwrite});
      const next=options.commit(result.doc,result.segmentIds,result.circleIds);
      if(!next){set({...s,error:'未能提交到当前折痕图，请核对工程状态。'});return;}
      remember({source:s.source,pose:s.pose,gridStep:s.gridStep});
      set(s.repeat?{...s,doc:next,id:crypto.randomUUID(),error:undefined,selected:undefined}:undefined);
      options.inform('已插入「'+s.source.doc.name+'」'+result.segmentIds.size+' 条线'+
        (result.circleIds.size?'、'+result.circleIds.size+' 个圆':'')+'，可一次撤销。');
    }catch(error){set({...s,error:message(error)});}
  }
  function step(action:'scale'|'rotate',direction:1|-1){
    const s=current();if(!s||s.alignment||s.drag)return;
    update(action==='scale'?{scale:s.pose.scale*(direction===1?1.1:1/1.1)}:{rotation:(s.pose.rotation+15*direction)%360});
  }
  function back(s:Session){
    const f=s.alignment;if(!f)return;
    set({...s,alignment:f.to?{a:f.a,b:f.b}:f.b?{a:f.a}:f.a?{}:undefined,error:undefined});
  }
  function onKey(e:KeyboardEvent){
    const s=current();if(!s)return false;
    const key=e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey||e.altKey)return ['x','v','a'].includes(key);
    if(key==='enter'){
      if((e.target as Element)?.closest?.('button,summary'))return false;
      if(!e.repeat)confirm();
      return true;
    }
    if(key==='backspace'&&s.alignment){back(s);return true;}
    if(key==='v'){if(!e.repeat)update({swap:!s.pose.swap});return true;}
    if(key==='r'){update({rotation:(s.pose.rotation+(e.shiftKey?-90:90))%360});return true;}
    if(['+','=','-','_'].includes(key)){step('scale',key==='-'||key==='_'?-1:1);return true;}
    if(key==='['||key===']'){step('rotate',key==='['?-1:1);return true;}
    if(key.startsWith('arrow')){
      const delta=e.shiftKey?1:.1;
      move([s.pose.at[0]+(key==='arrowleft'?-delta:key==='arrowright'?delta:0),
        s.pose.at[1]+(key==='arrowup'?-delta:key==='arrowdown'?delta:0)]);
      return true;
    }
    return key==='delete'||key==='backspace'||key.length===1;
  }

  function nodeAt(s:Session,p:Point,units:number,touch=false){
    return stageNodeAt(nodes,s.source,s.pose,p,units,touch);
  }
  function align(s:Session,phase:'down'|'move'|'up',e:StagePointer){
    const f=s.alignment!;
    if(!f.b){
      const p=nodeAt(s,e.raw,e.units,e.touch)?.point??pickModelPoint(s.source,unstagePoint(s.pose,e.raw),
        (e.touch?17:11)*e.units/s.pose.scale,s.pose.includeAuxiliary);
      if(phase!=='up'){
        set({...s,alignment:{...f,hover:p&&stagePoint(s.pose,p)}});return;
      }
      if(!p){set({...s,error:'请点选预放图样的端点、交点、圆心或外框节点。'});return;}
      if(f.a&&distance(f.a,p)<=1e-6){set({...s,error:'两个参考点需要分开。'});return;}
      set({...s,alignment:f.a?{a:f.a,b:p}:{a:p},error:undefined});return;
    }
    const point=e.snap(e.raw);
    checkTransformPoint(point);
    if(phase!=='up'){
      set({...s,alignment:{...f,hover:point},error:undefined});return point;
    }
    if(!f.to)set({...s,alignment:{...f,to:point,hover:undefined},error:undefined});
    else{
      const pose=alignCPPlacement({...s.pose,anchor:f.a!},f.b,f.to,point);
      preview(s,pose,{alignment:undefined,fixed:undefined,selected:undefined,initialAnchor:f.a!});
    }
    return point;
  }
  function onPointer(phase:'down'|'move'|'up',e:StagePointer):Point|void{
    const s=current();if(!s)return;
    try{
      if(s.alignment)return align(s,phase,e);
      if(phase==='down'){
        const node=nodeAt(s,e.raw,e.units,e.touch);
        const drag=beginStageDrag(s.source,s.pose,e,node,s.fixed);
        set({...s,drag,selected:node,error:undefined});return;
      }
      const drag=s.drag;if(!drag)return;
      const moved=drag.moved||distance(drag.press,e.raw)>=(drag.kind==='translate-node' ? .25 : 3)*drag.units;
      const up=phase==='up';
      if(!moved){
        if(!up)return;
        const node=drag.node;
        if(node&&drag.kind!=='translate-node'){
          const last=taps.current;
          const time=performance.now();
          const twice=last?.session===s.id&&last.node===node.id&&!last.handled&&time-last.time<=500;
          taps.current={session:s.id,node:node.id,handled:twice,time};
          if(twice)togglePin(s,node);else set({...s,drag:undefined,selected:node});
          return;
        }
        taps.current=undefined;
        if(drag.kind==='move'||drag.kind==='outside'){
          const point=e.snap(e.raw);
          preview(s,moveStage(s.pose,point),{drag:undefined});return point;
        }
        set({...s,drag:undefined});return;
      }
      taps.current=undefined;
      const {pose,target}=dragStage(drag,e);
      preview(s,pose,{drag:up?undefined:{...drag,moved:true},error:drag.kind==='pinned'?'基点已固定。拖其他节点缩放，或中键拖节点整体移动。':undefined});
      return target;
    }catch(error){set({...s,drag:undefined,pose:s.drag?.start??s.pose,error:message(error)});}
  }
  const interaction:CPInsertInteraction|undefined=session?{
    session:session.id,onPointer,onCancel:cancel,onKey,onWheel:step,
    onView(next){view.current=next;const s=current();if(s?.autoFit)fit(s);},
    onAbort(){const s=current();if(s?.drag)set({...s,pose:s.drag.start,drag:undefined,error:undefined});},
    hasNode(p,units,touch){return !session.alignment&&!!nodeAt(session,p,units,touch);},
    onDoubleClick(p,units){
      const s=current();if(!s||s.drag||s.alignment)return;
      const node=nodeAt(s,p,units),last=taps.current;
      if(!node||last?.handled&&last.session===s.id&&last.node===node.id&&performance.now()-last.time<450)return;
      togglePin(s,node);taps.current=undefined;
    },
    cursor(p,units){
      if(session.alignment)return 'crosshair';
      if(session.drag)return session.drag.kind==='pinned'?'not-allowed':'grabbing';
      if(!p)return 'default';
      const node=nodeAt(session,p,units);
      if(node){
        if(node.id===session.fixed?.id)return 'pointer';
        const q=stagePoint(session.pose,node.point),[x,y]=session.pose.at;
        const index=Math.round(Math.atan2(q[1]-y,q[0]-x)*4/Math.PI);
        return ['ew-resize','nwse-resize','ns-resize','nesw-resize'][(index+4)%4];
      }
      const hit=stageHit(session.source,session.pose,p,units);
      return hit==='rotate'?'grab':session.fixed?'default':hit==='move'?'move':'crosshair';
    },
    preview(units,p){
      const pose=alignedPreview(session);
      return <CPStageOverlay source={session.source} pose={pose} units={units} drag={session.drag} alignment={session.alignment}
        nodes={nodes} fixed={session.fixed} selected={session.selected} hover={p?nodeAt(session,p,units):undefined}/>;
    }
  }:undefined;
  const toolbar=session&&<CPPlacementBar source={session.source} pose={alignedPreview(session)} gridStep={session.gridStep}
    fixed={!!session.fixed} selected={!!session.selected} alignment={session.alignment} busy={!!session.drag||!!session.autoFit}
    error={session.error} repeat={session.repeat} overwrite={session.overwrite} update={update} move={move}
    change={patch=>{const s=current();if(s)set({...s,...patch,error:undefined});}}
    fit={()=>{const s=current();if(s)fit(s);}}
    togglePin={()=>{const s=current();const node=s?.fixed??s?.selected;if(s&&node){togglePin(s,node);taps.current=undefined;}}}
    align={()=>{const s=current();if(s){taps.current=undefined;set({...s,alignment:s.alignment?undefined:{},error:undefined});}}}
    back={()=>{const s=current();if(s)back(s);}}
    confirm={confirm} cancel={cancel} open={open}/>;
  return {interaction,toolbar,cancel,open,begin,dialogOpen:owner(picker),last};
}
