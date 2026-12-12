import type {Doc,Segment} from '../core/types';
import {createDiagramProject,defaultDiagramCanvas,validateDiagramProject,type DiagramProject,type DiagramStep} from './diagramProject';
import {precreaseIsCurrent,precreaseSegments,precreaseSpans,precreaseInstruction,precreaseDependencies,selectedPrecreaseWitness,precreaseStepKey,validatePrecreaseProject,type PrecreaseProject} from './precrease';

/** Versioned plan stays in the first CP's metadata. Every boundary is real
 * flat F/0° material; the fold-and-unfold intent is attached only to its step.
 * A future richer illustration converter can replay the original certificates
 * without recovering geometry from SVG or inferring an axis from text. */
export function precreaseToDiagram(input:PrecreaseProject,sheetId:number,idFactory=()=>crypto.randomUUID()):DiagramProject{
 const source=validatePrecreaseProject(input);
 if(!precreaseIsCurrent(source))throw Error('预折设置已变化，请重新规划后生成折序草稿。');
 const sheet=source.result!.data.sheets.find(s=>s.id===sheetId),sequence=sheet?.sequence;
 if(!sheet||!sequence||!sequence.steps.length)throw Error('这张纸没有可以转换的预折步骤。');
 const boundary:Segment[]=sheet.outline.map((a,i)=>({id:`precrease-border-${i}`,a:[...a],b:[...sheet.outline[(i+1)%sheet.outline.length]],assignment:'B',angle:0}));
 const start:Doc={name:source.name,paper:{...source.source.paper},segments:boundary,metadata:{precreaseSource:structuredClone(source)}};
 const project=createDiagramProject(start,idFactory);
 project.name=source.name+(source.result!.data.sheets.length>1?` · 纸张 ${sheetId+1}`:'')+(sequence.status==='complete'?'':' · 部分草稿');
 project.states=[project.states[0]];project.steps=[];
 let cumulative=boundary;
 for(const raw of sequence.steps){
  const key=precreaseStepKey(sheet.id,raw.id),edit=source.edits[key],segments=precreaseSegments(sheet,raw),spans=precreaseSpans(raw),before=project.states.at(-1)!;
  cumulative=[...cumulative,...segments];
  const after={id:idFactory(),revision:0,doc:{name:project.name,paper:{...start.paper},segments:structuredClone(cumulative),metadata:{precreaseStep:{version:1,planId:source.id,sheetId,stepId:raw.id,dependencies:precreaseDependencies(sequence,raw,selectedPrecreaseWitness(source,sheet,raw))}}}};
  const description=[precreaseInstruction(source,sheet,raw),raw.side==='back'?'此步从纸张背面操作。':'',!raw.exact?'此步含近似定位或使用近似参考，请核对误差。':'',!raw.marks_exist?'部分定位参考尚不清晰，请核对后完善图解。':'',edit?.notes??''].filter(Boolean).join('\n');
  const intents=segments.map((segment,i):Segment=>({...segment,assignment:spans[i].direction==='mountain'?'M':'V',angle:spans[i].direction==='mountain'?-180:180}));
  const step:DiagramStep={id:idFactory(),title:edit?.title??`预折 ${raw.id}${raw.kind==='aux'?' · 辅助定位':raw.kind==='press'?' · 局部压痕':raw.kind==='grid'?' · 网格':''}`,description,beforeId:before.id,afterId:after.id,pose:null,canvas:defaultDiagramCanvas(start.paper.width),viewMode:'manual',
   foldLink:{enabled:true,layers:'all',selectedFaces:[],precreases:intents,drawingVersion:1},
   annotations:intents.map(s=>({id:idFactory(),kind:'line',a:[...s.a],b:[...s.b],style:s.assignment==='M'?'mountain':'valley',color:s.assignment==='M'?'#c65a46':'#426f99',width:.4,foldAction:'precrease'}))};
  project.states.push(after);project.steps.push(step);
 }
 project.activeStepId=project.steps[0].id;
 validateDiagramProject(project);
 return project;
}
