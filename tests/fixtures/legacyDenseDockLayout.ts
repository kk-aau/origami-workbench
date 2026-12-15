// Frozen calculation for the old dock size regression. Not used by the editor.
import type {DockGroup} from '../../src/app/orieditaToolLayout';

export function denseDockLayout(groups:DockGroup[],width:number,height:number,requestedColumns=0){
  const columns=requestedColumns||Math.max(4,Math.min(8,Math.floor((width+2)/46)));
  const rows=groups.reduce((n,g)=>n+Math.ceil(g.tools.length/columns),0);
  const headingHeight=20;
  const fullRow=Math.floor((height-groups.length*headingHeight)/Math.max(1,rows))-2;
  const showHeadings=fullRow>=22;
  const rowHeight=Math.max(1,Math.min(36,showHeadings?fullRow:Math.floor((height-groups.length*2)/Math.max(1,rows))-2));
  const showLabels=rowHeight>=22&&(width-(columns-1)*2)/columns>=42;
  return {columns,rowHeight,showHeadings,showLabels,iconSize:Math.max(1,Math.min(18,rowHeight-(showLabels?14:4)))};
}

// 0.13.53-tauri.79 · src/app/orieditaToolLayout.ts · SHA-256 8d0e91519cbad418875a28b6e0bffe58c708e2838bf27410db9711829672426d
export const legacyLeftGroups:DockGroup[]=[
  {"name":"绘图与构造","tools":["line","bisect","rabbitear","localflat","extend","perpendicular","reflection","parallel","continuous","fishbone","transverse","offsetparallel","voronoi","midperp","ratio","addvertex"]},
  {"name":"选择与变换","tools":["select","unselect","selectpolygon","selectlasso","moveselection","movefour","copyselection","copyfour","rotatecopyselection","mirrorselection","mirrorline"]},
  {"name":"修改与整理","tools":["erase","replacetype","deletetype","regionalswap","divide","mergevertex","mergecrossvertex","trim"]},
  {"name":"扩展","tools":["eraseedge","eraseaux","pan","measure","restrictedline","makemountain","makevalley","makeedge","makeaux","unselectpolygon","unselectlasso","selectcross","unselectcross","axiom5","axiom7","foldableinput","foldabledraw","reflectionlines","bisectlines","drawdivide","drawratio","lengthen","cycletype","alternatecollinear","alternatecross","eraseoverlap","erasecross","regioncheck","backgroundposition","advancetype","operationframe"]},
];
