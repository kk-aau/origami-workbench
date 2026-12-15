import {DiagramFullAnimationSession,type DiagramFullAnimationEntry} from './diagramFullAnimation';
import {selectAutomaticSinkGuide} from './diagramAutomaticSinkPlan';
import {diagramSinkGuide,findAutomaticSinkPattern} from './diagramSinkGuide';
import type {DiagramProject} from './diagramProject';
import {sinkPhaseAt} from './diagramPlaybackProgress';

/** Worker-local projection. Original step and CP indices remain public.
 * Only materialize a guide when the selected continuous range reaches it.
 * Previously solved clips retain their positions in the session's cache. */
export class DiagramPlaybackSequence {
  private source:DiagramProject;
  private working:DiagramProject;
  private session:DiagramFullAnimationSession;
  private start=0;
  private next=0;
  private firstLeg:number[]=[0];
  private sourceOfLeg:number[]=[];
  constructor(source:DiagramProject){
    this.source={...source,steps:[...source.steps],states:[...source.states]};
    this.working={...source,steps:[...source.steps],states:[...source.states]};
    this.session=new DiagramFullAnimationSession(this.working);
  }
  /** The worker receives the next real step and its new CP only once.
   * The two arrays may have different lengths after inserting a sink guide. */
  append(index:number,step:DiagramProject['steps'][number],after:DiagramProject['states'][number]){
    if(index!==this.source.steps.length)throw Error('演示步骤传输顺序不一致，请重新准备。');
    this.source.steps.push(step);this.source.states.push(after);
    this.working.steps.push(step);this.working.states.push(after);
  }
  prepare(index:number,start:number,progress:(index:number,message:string)=>void=()=>{},position=0):DiagramFullAnimationEntry {
    if(!Number.isInteger(index)||!Number.isInteger(start)||start<0||start>index||index>=this.source.steps.length||!Number.isFinite(position)||position<0||position>1)throw Error('演示步骤范围无效。');
    if(this.start!==start){
      this.working={...this.source,steps:[...this.source.steps],states:[...this.source.states]};
      this.session=new DiagramFullAnimationSession(this.working);
      this.next=start;this.start=start;this.firstLeg=[];this.firstLeg[start]=start;
      this.sourceOfLeg=[];
    }
    while(this.next<=index){
      const i=this.next,leg=this.firstLeg[i],step=this.source.steps[i],before=this.source.states[i],after=this.source.states[i+1];
      let count=1;
      try{
        const pattern=!step.insideReverseSpine&&before?.id===step.beforeId&&after?.id===step.afterId?findAutomaticSinkPattern(before.doc,after.doc):undefined;
        if(pattern&&!diagramSinkGuide(this.source,step.id)){
          const previous=i===start?undefined:this.session.boundary(leg-1,start,(v,t)=>progress(this.sourceOfLeg[v],t));
          progress(i,'正在计算开放沉折撑开姿态…');
          const context=previous?{working:this.working,leg,previous}:undefined;
          const {project:legs,opening,closing}=selectAutomaticSinkGuide(this.source,i,pattern,message=>progress(i,message),context);
          this.session.adoptPreparedSink(start,leg,previous,opening,closing);
          this.working.steps.splice(leg,1,legs.steps[0],legs.steps[1]);
          this.working.states.splice(leg+1,0,legs.states[1]);
          count=2;
        }
      }catch(error){
        const v=(error as {stepIndex?:number}).stepIndex;
        throw Object.assign(new Error(error instanceof Error?error.message:'无法生成开放沉折中间态。'),{stepIndex:v!==undefined?this.sourceOfLeg[v]??i:i});
      }
      this.sourceOfLeg[leg]=i;if(count===2)this.sourceOfLeg[leg+1]=i;
      this.firstLeg[++this.next]=leg+count;
    }
    const first=this.firstLeg[index],dual=this.firstLeg[index+1]-first===2,phase=dual?sinkPhaseAt(position):undefined;
    try{
      const entry=this.session.prepare(first+(phase??0),start,(v,t)=>progress(this.sourceOfLeg[v],t));
      const beforeLabel=phase===1?'开放沉折中间态':`CP${index}`,afterLabel=phase===0?'开放沉折中间态':`CP${index+1}`;
      return {...entry,index,automaticSinkPhase:phase,clip:{...entry.clip,beforeLabel,afterLabel}};
    }catch(error){
      const v=(error as {stepIndex?:number}).stepIndex;
      throw Object.assign(new Error(error instanceof Error?error.message:'无法准备当前步骤。'),{stepIndex:v!==undefined?this.sourceOfLeg[v]??index:index});
    }
  }
}
