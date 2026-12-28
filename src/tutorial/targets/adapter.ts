import {drawingPoint,recordingPoints} from './drawingPoint';
import type {Resolution,TargetRef,WorkspaceAdapter,WorkspaceContext} from '../contracts';
import type {Doc,Point} from '../../core/types';
import {collectionResult,cpTargets,reference,sameScope,type CPScope,type GeometryTargetIndex,type PickFilter} from './cp';
import {customGeometry,type Affine} from './shapes';

// This is the target-facing portion of the existing adapter contract. The flow
// runtime owns event subscriptions and module overlays.
export type TargetAdapter=Pick<WorkspaceAdapter,'context'|'capabilities'|'transform'|'resolveTarget'|'hitTest'>&{
  recordingPoints?:(points:Point[])=>TargetRef[];
  semanticReference?:(e:Event)=>TargetRef|undefined;
  semanticActivation?:(e:Event)=>string|undefined;
  semanticNodes?:(ref:TargetRef)=>HTMLElement[];
  semanticAccess?:(ref:TargetRef)=>import('./controlAccess').AccessPrompt|undefined;
  semanticLabel?:(ref:TargetRef)=>string|undefined;
};
export function resolveTargetTree(adapter:Pick<TargetAdapter,'resolveTarget'>,ref:TargetRef,targets:ReadonlyMap<string,TargetRef>,seen=new Set<string>()):Resolution{
  if(seen.has(ref.id))return {status:'unsupported',reason:'集合循环引用'};
  const next=new Set([...seen,ref.id]);
  const members=(ref.members??[]).map((id):Resolution=>{
    const member=targets.get(id);
    return member?resolveTargetTree(adapter,member,targets,next):{status:'missing',reason:'集合成员不存在'};
  });
  return adapter.resolveTarget(ref,members);
}
export function cpAdapter(doc:Doc,scope:CPScope,windowId:string,projection:()=>Affine|undefined):TargetAdapter{
  return geometryAdapter(scope,windowId,projection,()=>cpTargets(doc,scope.revision));
}
export function geometryAdapter(scope:CPScope,windowId:string,projection:()=>Affine|undefined,getIndex:()=>GeometryTargetIndex,viewportOutline?:()=>Point[][]):TargetAdapter{
  const edit=scope.workspaceId==='edit';
  const context=():WorkspaceContext=>({workspaceId:scope.workspaceId??'diagram',documentRef:scope.documentRef,windowId,revision:scope.revision,active:true,canvasReady:!!projection(),viewportIds:[scope.viewportId]});
  return {context,capabilities:new Set(['target.point','target.edge',...edit?[]:scope.phase==='main'?['target.material-face']:['target.material-face','target.cp-region'],'target.region','target.collection']),
    recordingPoints(points){return projection()?recordingPoints(getIndex(),scope,points):[];},
    transform(viewport){const m=projection();if(!m||viewport!==scope.viewportId)throw Error('CP 视口尚未就绪');return m;},
    hitTest(viewport,client,kinds){
      const m=projection();if(viewport!==scope.viewportId||!m)return [];
      const [a,b,c,d,e,f]=m,det=a*d-b*c;if(!det)return [];
      const x=client[0]-e,y=client[1]-f,p:Point=[(d*x-c*y)/det,(a*y-b*x)/det];
      const index=getIndex();
      const front=kinds.includes('material-face')?index.frontFaceAt?.(p):undefined;
      return kinds.filter(k=>['point','edge','cp-region','material-face'].includes(k)).flatMap(k=>(k==='edge'&&!edit?['atomic','source']:[edit?'source':'atomic']).flatMap(grain=>(k==='material-face'&&front?[front]:index.pick(p,k as PickFilter,m,6,grain)).map(row=>reference(row,scope))));
    },
    resolveTarget(ref,members){
      if(!sameScope(ref,scope))return {status:'missing',reason:'文档、折序步骤、状态或视口不匹配'};
      const m=projection();if(!m)return {status:'not-ready',reason:'目标视口尚未挂载或当前隐藏'};
      let result:Resolution;
      try{
        if(ref.kind==='region')result={status:'resolved',kind:ref.kind,identity:JSON.stringify(ref.locator),revision:scope.revision,geometry:{rings:ref.locator.shape==='viewport'&&viewportOutline?viewportOutline():customGeometry(ref.locator)}};
        else if(ref.kind==='point'&&'drawingPoint' in ref.locator){
          const point=drawingPoint(getIndex(),scope,ref);
          if(!point)return {status:'missing',reason:'画线端点不在当前纸面或顶点不存在'};
          result={status:'resolved',kind:'point',identity:point.identity,revision:scope.revision,geometry:{rings:point.rings}};
        }else result=ref.kind==='collection'?collectionResult(ref,members,scope):getIndex().resolve(ref,scope);
      }catch(error){return {status:'unsupported',reason:String(error)};}
      if(result.status!=='resolved')return result;
      return {...result,geometry:{...result.geometry,space:'model',toClient:[...m]}};
    }};
}
