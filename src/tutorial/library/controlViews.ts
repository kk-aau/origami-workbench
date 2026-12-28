import type {TutorialDocument} from '../contracts';
import {semanticLocator} from '../targets/semantic';

const legacy=new Map([
  ['edit-line-tool','edit.tool.line'],['edit-toolbar','edit.view.focus-canvas'],
  ['diagram-line-tool','diagram.tool.line'],
]);

/** Called on an isolated, already-validated playback copy. A toolbar button
 * may be unmounted in compact mode. Its old specialized viewport cannot be
 * awaited until the learner has revealed it. Keep stored definitions intact. */
export function adaptLegacyControlViews(doc:TutorialDocument,instances:{id:string;viewports:string[]}[]){
  for(const instance of instances){
    for(const [viewport,anchor] of legacy){
      const same=(row:{documentRef:string;viewportId:string})=>row.documentRef===instance.id&&row.viewportId===viewport;
      const rows=doc.steps.filter(same),refs=doc.targets.filter(same);
      if(!rows.length||!refs.length||refs.some(t=>t.kind!=='ui'||t.phase!=='main'||t.locator.anchor!==anchor||t.locator.locatorVersion!==undefined))continue;
      if(rows.some(s=>s.navigation==='learner'||s.desktopSurface||s.modules.some(m=>m.type==='core.workspaceReached')))continue;
      const next=rows[0].workspaceId+'-window';
      if(!instance.viewports.includes(next))instance.viewports.push(next);
      for(const t of refs){
        t.viewportId=next;
        t.locator=semanticLocator({anchor,role:'control',label:''});
      }
      for(const s of rows)s.viewportId=next;
    }
  }
}
