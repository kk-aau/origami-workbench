import {defaultDiagramCanvas,type DiagramProject,type DiagramExportSettings} from './diagramProject';
import {defaultModelView} from './modelViewState';
import {diagramBranchTree} from './diagramBranches';

type Scope='project'|'steps'|'step'|'figures'|'paperStates'|'pose'|'view'|'result'|'layers'|'value';
const defaultView=defaultModelView(),empty:unknown[]=[];
// Edit/history snapshots are immutable. Remember only proven equal pairs;
// weak keys do not retain an old project or its large geometry bank.
const equalPairs=new WeakMap<object,WeakMap<object,Set<Scope>>>();
const childScope=(scope:Scope,key:string):Scope=>scope==='project'&&key==='steps'?'steps':scope==='steps'?'step':
  scope==='step'&&key==='processFigures'?'figures':scope==='figures'?'project':
  scope==='step'&&key==='pose'||scope==='paperStates'&&['flat','spatial','pulled'].includes(key)?'pose':
  scope==='step'&&key==='paperStates'?'paperStates':scope==='pose'&&key==='view'?'view':
  scope==='pose'&&key==='result'?'result':scope==='result'&&key==='layers'?'layers':'value';
const ignored=(scope:Scope,key:string)=>scope==='project'&&key==='activeStepId'||scope==='view'&&key==='cameras'||
  scope==='result'&&key==='warnings'||scope==='layers'&&key!=='constraints'&&key!=='relativeConstraints';

function equal(left:unknown,right:unknown,scope:Scope,depth=0):boolean {
  if(Object.is(left,right))return true;
  if(!left||!right||typeof left!=='object'||typeof right!=='object')return false;
  // Cache document/step/pose boundaries, not every coordinate and topology
  // array. A 60 MiB drawing contains millions of small objects; allocating a
  // WeakMap and Set per equal leaf used more memory than the two drawings.
  const memoize=depth<=2||scope!=='value';
  if(memoize&&equalPairs.get(left)?.get(right)?.has(scope))return true;
  if(Array.isArray(left)!==Array.isArray(right)||Object.getPrototypeOf(left)!==Object.getPrototypeOf(right))return false;
  if(Array.isArray(left)&&Array.isArray(right)&&left.length!==right.length)return false;
  // Project data is JSON-like; an unfamiliar host object is never declared
  // equal merely because it has no enumerable properties.
  if(!Array.isArray(left)&&Object.getPrototypeOf(left)!==Object.prototype&&Object.getPrototypeOf(left)!==null)return false;
  const a=left as Record<string,unknown>,b=right as Record<string,unknown>;
  const keys=new Set([...Object.keys(a),...Object.keys(b)]);
  for(const key of keys){
    if(ignored(scope,key))continue;
    let x=a[key],y=b[key];
    if(scope==='pose'&&key==='view'){x??=defaultView;y??=defaultView;}
    if(scope==='layers'){x??=empty;y??=empty;}
    if(!equal(x,y,childScope(scope,key),depth+1))return false;
  }
  if(memoize){
    let byRight=equalPairs.get(left);if(!byRight){byRight=new WeakMap();equalPairs.set(left,byRight);}
    let scopes=byRight.get(right);if(!scopes){scopes=new Set();byRight.set(right,scopes);}scopes.add(scope);
  }
  return true;
}

/** Content that needs a new persisted drawing. Panning/zooming and ordinary
 * step navigation are browsing state. Insertion drafts retain the selected
 * page for resuming work. Paper side/rotation/colors remain authored content.
 * Runtime layer certificates/diagnostics are excluded just as the model codec
 * excludes them. Explicit layer constraints and selected solutions remain. */
