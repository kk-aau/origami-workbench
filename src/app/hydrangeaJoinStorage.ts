import type {Point} from '../core/types';
import type {HydrangeaSolution,unitCP} from './hydrangeaLibrary';
import {assembleJoin,validateJoinFrame} from './hydrangeaJoinGeometry';
import {joinRuleLabels,type JoinEdit,type JoinFrame,type JoinInput,type JoinPose,type JoinRule,type JoinSource} from './hydrangeaJoinTypes';

function pose({turn,flip}:JoinPose):JoinPose {
  if(![0,1,2,3].includes(turn)||typeof flip!=='boolean') throw Error('连接单元的转向或翻面设置无效。');
  return {turn,flip};
}

function copyFrame(frame:JoinFrame,rule:JoinRule):JoinFrame {
  if(rule!=='direct'&&rule!=='custom') throw Error('独立方框只能用于直接连接或自定义结果。');
  validateJoinFrame(frame);
  return {width:frame.width,height:frame.height,first:[...frame.first],second:[...frame.second]};
}

function point(p:Point):Point {
  if(!Array.isArray(p)||p.length!==2||!Number.isFinite(p[0])||!Number.isFinite(p[1]))
    throw Error('连接差异的端点无效。');
  return [p[0],p[1]];
}

function edit({a,b,before,after}:JoinEdit):JoinEdit {
  const left=point(a),right=point(b);
  if(left[0]===right[0]&&left[1]===right[1]||before===after||
    ![before,after].every(ink=>ink===null||ink==='M'||ink==='V'||ink==='B'))
    throw Error('连接差异的线段或山谷标记无效。');
  return {a:left,b:right,before,after};
}

// Historical sources can have the same ID, different revisions, or no live entry.
// Reuse exactly the CP and layer normalization used by the individual units.
export function joinSnapshot(input:JoinInput,copyCP:typeof unitCP,
  copySolution:(s:HydrangeaSolution)=>HydrangeaSolution):JoinInput {
  const {name,notes,layout,rule,changes,status,message,solution,centerDistance}=input;
  function source({unitId,revision,name,cp}:JoinSource):JoinSource {
    if(typeof unitId!=='string'||!unitId.trim()||!Number.isSafeInteger(revision)||revision<1||
      typeof name!=='string'||!name.trim()||name.length>120) throw Error('连接单元的来源无效。');
    return {unitId,revision,name:name.trim(),cp:copyCP(cp)};
  }
  if(typeof name!=='string'||!name.trim()||name.length>120||typeof notes!=='string'||notes.length>4000)
    throw Error('请填写不超过 120 字的连接名称，备注最多 4000 字。');
  if(!layout||!['right','below'].includes(layout.direction)||typeof rule!=='string'||!Object.hasOwn(joinRuleLabels,rule)||
    !Array.isArray(changes)) throw Error('连接方向、规则或差异列表无效。');
  if(!['verified','failed','unverified'].includes(status)||typeof message!=='string'||status==='failed'&&!message.trim()||
    (status==='verified')!==(solution!==undefined)) throw Error('连接验证状态与层序解或失败说明不符。');
  if(centerDistance!==undefined&&(status!=='verified'||!Number.isFinite(centerDistance)||centerDistance<0))
    throw Error('连接中心距无效。');
  return {name:name.trim(),notes,first:source(input.first),second:source(input.second),
    layout:{direction:layout.direction,first:pose(layout.first),second:pose(layout.second),
      ...(layout.frame===undefined?{}:{frame:copyFrame(layout.frame,rule)})},rule,
    cp:copyCP(input.cp),changes:changes.map(edit),status,message,
    ...(solution!==undefined?{solution:copySolution(solution)}:{}),...(centerDistance!==undefined?{centerDistance}:{})};
}

/** Rebuild the connection, never the fold. Keep only the previous catalog's exact
 * geometry inputs, so a directory edit needn't assemble every pair again. */
export function verifyJoinGeometry(joins:JoinInput[],cache?:Set<string>) {
  const current=new Set<string>();
  for(const join of joins){
    const {first,second,rule,layout,cp,changes}=join;
    if(cache){
      const key=JSON.stringify([first.cp,second.cp,rule,layout,cp,changes]);
      current.add(key);
      if(cache.has(key)) continue;
    }
    verifyAssembly(join);
  }
  if(cache){
    cache.clear();
    for(const key of current) cache.add(key);
  }
}

function verifyAssembly({first,second,rule,layout,cp,changes}:JoinInput) {
  const expected=assembleJoin(first.cp,second.cp,layout,rule,rule==='custom'?cp:undefined);
  if(expected.cp.paper.width!==cp.paper.width||expected.cp.paper.height!==cp.paper.height||
    expected.cp.segments.length!==cp.segments.length||cp.segments.some(({a,b,angle,assignment},i)=>{
      const s=expected.cp.segments[i];
      return a[0]!==s.a[0]||a[1]!==s.a[1]||b[0]!==s.b[0]||b[1]!==s.b[1]||angle!==s.angle||assignment!==s.assignment;
    })) throw Error('连接结果与来源或生成设置不符。');
  if(JSON.stringify(changes)!==JSON.stringify(expected.changes.map(edit))) throw Error('连接差异与实际折线不符。');
}
