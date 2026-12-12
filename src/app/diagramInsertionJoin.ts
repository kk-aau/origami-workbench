import {collinearOverlap,epsilonFor,interpolate,parameter} from '../core/geometry';
import {defaultAngle,validateDoc,type Doc,type Point,type Segment} from '../core/types';
import {diffDiagramFoldCP} from './diagramFoldLink';
import type {DiagramCPState} from './diagramProject';

function comparisonCP(doc:Doc):Doc {
  validateDoc(doc);
  // Keep the authored M/V/U type, including a zero-degree mountain or valley.
  // Canonical angles let the existing interval subtraction compare types only.
  const segments:Segment[]=[];
  for(const segment of doc.segments){
    if(segment.assignment==='F'||segment.assignment==='A')continue;
    const angle=defaultAngle(segment.assignment);
    segments.push(segment.angle===angle?segment:{...segment,angle});
  }
  return {...doc,segments};
}

function creaseMismatch(changed:Segment,other:Doc,atEnd:boolean):Error {
  // A reversed or subdivided line can cover several assignments. Describe one
  // actual overlap, excluding lines that merely cross or share an endpoint.
  const eps=epsilonFor(other);
  const overlap=(s:Segment)=>collinearOverlap(changed,s,eps);
  const otherFold=other.segments.find(s=>(s.assignment==='M'||s.assignment==='V'||s.assignment==='U')&&overlap(s))??
    other.segments.find(s=>s.assignment==='F'&&overlap(s));
  let {a,b}=changed;
  if(otherFold){
    const t0=parameter(otherFold.a,changed),t1=parameter(otherFold.b,changed);
    a=interpolate(changed.a,changed.b,Math.max(0,Math.min(t0,t1)));
    b=interpolate(changed.a,changed.b,Math.min(1,Math.max(t0,t1)));
  }
  const expected=atEnd?otherFold:changed,actual=atEnd?changed:otherFold;
  const labels={M:'山折',V:'谷折',U:'未指派折痕',F:'已有折痕',B:'纸边',A:'辅助线'};
  const label=(s?:Segment)=>s?labels[s.assignment]:'无折痕';
  const point=(p:Point)=>'（'+p.map(v=>Number(v.toFixed(7))).join('，')+'）';
  const action=!expected||expected.assignment==='F'?'请将插入末步的这一段设为已有折痕或移除。':'请在插入末步恢复这一区段的原折痕类型。';
  return Error(`回接处的折痕类型或位置与原步骤不同。展开图${point(a)}至${point(b)}，原步骤操作前为${label(expected)}，插入末步操作后为${label(actual)}。${action}若要保留当前折叠动作，可点“下一步”另加一步，在“步骤与保持”中放置“返回步骤”符号，将“返回目标步骤”设为插入段第 1 步，再点“完成并接回”。`);
}

/** Rejoin on unfolded crease coverage. IDs, segment direction, subdivision,
 * target angles and existing marks do not identify an operation. */
export function assertDiagramInsertionJoin(expected:DiagramCPState,actual:DiagramCPState):void {
  const before=comparisonCP(expected.doc),after=comparisonCP(actual.doc);
  if(before.paper.width!==after.paper.width||before.paper.height!==after.paper.height)
    throw Error('回接处的纸张尺寸与原步骤不同。');
  const added=diffDiagramFoldCP(before,after),removed=diffDiagramFoldCP(after,before);
  if(added.some(s=>s.assignment==='B')||removed.some(s=>s.assignment==='B'))
    throw Error('回接处的纸张边界与原步骤不同。');
  if(added.length)throw creaseMismatch(added[0],expected.doc,true);
  if(removed.length)throw creaseMismatch(removed[0],actual.doc,false);
}
