import {blankDoc} from './state';
import {computeFlatFold} from '../core/flatFold';
import {buildDiagramFold} from '../core/geometry';
import {materialFaceInside} from '../core/materialRings';
import {modelProjection} from './modelProjection';
import type {Point} from '../core/types';
import {createDiagramProject,exportDiagramProject,importDiagramProject,type DiagramProject} from './diagramProject';
import {preferenceStorage} from './preferenceStorage';
import type {LearningDesignTask} from './diagramLearningDesign';

export interface LearningObservation {cpPanelOpen?:boolean;comparison?:boolean;editCP:string|null;tool:string;selectedLineCount:number;side:string;cpSelection?:{stateId:string;kind:string;index:number}|null}
export interface LearningTask {id:string;title:string;goal:string;hints:[string,string];target:string;question?:{answers:string[];correct:number};check?:(p:DiagramProject,o:LearningObservation,baseline?:DiagramProject)=>boolean;design?:LearningDesignTask}
export interface LearningLesson {id:string;title:string;description:string;tasks:LearningTask[];folded?:boolean;revision?:number;withdrawn?:boolean}
const current=(p:DiagramProject)=>p.steps.find(s=>s.id===p.activeStepId)!;
export const learningBottomFace=(p:DiagramProject)=>p.steps[0].pose?.result.layers.faceOrder?.[0]??0;
/** The fixed-side exercise starts flat; select a material region in its pending after CP. */
export function learningFixedCPFace(p:DiagramProject):number {
 const step=p.steps[0],graph=buildDiagramFold(p.states.find(s=>s.id===step.afterId)!.doc).graph;
 return (graph.faces_vertices??[]).findIndex((_,face)=>materialFaceInside(graph,face,[150,50]));
}
export function learningDrawPoints(p:DiagramProject,lessonId:string):Point[]{
 const points:Point[]=lessonId==='fold'?[[0,0],[200,200]]:[[100,50],[150,75]],pose=current(p).pose;
 return pose?points.map(modelProjection(pose.result.geometry.vertices,pose.view?.side==='back',pose.view?.rotation??0,pose.view?.projectionCenter).project):points;
}
export const DIAGRAM_LESSONS:LearningLesson[]=[];
export function createLearningProject(lesson:LearningLesson):DiagramProject {
 const doc=blankDoc('练习 · '+lesson.title,200,200);
 if(lesson.folded)doc.segments.push({id:'lesson-diagonal',a:[0,0],b:[200,200],assignment:'V',angle:180});
 const p=createDiagramProject(doc),s=p.steps[0],result=computeFlatFold(doc,undefined,{flatCreases:'marks'});
 if(result.geometry.status!=='ready'||result.layers.status!=='solved')throw Error('教学示例无法生成：'+result.layers.message);
 s.pose={sourceStateId:s.beforeId,sourceRevision:0,sourceDoc:structuredClone(doc),result};
 if(lesson.id==='fixed'){
  const after=p.states.find(state=>state.id===s.afterId)!;
  after.doc.segments.push({id:'lesson-pending-diagonal',a:[0,0],b:[200,200],assignment:'V',angle:180});
  after.revision=1;
 }
 s.foldLink={enabled:true,layers:'all',selectedFaces:[]};return p;
}
export type DiagramGuideTarget='fold'|'cp'|'symbols'|'catalog';
export interface LearningProgress {task:number;completed:string[];skipped:string[];project:DiagramProject;baseline?:DiagramProject;revision?:number}
const KEY='zhezhi.diagram-learning.v1';
export function loadLearningProgress(lessons:LearningLesson[]=DIAGRAM_LESSONS):Record<string,LearningProgress>{
 const raw=preferenceStorage.getItem(KEY);if(!raw)return {};
 const data=JSON.parse(raw);if(data.version!==1||!data.lessons||typeof data.lessons!=='object')throw Error('教学进度格式无效。');
 const out:Record<string,LearningProgress>={};
 for(const lesson of lessons){const entry=data.lessons[lesson.id];if(!entry)continue;
  const updated=(entry.revision??1)!==(lesson.revision??1);
  if(!Number.isInteger(entry.task)||entry.task<0||!Array.isArray(entry.completed)||!Array.isArray(entry.skipped)||[...entry.completed,...entry.skipped].some(id=>typeof id!=='string')||!updated&&(entry.task>lesson.tasks.length||[...entry.completed,...entry.skipped].some(id=>!lesson.tasks.some(t=>t.id===id))))throw Error('教学进度内容无效。');
  out[lesson.id]={...entry,project:importDiagramProject(entry.project),...(entry.baseline?{baseline:importDiagramProject(entry.baseline)}:{})};
 }return out;
}
export function saveLearningProgress(progress:Record<string,LearningProgress>){
 const lessons=Object.fromEntries(Object.entries(progress).map(([id,p])=>[id,{...p,project:exportDiagramProject(p.project),...(p.baseline?{baseline:exportDiagramProject(p.baseline)}:{})}]));
 // Preserve records whose lesson definitions are no longer installed.
 const raw=preferenceStorage.getItem(KEY);
 const previous=raw?JSON.parse(raw):{version:1,lessons:{}};
 if(previous?.version!==1||!previous.lessons||typeof previous.lessons!=='object'||Array.isArray(previous.lessons))throw Error('教学进度格式无效。');
 preferenceStorage.setItem(KEY,JSON.stringify({...previous,lessons:{...previous.lessons,...lessons}}));
}