const branchContent=new WeakMap<DiagramProject,object>();
function orderedBranchContent(project:DiagramProject){
  const existing=branchContent.get(project);if(existing)return existing;
  const {steps:_steps,states:_states,branchSteps:_alternates,branchOrder:_order,...settings}=project;
  const root=diagramBranchTree(project),nodes=[root];
  for(let i=0;i<nodes.length;i++)for(const child of nodes[i].children)nodes.push(child);
  // Each beforeId references its parent's afterId. Sibling order comes from tree traversal.
  const content={...settings,steps:nodes.map(n=>n.step),states:[root.before,...nodes.map(n=>n.after)]};
  branchContent.set(project,content);return content;
}
export function sameDiagramProjectContent(a:DiagramProject,b:DiagramProject):boolean {
  if(a===b)return true;
  if(a.insertion&&b.insertion&&a.activeStepId!==b.activeStepId)return false;
  if(a.branchSteps?.length&&b.branchSteps?.length)return equal(orderedBranchContent(a),orderedBranchContent(b),'project');
  return equal(a,b,'project');
}

/** A bound file also stores the selected step, cameras and layer solutions. */
export function sameDiagramFileSnapshot(a:DiagramProject,b:DiagramProject):boolean {return equal(a,b,'value');}

/** Capture only changes to authored artwork, before a camera change can
 * reproject drawing handles. Equal cloned overlays and view-only transactions
 * should keep both the saved scale and the original snapshot identity. */
export function recordDiagramDrawingInk(previous:DiagramProject,next:DiagramProject,reference:{stepId:string;units:number}|null):DiagramProject {
  if(!reference||!(reference.units>0)||!Number.isFinite(reference.units)||
     previous.activeStepId!==reference.stepId||next.activeStepId!==reference.stepId)return next;
  const old=previous.steps.find(s=>s.id===reference.stepId),index=next.steps.findIndex(s=>s.id===reference.stepId);
  const step=next.steps[index];
  if(!old||!step||old===step||step.canvas?.inkUnits===reference.units||
     old.paperStates&&step.paperStates&&old.paperStates.active!==step.paperStates.active)return next;
  const from=old.simulationSurface,to=step.simulationSurface;
  if(equal(old.annotations??empty,step.annotations??empty,'value')&&equal(old.images??empty,step.images??empty,'value')&&
     equal(old.callouts??empty,step.callouts??empty,'value')&&
     (from===to||from&&to&&from.sourceStateId===to.sourceStateId&&from.sourceRevision===to.sourceRevision&&
      equal(from.sourceDoc,to.sourceDoc,'value')&&equal(from.pose.solver,to.pose.solver,'value')&&
      from.pose.progress===to.pose.progress&&equal(from.colors,to.colors,'value')))return next;
  const canvas=step.canvas??defaultDiagramCanvas(next.states.find(state=>state.id===step.beforeId)?.doc.paper.width);
  const steps=next.steps.slice();
  steps[index]={...step,canvas:{...canvas,inkUnits:reference.units}};
  return {...next,steps};
}

export interface DiagramCaptionEdits {
  name:string;activeStepId:string;captions:{id:string;title:string;description:string}[];
  exportSettings?:DiagramExportSettings|null;
}
/** Whitelist just the fields that cannot change geometry, fold lines, references or caches. */
export function diagramFileCaptionEdits(base:DiagramProject,next:DiagramProject):DiagramCaptionEdits|undefined {
  const {name:_old,activeStepId:_from,steps:before,exportSettings:previousExport,...oldDocument}=base;
  const {name,activeStepId,steps,exportSettings,...newDocument}=next;
  if(before.length!==steps.length||!equal(oldDocument,newDocument,'value'))return;
  const captions:DiagramCaptionEdits['captions']=[];
  for(let i=0;i<steps.length;i++){
    if(before[i]===steps[i])continue;
    const {title:previousTitle,description:previousDescription,...oldDrawing}=before[i];
    const {title,description,...newDrawing}=steps[i];
    if(!equal(oldDrawing,newDrawing,'value'))return;
    if(title!==previousTitle||description!==previousDescription)captions.push({id:steps[i].id,title,description});
  }
  return {name,activeStepId,captions,...(!equal(previousExport,exportSettings,'value')?{exportSettings:exportSettings??null}:{})};
}

/** A library landing page is not an open editing draft. Recovered documents
 * there are already retained in storage; only an open, unsaved project needs
 * the replacement prompt. Use the pending-caption snapshot supplied by UI. */
export function diagramProjectNeedsReplacementConfirmation(current:DiagramProject,saved:DiagramProject|null,documentOpen:boolean):boolean {
  return documentOpen&&(!saved||!sameDiagramProjectContent(current,saved));
}
