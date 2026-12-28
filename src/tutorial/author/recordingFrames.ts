import type {RecordingFact,RecordArea} from './recording';
import type {FrameWriter} from '../workSnapshots';
import {sampleWork} from '../workSnapshots';
import type {WorkFrame} from '../workFrames';

/** On a trusted commit wait for the editor's React layout effects. A following
 * input or stop flushes synchronously before the controls can unmount. The
 * next operation shares its predecessor's exact post-state, including CP
 * transfers. Storage completion order cannot reorder the recorded steps. */
export class RecordingFrames {
  private tail:Promise<WorkFrame>;
  private pending?:{fact:RecordingFact;before?:ReturnType<typeof sampleWork>};
  private last?:RecordingFact;
  private start?:ReturnType<typeof sampleWork>;
  private timer?:ReturnType<typeof setTimeout>;
  private failure?:Error;
  private disposed=false;
  constructor(initial:WorkFrame,private writer:FrameWriter,private documentFor:(workspace:RecordArea)=>string,
    private readonly fail:(message:string)=>void){
    this.tail=Promise.resolve(initial);
  }
  beforeInput(area:RecordArea){
    this.flush();
    if(this.disposed||this.failure)return;
    // Capture the immutable pre-command document and the committed view, not
    // pointer coordinates or the user's keyboard input. No blob is written
    // until the corresponding application operation actually commits.
    try{this.start=sampleWork(this.documentFor(area));}
    catch{this.start=undefined;}
  }
  committed(fact:RecordingFact){
    this.flush();
    const before=this.start;this.start=undefined;
    if(this.disposed||this.failure||fact.action.kind==='boundary')return;
    this.pending={fact,before:before?.state.workspace===fact.area?before:undefined};
    this.timer=setTimeout(()=>this.flush(),0);
  }
  flush(){
    clearTimeout(this.timer);
    const pending=this.pending;this.pending=undefined;
    if(!pending||this.disposed||this.failure)return;
    const {fact,before:sampleBefore}=pending;
    const area=fact.action.kind==='open'?'edit':fact.action.kind==='apply'?'diagram':fact.area;
    try{
      const sample=sampleWork(this.documentFor(area));
      const previous=this.tail,prior=this.last;this.last=fact;
      // The first frame is the original workspace before the isolated copy
      // mounted. Later boundaries include settled camera and panel changes.
      const next=prior&&sampleBefore?this.writer.save(sampleBefore):previous;
      this.tail=Promise.all([previous,next,this.writer.save(sample)]).then(([priorEnd,before,after])=>{
        if(priorEnd.workspace!==before.workspace)throw Error('前序步骤的工作区已失效。');
        if(before.workspace!==fact.area||after.workspace!==area)throw Error('前后操作的工作区不连续。');
        if(!this.disposed){
          if(prior?.work)prior.work.after=before;
          fact.work={before,after};
        }
        return after;
      });
      void this.tail.catch(error=>this.reject(error));
    }catch(error){this.reject(error);}
  }
  private reject(reason:unknown){
    if(this.disposed||this.failure)return;
    this.failure=Error('录制工作状态未能保存，请重试。'+String(reason).slice(0,220));
    this.fail(this.failure.message);
  }
  async ready(){
    this.flush();await this.tail;
    if(this.failure)throw this.failure;
    if(this.disposed)throw Error('录制已取消。');
  }
  cancel(){this.disposed=true;clearTimeout(this.timer);this.pending=undefined;this.last=undefined;this.start=undefined;}
}
