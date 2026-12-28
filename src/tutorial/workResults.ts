import type {WorkState} from './workState';

// Compare changes the command actually made. Geometry and stroke lineage have
// separate business detectors. Never compare two windows' pixel sizes or the
// random IDs of objects created independently by a learner.
export function controlledValues(state:WorkState){
  if(state.workspace==='edit'){
    const {tool,assignment,gridScope,divisions,diagonalGrid,snap,lockBoundary,focused,keepSelection,panels}=state;
    return {tool,assignment,gridScope,divisions,diagonalGrid,snap,lockBoundary,focused,keepSelection,
      gridCollapsed:panels?.gridCollapsed,styleCollapsed:panels?.styleCollapsed};
  }
  const {stepIndex,tool,lineStyle,foldAction,newFoldAngle,comparison,overview,editCP,toolsCollapsed,
    lineToolsOpen,lineTypesOpen,foldToolsOpen,precisionOpen,layersOpen,propertiesOpen,tab,canvas,symbol}=state;
  return {stepIndex,tool,lineStyle,foldAction,newFoldAngle,comparison,overview,editCP,toolsCollapsed,
    lineToolsOpen,lineTypesOpen,foldToolsOpen,precisionOpen,layersOpen,propertiesOpen,tab,symbol,...canvas,
    phase:comparison?state.comparisonPhase:null};
}
export function expectedChange(before:WorkState,after:WorkState){
  if(before.workspace!==after.workspace)return;
  const a:Record<string,unknown>=controlledValues(before);
  const changed=Object.entries(controlledValues(after)).filter(([k,v])=>v!==undefined&&v!==a[k]);
  if(!changed.length)return;
  return (current:WorkState)=>{
    if(current.workspace!==after.workspace)return false;
    const c:Record<string,unknown>=controlledValues(current);
    return changed.every(([k,v])=>c[k]===v);
  };
}
