import type {Doc,Point} from '../core/types';
import type {CPPlacement,PlacementSource} from './cpPlacement';
import {CPComponentLibrary,type CPComponent} from './cpComponentLibrary';
import {savedCPModelSources} from './cpModelSources';
import type {FoldedModelEntry} from './foldedModelCollection';
import {editableCanvasSelection,type CanvasSelection} from './canvasSelection';
import type {DisplayLayers} from './displayLayers';
import {paperGridGeometry,type GridPattern} from './gridGeometry';
import {getGridReferenceBounds,paperOutline} from './paper';

/** Sources expose CPs only. A saved project can offer several independent
 * source patterns (one per folded model, step or archived unit). */
export interface CPModelVariant {id:string;name:string;doc:Doc;note?:string}
export interface CPModelItem {
  id:string;
  name:string;
  detail?:string;
  category?:string;
  keywords?:string[];
  thumbnail?:Doc;
  component?:CPComponent;
  load:(signal:AbortSignal)=>Promise<CPModelVariant[]>;
}
export interface CPModelSource {
  id:string;
  label:string;
  list:(signal:AbortSignal)=>Promise<{items:CPModelItem[];notice?:string}>;
}
export interface CPInsertChoice {source:PlacementSource;pose:CPPlacement;autoFit?:boolean;gridStep?:number}
export interface CPModelContext {
  doc:Doc;
  models:readonly Pick<FoldedModelEntry,'id'|'name'|'source'>[];
  editors?:{
    list:()=>Promise<{id:string;title:string;detail?:string}[]>;
    read:(id:string)=>Promise<Doc>;
  };
  selection:CanvasSelection;
  layers:DisplayLayers;
  grid?:{pattern:GridPattern;divisions:number};
}

/** The length of one lattice edge, shared with the current crease canvas. */
export function cpModelGridStep({grid,doc}:Pick<CPModelContext,'doc'|'grid'>):number|undefined{
  if(!grid)return;
  const bounds=getGridReferenceBounds(doc,grid.pattern);
  const ring=grid.pattern==='triangular'?paperOutline(doc).ring:undefined;
  return paperGridGeometry(bounds,grid.divisions,{pattern:grid.pattern},ring).stepX;
}

export function currentSelectionSource(context:CPModelContext):Doc|undefined{
  const {doc,selection,layers}=context;
  if(!selection.segments.size&&!selection.circles.size)return;
  const visible=editableCanvasSelection(doc,layers,false,selection);
  const segments=doc.segments.filter(s=>visible.segments.has(s.id)&&!s.localCPFrame);
  const objects=doc.objects?.filter(o=>o.kind==='circle'&&visible.circles.has(o.id));
  if(!segments.length&&!objects?.length)return;
  // Retain source flags through placement validation. Never turn an indexed
  // material selection into unrelated anonymous crease strokes.
  return {name:'当前选区',paper:doc.paper,segments,objects,metadata:doc.metadata};
}

function immediate(id:string,name:string,doc:Doc,detail?:string):CPModelItem{
  return {id,name,detail,thumbnail:doc,async load(signal){
    signal.throwIfAborted();
    return [{id:'cp',name,doc}];
  }};
}
export function componentItem(component:CPComponent):CPModelItem{
  return {...immediate(component.id,component.name,component.doc,component.category||'未分类'),component,category:component.category};
}

export function cpModelSources(context:CPModelContext,selection?:Doc):CPModelSource[]{
  const components:CPModelSource={id:'components',label:'我的元件',async list(signal){
    signal.throwIfAborted();
    const all=await new CPComponentLibrary().list();
    signal.throwIfAborted();
    return {items:all.map(componentItem)};
  }};
  const current:CPModelSource={id:'current',label:'当前画布',async list(signal){
    signal.throwIfAborted();
    return {items:[
      ...(selection?[immediate('selection','当前选区',selection,'已选中的可见折线和辅助圆')]:[]),
      immediate('canvas',context.doc.name,context.doc,'当前完整折痕图'),
    ]};
  }};
  const models:CPModelSource={id:'models',label:'平折模型',async list(signal){
    signal.throwIfAborted();
    return {notice:'使用本页模型计算时的展开图，保留其山谷赋型。',items:context.models.map(model=>
      immediate(model.id,model.name,model.source.doc,model.source.doc.name))};
  }};
  const editors=context.editors;
  const open:CPModelSource={id:'open',label:'已打开的折痕',async list(signal){
    signal.throwIfAborted();
    const documents=await editors!.list();
    signal.throwIfAborted();
    return {items:documents.map(item=>({id:item.id,name:item.title,detail:item.detail,async load(ticket){
      ticket.throwIfAborted();
      const doc=await editors!.read(item.id);
      ticket.throwIfAborted();
      return [{id:'editor',name:item.title,doc}];
    }}))};
  }};
  return [components,current,models,...(editors?[open]:[]),...savedCPModelSources()];
}
