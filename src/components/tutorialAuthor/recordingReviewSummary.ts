import {recordingSummary,type Candidate} from '../../tutorial/author/recordingCandidates';

/** Describe only the current selection. Filters hide rows without changing the draft. */
export function recordingReviewSummary(rows:Candidate[]){
 const first=rows.find(row=>row.include&&!row.group);
 const excluded=rows.filter(row=>!row.include);
 const drawings=new Set<string>(),undos=new Set<string>();
 for(const row of excluded){
  const action=row.fact.action;
  if(row.key!==row.fact.seq||!row.issue)continue;
  if(action.kind==='draw')drawings.add(action.after);
  if(action.kind==='undo')undos.add(action.before);
 }
 const reasons=new Set<string>();
 for(const row of excluded){
  const action=row.fact.action;
  if(!row.issue){reasons.add('未勾选的操作不会加入草稿。');continue;}
  if(action.kind==='draw'&&drawings.has(action.after)&&undos.has(action.after)||
     action.kind==='undo'&&drawings.has(action.before)){
   reasons.add('你撤销了刚画的线，所以绘线和撤销都不会成为教学步骤。');
  }else if(action.kind==='boundary'&&(action.reason==='paused'||action.reason==='resumed')){
   reasons.add('暂停和继续只控制录制，学员不用重复这些操作。');
  }else if(action.kind==='undo'||action.kind==='redo'){
   reasons.add('撤销和重做只改变操作历史，不能证明学员画出了新线。');
  }else if(action.kind==='solve'&&!action.solved){
   reasons.add(action.outcome==='cancelled'?'计算已取消，没有可验证的折图。':'折图计算未成功，没有可验证的结果。');
  }else reasons.add(row.issue+'。');
 }
 return {...recordingSummary(rows),first,reasons:[...reasons]};
}
