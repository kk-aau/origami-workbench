import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tutorialScenarios} from './tutorial-scenarios';
import {bakeLayers} from './bake-layer-guide';
import {bakeMultilayer} from './bake-multilayer-guide';
import {prepareTutorialFold} from '../src/app/tutorialFold';
import {bakeTutorialAnimation} from '../src/app/tutorialAnimation';
import {DiagramLessonResults} from '../src/app/tutorialResults';
import {importDiagramProject} from '../src/app/diagramProject';
import type {GuideAsset} from '../src/tutorial/library/builtins';

const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
async function bake(id:string){
  const root='src/tutorial/library/guides/',name=root+id+'.manifest.json';
  const guide:GuideAsset=JSON.parse(readFileSync(name,'utf8'));
  const raw=readFileSync(root+guide.project,'utf8');
  if(hash(raw)!==guide.projectHash||hash(readFileSync(root+guide.draft,'utf8'))!==guide.draftHash)throw Error('教材来源已改变');
  if(guide.key==='software.layer-order'||guide.key==='software.multilayer-valley'){
    const text=guide.key==='software.layer-order'?bakeLayers(raw):bakeMultilayer(raw);
    guide.baked=id+'.results.json';guide.bakedHash=hash(text);
    writeFileSync(root+guide.baked,text);
    writeFileSync(name,JSON.stringify(guide,null,2));
    console.log(id,'prepared',Buffer.byteLength(text),'bytes');
    return;
  }
  const scenes=await tutorialScenarios(guide.key,raw);
  const builder=new DiagramLessonResults(guide.projectHash,undefined,true);
  builder.restore(importDiagramProject(raw));
  builder.rememberStart(scenes.initial);
  for(const row of scenes.folds){
    const key=builder.lookup(row.project,row.doc)!.key;
    builder.rememberFold(key,row.doc,prepareTutorialFold(row.doc,row.fixed,row.previous));
  }
  for(const p of scenes.animations)builder.rememberAnimation(bakeTutorialAnimation(p,p.activeStepId));
  const text=builder.encode(),data=JSON.parse(text);
  if(data.folds.length!==scenes.folds.length||data.animations.length!==scenes.animations.length)throw Error('重复或缺失的随课资源');
  guide.baked=id+'.results.json';guide.bakedHash=hash(text);
  writeFileSync(root+guide.baked,text);
  writeFileSync(name,JSON.stringify(guide,null,2));
  console.log(id,data.initial.length,'initial',data.folds.length,'folds',data.animations.length,'animations',Buffer.byteLength(text),'bytes');
}
async function main(){for(const id of ['fold-effects','stacked-corner','layer-order','multilayer-valley'])await bake(id);}
void main().catch(error=>{console.error(error);process.exitCode=1;});
