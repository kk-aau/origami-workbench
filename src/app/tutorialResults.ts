import type {DiagramProject} from './diagramProject';
import type {Doc,FlatFoldResult,FlatLayerAdjustment,FlatLayerPreference} from '../core/types';
import {diagramLayerAnalysisKey,validDiagramLayerCertificate} from './diagramLayerAnalysis';
import type {TutorialAnimation} from './tutorialAnimation';
import {tutorialPaper,tutorialPoseKey,tutorialStepKey} from './tutorialBakeKey';
import {hydrateTutorialFold} from './tutorialFold';

export type TutorialLayerCommand={relativeConstraints:FlatLayerPreference[]}|{layerAdjustment:FlatLayerAdjustment};

const relationPairs=(rows:FlatLayerPreference[]=[])=>rows.map(({below,above})=>[below,above]);

function layerInput(project:DiagramProject,command:TutorialLayerCommand){
  const index=project.steps.findIndex(s=>s.id===project.activeStepId),step=project.steps[index],pose=step?.pose;
  if(!pose||pose.sourceStateId!==step.beforeId||step.simulationSurface||!diagramLayerAnalysisKey(project,step.id))
    throw Error('当前纸面与随课层序来源不一致。');
  const action='relativeConstraints' in command
    ?['relative',relationPairs(command.relativeConstraints)]
    :['adjust',command.layerAdjustment.face,command.layerAdjustment.direction,command.layerAdjustment.side];
  const {graph}=pose.result.geometry;
  const key=JSON.stringify([index,tutorialPaper(pose.sourceDoc),tutorialPoseKey(pose),pose.result.layers.faceOrder,
    graph?.edges_vertices,graph?.edges_assignment,pose.layerSolutionIndex??0,action]);
  const checked=(result:FlatFoldResult)=>{
    const current=pose.result;
    const required='relativeConstraints' in command?command.relativeConstraints:current.layers.relativeConstraints;
    const expected={...pose,result:{...current,layers:{...current.layers,relativeConstraints:required}}};
    const hydrated=hydrateTutorialFold(expected.sourceDoc,result);
    // The workspace compares serialized constraints. Retain the caller's field
    // order only after matching every recorded pair in sequence.
    if(JSON.stringify(relationPairs(required))!==JSON.stringify(relationPairs(hydrated.layers.relativeConstraints)))
      throw Error('随课层序与指定关系不符。');
    if(required)hydrated.layers.relativeConstraints=structuredClone(required);
    if(!validDiagramLayerCertificate(hydrated,expected)||
       JSON.stringify(hydrated.geometry.vertices)!==JSON.stringify(current.geometry.vertices)||
       JSON.stringify(hydrated.geometry.faces)!==JSON.stringify(current.geometry.faces)||
       hydrated.geometry.startingFace!==current.geometry.startingFace)
      throw Error('随课层序与当前纸面或指定关系不符。');
    return hydrated;
  };
  return {key,checked};
}

export interface TutorialResults {
  version:1;
  source:string;
  initial:{index:number;key:string;result:FlatFoldResult}[];
  folds:{key:string;result:FlatFoldResult}[];
  layers?:{key:string;result:FlatFoldResult}[];
  animations:TutorialAnimation[];
}

function initialKey(p:DiagramProject,index:number){
  const step=p.steps[index],pose=step?.pose;
  if(!pose||pose.spatial||pose.paperDeformation)return;
  const state=p.states.find(s=>s.id===pose.sourceStateId);
  if(!state||state.revision!==pose.sourceRevision)return;
  const {faces,vertices,startingFace}=pose.result.geometry;
  return JSON.stringify([index,tutorialPaper(state.doc),faces,vertices,startingFace,pose.layerSolutionIndex??0]);
}

/** Read only from verified built-in assets or an immutable release blob.
 * Regular diagram import continues to discard saved solver certificates. */
export function parseTutorialResults(raw:string,source:string):TutorialResults{
  const pack=JSON.parse(raw) as TutorialResults;
  if(pack?.version!==1||pack.source!==source||!Array.isArray(pack.initial)||!Array.isArray(pack.folds)||!Array.isArray(pack.animations))
    throw Error('随课计算数据与练习工程不符，请检查教程版本。');
  if(pack.layers!==undefined&&!Array.isArray(pack.layers))throw Error('随课层序数据格式无效。');
  for(const rows of [pack.initial,pack.folds,pack.animations,pack.layers??[]]){
    const seen=new Set<string>();
    for(const row of rows){
      if(!row||typeof row.key!=='string'||!row.key||seen.has(row.key))throw Error('随课计算数据缺少唯一操作标识。');
      seen.add(row.key);
    }
  }
  return pack;
}

