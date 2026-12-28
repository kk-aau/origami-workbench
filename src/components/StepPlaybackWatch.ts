/** Only the animation frame loop can finish a viewing. Pausing preserves its start. */
export class StepPlaybackWatch {
  private fromStart = false;
  complete = false;

  play(progress:number) {
    if(progress===0)this.fromStart=true;
  }

  seek() {
    this.fromStart=false;
  }

  finish(onComplete?:()=>void) {
    if(!this.fromStart||this.complete||!onComplete)return;
    this.complete=true;
    onComplete();
  }

  hint(playing:boolean,progress:number) {
    if(this.complete)return '已完整播放，请点右上角 × 关闭';
    if(!playing&&progress===0)return '请点「播放」看完本步';
    if(!this.fromStart)return '请点「重播」从头看完本步';
    return playing?'请看到动画自动停止':'请点「播放」继续观看';
  }
}
