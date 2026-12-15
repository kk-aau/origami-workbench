import type {Point} from '../core/types';
import type {DiagramPDFRect} from './diagramPDFLayout';
import type {DiagramPDFBranchCell,DiagramPDFBranchPage,DiagramPDFBranchPageSpec} from './diagramPDFBranchLayout';

export const midX=(cell:DiagramPDFRect)=>cell.x+cell.width/2;
export const midY=(cell:DiagramPDFRect)=>cell.y+cell.height/2;

export function diagramPDFBranchLocalPath(a:DiagramPDFBranchCell,b:DiagramPDFBranchCell,page:DiagramPDFBranchPage,spec:DiagramPDFBranchPageSpec):Point[] {
  const ax=midX(a),bx=midX(b),ay=midY(a),by=midY(b);
  const gap=(spec.bounds.height/page.rows-a.height)/2;
  if(a.row===b.row){
    const blocked=page.cells.some(cell=>cell.row===a.row&&midX(cell)>Math.min(ax,bx)&&midX(cell)<Math.max(ax,bx));
    if(!blocked)return [[ax+(bx>ax?1:-1)*a.width/2,ay],[bx+(ax>bx?1:-1)*b.width/2,by]];
    return [[ax,a.y],[ax,a.y-gap/2],[bx,b.y-gap/2],[bx,b.y]];
  }
  const down=b.row>a.row,startY=down?a.y+a.height:a.y,endY=down?b.y:b.y+b.height;
  if(Math.abs(a.row-b.row)===1){
    const between=(startY+endY)/2;
    return [[ax,startY],[ax,between],[bx,between],[bx,endY]];
  }
  const left=spec.bounds.x,right=left+spec.bounds.width;
  const outerX=Math.abs(ax-left)+Math.abs(bx-left)<Math.abs(ax-right)+Math.abs(bx-right)?left:right;
  const exit=startY+(down?gap:-gap),entry=endY-(down?gap:-gap);
  return [[ax,startY],[ax,exit],[outerX,exit],[outerX,entry],[bx,entry],[bx,endY]];
}
