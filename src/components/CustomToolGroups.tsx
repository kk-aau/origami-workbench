import {ToolCategoryIcon,CanvasGlyph} from './CanvasSectionTitle';
import {useContext,cloneElement,useLayoutEffect,useId,useMemo,type CSSProperties,type ReactNode} from 'react';
import {TOOL_GUIDES,type Tool} from '../app/tools';
import {DOCK_LABELS} from '../app/orieditaToolLayout';
import {matchesCreaseTerm} from '../app/creaseTermSearch';
import {TOOL_LAYOUT_ACTIONS,TOOL_LAYOUT_ITEM_IDS,toolLayoutPoolGroups,type ToolLayoutActionId,type ToolLayoutItemId,type ToolLayoutSide} from '../app/toolLayoutPreferences';
import type {ToolShortcuts} from '../app/toolShortcuts';
import type {ToolLayoutController} from './useToolLayout';
import {dragLayoutEntry} from './toolLayoutDrag';
import {ToolLayoutName} from './ToolLayoutControls';
import {Icon} from './Fields';
import OverlayScrollArea from './OverlayScrollArea';
import {EditToolScope,PracticeContext} from './tutorialAuthor/PracticeContext';
import {Semantic} from './tutorialAuthor/SemanticWorkspace';
import {TutorialEditTarget} from './TutorialEditTarget';
import {playbackAt} from '../tutorial/localPlayback';
export interface DockToolProps {
 tool: Tool;
 drawingSwap?: boolean;
 onTool: (tool: Tool) => void;
 onShortcut: (tool: Tool) => void;
 bindings: ToolShortcuts;
}
export type ToolLayoutActions=Record<ToolLayoutActionId,()=>void>;
const actionIcons:Record<ToolLayoutActionId,string>={'action:check':'check','action:duplicates':'eraseoverlap','action:merge':'mergevertex','action:cross-merge':'mergecrossvertex','action:fold-conflicts':'regioncheck','action:empty-branches':'trim'};
export function layoutItemName(id:string){return TOOL_LAYOUT_ACTIONS.find(item=>item.id===id)?.name??TOOL_GUIDES[id as Tool]?.name??id;}
function Grip({item=false}:{item?:boolean}){return <svg className={'tool-layout-grip-icon'+(item?' tool-layout-item-grip':'')} viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">{[4,9].flatMap(x=>[4,9,14].map(y=><circle key={`${x}-${y}`} cx={x} cy={y} r="1.2"/>))}</svg>;}
export default function CustomToolGroups({layout,side,actions,query='',surface='rail',collapsible=false,groupLeading,...props}:DockToolProps&{layout:ToolLayoutController;side:ToolLayoutSide|'pool';actions:ToolLayoutActions;query?:string;surface?:'rail'|'canvas';collapsible?:boolean;groupLeading?:Record<string,ReactNode>}){
 const scope=useContext(EditToolScope),practice=useContext(PracticeContext);
 const {editing,template,drag,drop}=layout;
 const contentPrefix=useId(),{expanded,setExpanded}=layout;
 useLayoutEffect(()=>{if(collapsible)layout.showToolGroup(props.tool);},[collapsible,props.tool,template.id]);
 const isPool=side==='pool',columnCount=isPool?0:template.columns[side],iconPalette=surface==='rail'&&!editing&&!isPool&&!query.trim();
 const groups=useMemo(()=>{
  if(side==='pool')return toolLayoutPoolGroups(template.unassigned);
  if(!editing&&side==='left'&&query.trim()){
   const search=query.trim().toLowerCase(),direct:ToolLayoutItemId[]=[],related:ToolLayoutItemId[]=[];
   for(const id of TOOL_LAYOUT_ITEM_IDS){
    if(matchesCreaseTerm(id,search))direct.push(id);
    else if(`${layoutItemName(id)} ${DOCK_LABELS[id as Tool]??''} ${TOOL_GUIDES[id as Tool]?.usage??''} ${id}`.toLowerCase().includes(search))related.push(id);
   }
   return [{id:'search-results',name:'搜索结果',side,items:[...direct,...related]}];
  }
  return template.groups.filter(group=>group.side===side);
 },[template,side,query,editing]);
 const selectedGroup=template.groups.find(group=>group.items.includes(layout.selectedItem??'')),selectedIndex=selectedGroup?.items.indexOf(layout.selectedItem??'')??-1,selectedInPool=template.unassigned.includes(layout.selectedItem??'');
 return <div className={'custom-tool-groups'+(editing?' is-editing':'')+(collapsible&&!editing?' is-collapsible':'')+(iconPalette?' is-icon-palette':'')} data-tool-layout-owner={editing?layout.dragOwner:undefined} data-tool-layout-side={side} data-tool-layout-surface={surface} data-tool-layout-columns={columnCount||'auto'}>
  <OverlayScrollArea viewportClassName={'custom-tools-viewport'+(isPool?' tool-layout-pool-viewport':'')+(isPool&&drop?.side==='pool'?' is-drop-target':'')} viewportProps={{'aria-label':isPool?'未分配工具池':side==='left'?'左侧工具':'右侧工具',style:{'--tool-layout-grid':columnCount?`repeat(${columnCount},minmax(0,1fr))`:undefined} as CSSProperties}}>
   {groups.map(group=>{
    const atGroup=drop?.side===side&&drop.surface===surface&&drop.groupId===group.id,groupDrop=drag?.kind==='group'&&drag.id!==group.id&&atGroup,allActions=group.items.length>0&&group.items.every(id=>id.startsWith('action:'));
    const canCollapse=collapsible&&!editing&&!isPool&&!query.trim(),expandedKey=`${template.id}:${group.id}`,isExpanded=!canCollapse||(expanded[expandedKey]??(group.id==='types'||group.items.includes(props.tool))),contentId=`${contentPrefix}-${encodeURIComponent(group.id)}`;
    return <section key={group.id} className={'custom-tool-group'+(drag?.kind==='group'&&drag.id===group.id?' is-dragging':'')+(groupDrop?' is-group-drop '+(drop.after?'group-drop-after':'group-drop-before'):'')+(drag?.kind==='tool'&&atGroup&&!drop.itemId?' is-tool-drop':'')} data-layout-group={group.id} aria-label={group.name}>
     <header>{editing&&!isPool?<><button type="button" className="tool-layout-grip" aria-label={`拖动分组 ${group.name}`} draggable={false} data-internal-drag="group" onPointerDown={event=>dragLayoutEntry(event,layout,{kind:'group',id:group.id},group.name)}><Grip/></button><ToolLayoutName name={group.name} label={`分组名称 ${group.id}`} onCommit={name=>layout.renameGroup(group.id,name)}/><button type="button" className="tool-layout-side-button" title={side==='left'?'将整组移到右侧':'将整组移到左侧'} aria-label={`${group.name}移到${side==='left'?'右侧':'左侧'}`} onClick={()=>layout.moveGroup(group.id,side==='left'?'right':'left')}>{side==='left'?'→':'←'}</button><button type="button" aria-label={`收回分组 ${group.name}`} title="移除分组，工具放回中间工具池" onClick={()=>layout.removeGroup(group.id)}>×</button></>:canCollapse?<Semantic anchor="edit.group.toggle" role="control" label={group.name} itemKey={group.id}><button className="tool-category-toggle" type="button" aria-expanded={isExpanded} aria-controls={contentId} onClick={()=>setExpanded(previous=>({...previous,[expandedKey]:!isExpanded}))}><ToolCategoryIcon group={group.id}/><span>{group.name}</span><CanvasGlyph name="expand"/></button></Semantic>:<h2>{iconPalette&&<ToolCategoryIcon group={group.id}/>}{group.name}</h2>}</header>
     <div id={contentId} hidden={!isExpanded}>
     {!editing&&groupLeading?.[group.id]&&<div className="tool-category-leading">{groupLeading[group.id]}</div>}
     <div className={'custom-tool-grid'+(allActions?' has-actions':'')} style={allActions&&!iconPalette?{'--tool-layout-grid':`repeat(${isPool?3:Math.min(2,columnCount||2)},minmax(0,1fr))`} as CSSProperties:undefined}>
      {group.items.map(id=>{const action=TOOL_LAYOUT_ACTIONS.find(item=>item.id===id),tool=id as Tool,name=layoutItemName(id),chosen=editing?layout.selectedItem===id:props.tool===id||id==='regionalswap'&&!!props.drawingSwap,atDrop=drag?.kind==='tool'&&drop?.surface===surface&&drop.side===side&&drop.itemId===id;
       const unavailable=practice&&(!!action||['localcp','regionalswap'].includes(id));
       const button=<button disabled={unavailable} type="button" key={id} data-layout-tool={id} data-tool={action?undefined:id} className={(drag?.id===id?'is-dragging ':'')+(atDrop?drop.after?'drop-after ':'drop-before ':'')+(!iconPalette&&!allActions&&columnCount!==1&&(action||[...(DOCK_LABELS[tool]??name)].length>4)?'is-wide-tool':'')} aria-label={name} aria-pressed={chosen} draggable={false} data-internal-drag={editing?'tool':undefined} title={unavailable?'此操作需要主工程或全局设置，练习中不可用':editing?`${name} · 拖动排序或移至其他分组`:action?name:`${name} · ${TOOL_GUIDES[tool].usage}${props.bindings[`tool:${tool}`]?' · '+props.bindings[`tool:${tool}`]:''} · 右击设置快捷键`} onClick={event=>{if(editing)layout.setSelectedItem(id);else if(action)actions[action.id]();else {props.onTool(tool);if(id==='line')playbackAt(event.currentTarget)?.uiActivated(event.nativeEvent,'edit.tool.line');}}} onContextMenu={event=>{event.preventDefault();event.stopPropagation();if(!editing&&!action)props.onShortcut(tool);}} onKeyDown={event=>{if(!editing&&!action&&(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')){event.preventDefault();event.stopPropagation();props.onShortcut(tool);}}} onPointerDown={event=>dragLayoutEntry(event,layout,{kind:'tool',id,groupId:group.id},name)}>{editing&&<Grip item/>}<Icon name={action?actionIcons[action.id]:tool}/><span>{action?name:DOCK_LABELS[tool]??name}</span></button>;
       const register=(element:typeof button)=>editing||surface!=='rail'?element:<Semantic key={id} anchor={action?'edit.'+id:'edit.tool.'+id} role="control" label={name}>{element}</Semantic>;
       if(id==='line'&&scope&&!editing&&surface==='rail')return <TutorialEditTarget key={id} lineTool {...scope} revision={scope.documentRef}>{ref=>register(cloneElement(button,{ref}))}</TutorialEditTarget>;
       return register(button);
      })}
     </div>
     {editing&&!group.items.length&&<div className="tool-layout-empty-group">将工具拖到这里</div>}
     {!editing&&query.trim()&&!group.items.length&&<p className="tool-layout-search-empty">没有匹配的工具</p>}
     </div>
    </section>;
   })}
   {!groups.length&&<p className="tool-layout-empty-group">{isPool?'工具已全部放入两侧；可将侧栏工具拖回这里。':editing?'将中间工具或其他分组拖到这里':query.trim()?'没有匹配的工具':'此侧尚未放置工具'}</p>}
   {editing&&!isPool&&<button className={'tool-layout-add-group'+(drop?.side===side&&drop.surface===surface&&!drop.groupId?' is-drop-target':'')} type="button" onClick={()=>layout.addGroup(side)}>＋ 新建分组<span>也可将中间工具拖到此处</span></button>}
  </OverlayScrollArea>
  {editing&&layout.selectedItem&&(isPool?selectedInPool:selectedGroup?.side===side)&&<div className="tool-layout-selection"><strong>{layoutItemName(layout.selectedItem)}</strong><label><span>移到分组</span><select aria-label={`${isPool?'中间':side==='left'?'左侧':'右侧'}选中工具移到分组`} value={selectedGroup?.id??'pool'} onChange={event=>event.target.value==='pool'?layout.returnItem(layout.selectedItem!):layout.moveItem(layout.selectedItem!,event.target.value)}><option value="pool">中间 · 未分配工具池</option>{template.groups.map(group=><option key={group.id} value={group.id}>{group.side==='left'?'左':'右'} · {group.name}</option>)}</select></label><div>{isPool?<><button type="button" onClick={()=>layout.moveItemToSide(layout.selectedItem!,'left')}>移到左侧</button><button type="button" onClick={()=>layout.moveItemToSide(layout.selectedItem!,'right')}>移到右侧</button></>:<><button type="button" disabled={selectedIndex<=0} onClick={()=>layout.moveItem(layout.selectedItem!,selectedGroup!.id,selectedIndex-1)}>前移</button><button type="button" disabled={selectedIndex>=selectedGroup!.items.length-1} onClick={()=>layout.moveItem(layout.selectedItem!,selectedGroup!.id,selectedIndex+1)}>后移</button><button type="button" onClick={()=>layout.returnItem(layout.selectedItem!)}>放回中间</button></>}<button type="button" onClick={()=>layout.setSelectedItem(null)}>取消选择</button></div></div>}
 </div>;
}