/** Session-local copies only. A lookup supplies a result, never a command,
 * detector event, project mutation, or substitute for a learner action. */
export class DiagramLessonResults{
  private data:TutorialResults;
  private starting=new Set<string>();
  private damaged=false;
  constructor(readonly source:string,pack:TutorialResults|undefined,readonly recording=false){
    if(pack&&pack.source!==source)throw Error('随课工程摘要不匹配。');
    this.data=pack?structuredClone(pack):{version:1,source,initial:[],folds:[],animations:[]};
  }
  restore(project:DiagramProject){
    this.starting.clear();
    for(const [index,step] of project.steps.entries()){
      const key=initialKey(project,index);
      if(!key||!step.pose)continue;
      this.starting.add(key);
      const entry=this.data.initial.find(row=>row.index===index&&row.key===key);
      if(!entry){
        if(!this.recording)throw Error('缺少与起始纸面匹配的随课层序，请重新准备教材。');
        continue;
      }
      const result=hydrateTutorialFold(step.pose.sourceDoc,entry.result);
      step.pose.result=result;
      step.pose.layerSolutionIndex=result.layers.solutionIndex;
      if(step.paperStates?.active==='flat')step.paperStates.flat=step.pose;
    }
    return project;
  }
  rememberStart(project:DiagramProject){
    if(!this.recording||this.data.initial.length===this.starting.size)return;
    for(const [index,step] of project.steps.entries()){
      const pose=step.pose;
      if(!pose||pose.result.layers.status!=='solved'||this.data.initial.some(row=>row.index===index))continue;
      const key=initialKey(project,index);
      if(!key||!this.starting.has(key))continue;
      try{
        // Import marks the original drawing as modified while its layer
        // certificate is discarded. Only the frozen starting geometry above
        // and a fresh verified layer analysis can enter the author snapshot.
        const result={...pose.result,geometry:{...pose.result.geometry,modified:undefined}};
        this.data.initial.push({index,key,result:hydrateTutorialFold(pose.sourceDoc,result)});
      }
      catch{this.damaged=true;}
    }
  }
  lookup(project:DiagramProject,doc:Doc){
    let key:string;
    try{key=tutorialStepKey(project,project.activeStepId,'fold');}
    catch(error){if(!this.recording)throw error;this.damaged=true;return;}
    const match=this.data.folds.find(row=>row.key===key);
    if(match)return {key,result:hydrateTutorialFold(doc,match.result)};
    if(!this.recording)throw Error('操作与随课折图不符。请核对折线位置、山谷类型、作用纸层和固定侧，再点下一步。');
    return {key};
  }
  rememberFold(key:string,doc:Doc,result:FlatFoldResult){
    if(!this.recording||this.data.folds.some(row=>row.key===key))return;
    try{this.data.folds.push({key,result:hydrateTutorialFold(doc,result)});}
    catch{this.damaged=true;}
  }
  lookupLayers(project:DiagramProject,command:TutorialLayerCommand):FlatFoldResult|undefined{
    if(!this.data.layers)return;
    const {key,checked}=layerInput(project,command);
    const row=this.data.layers.find(item=>item.key===key);
    if(row)return checked(row.result);
    if(!this.recording)throw Error('操作与随课层序不符，请核对纸面、方向和已有上下关系。教程作者可在试播时录入此操作。');
  }
  rememberLayers(project:DiagramProject,command:TutorialLayerCommand,result:FlatFoldResult){
    if(!this.recording)return;
    try{
      const {key,checked}=layerInput(project,command);
      const rows=this.data.layers??=[];
      if(rows.some(row=>row.key===key))return;
      const index=project.steps.findIndex(step=>step.id===project.activeStepId);
      // Only the original, already verified imported surface can carry the
      // importer's modified flag. Never clear it for a newly edited pose.
      const original=result.geometry.modified&&this.data.initial.some(row=>row.key===initialKey(project,index));
      rows.push({key,result:checked(original?{...result,geometry:{...result.geometry,modified:undefined}}:result)});
    }catch{this.damaged=true;}
  }
  animation(project:DiagramProject,stepId:string){
    try{
      const key=tutorialStepKey(project,stepId);
      const row=this.data.animations.find(row=>row.key===key);
      if(row)return row;
    }catch{if(this.recording)this.damaged=true;}
    return this.recording?undefined:null;
  }
  rememberAnimation=(row:TutorialAnimation)=>{
    if(this.recording&&!this.data.animations.some(a=>a.key===row.key))this.data.animations.push(structuredClone(row));
  };
  encode(){
    if(this.damaged||!this.data.initial.length||this.starting.size!==this.data.initial.length)
      throw Error('尚未取得完整、可核验的起始纸层或折图，本次未保存随课数据。');
    return JSON.stringify(this.data);
  }
}
