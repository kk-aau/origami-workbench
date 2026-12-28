import type {TutorialDocument} from './contracts';

export function cardViewport(id:string){
  if(id==='diagram-toolbar')return 'diagram-window';
  return id==='compare-before'?'card-before':id==='compare-after'?'card-after':id;
}

// Adapt only a validated working copy. Keep signed work summaries untouched
// until their original controls have been checked against them.
export function adaptCardViews(doc:Pick<TutorialDocument,'steps'|'targets'|'dynamicSlots'>){
  for(const row of [...doc.steps,...doc.targets,...doc.dynamicSlots??[]]){
    if(row.workspaceId==='diagram')row.viewportId=cardViewport(row.viewportId);
  }
  for(const step of doc.steps)for(const m of step.modules){
    if(m.type==='core.workspaceReached'&&m.config.workspace==='diagram'&&typeof m.config.viewport==='string')
      m.config.viewport=cardViewport(m.config.viewport);
  }
}

export function adaptPlaybackCards(doc:TutorialDocument){
  const removed=new Set(doc.targets.filter(t=>t.kind==='ui'&&t.locator.anchor==='diagram.view.compare').map(t=>t.id));
  if(doc.steps.some(s=>s.modules.some(m=>m.targetIds.some(id=>removed.has(id)))))
    throw Error('此教程依赖已移除的对照按钮，请在作者工作台重新绑定目标。');
  adaptCardViews(doc);
}
