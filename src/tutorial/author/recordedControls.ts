import type {TargetRef} from '../contracts';
import {activationAllowed,validSemantic} from '../targets/semantic';

/** Only registered, reversible practice actions can be emitted as a click.
 * Transfers, solves, history, uploads and file commands use their own evidence
 * or stay outside the recording. No caption, path or pointer position is read. */
export function recordableControl(ref:TargetRef){
  if(ref.kind!=='ui'||!validSemantic(ref.locator)||!activationAllowed(ref)||ref.viewportId!==ref.workspaceId+'-window')return false;
  const anchor=String(ref.locator.anchor);
  return ref.workspaceId==='diagram'?
    /^diagram\.(?:tool|lineType|grid|fold|panel|precision|symbols?|layers?|view|properties|zoom|arrow)\./.test(anchor)||
      /^diagram\.project\.(?:basic|learning|diagnostic|animation|fullAnimation|simulation|seam)$/.test(anchor)||
      /^diagram\.(?:cp\.(?:before|after|link)|step\.(?:next|previous|overview|select|create|insert|copy)|paper\.(?:existing|xray|flip|fixOrientation))$/.test(anchor):
    ref.workspaceId==='edit'&&(/^(?:edit\.(?:tool|preset|rail|group|grid|view|style|paper|toggle)\.|command\.execute\.)/.test(anchor)||anchor==='command.search');
}
const names:Record<string,string>={
 'diagram.project.basic':'基本信息','diagram.project.learning':'使用教程','diagram.project.animation':'步骤动画','diagram.project.fullAnimation':'全程演示',
 'diagram.project.simulation':'三维模拟','diagram.project.seam':'对边求折角','diagram.project.diagnostic':'查看问题',
 'diagram.tool.select':'选择','diagram.tool.line':'线段','diagram.tool.mirror-copy':'镜像复制','diagram.tool.ratio-point':'比例分点','diagram.tool.special-point':'特殊取点',
 'diagram.lineType.valley':'谷线','diagram.lineType.mountain':'峰线','diagram.lineType.crease':'折痕','diagram.lineType.boundary':'边界',
 'diagram.fold.fold':'折叠','diagram.fold.precrease':'预折','diagram.panel.drawing':'绘图','diagram.panel.lineType':'线段类型','diagram.panel.layers':'纸层顺序',
 'diagram.panel.fold':'折线效果','diagram.panel.precision':'精确构造','diagram.panel.drawing-toggle':'绘图与纸层',
 'diagram.step.next':'下一步','diagram.step.previous':'上一步','diagram.step.create':'新建步骤',
 'diagram.cp.before':'操作前 CP','diagram.cp.after':'操作后 CP','diagram.view.overview':'整页预览','diagram.view.properties':'更多属性',
 'edit.tool.line':'线段','edit.tool.select':'选择','edit.rail.select':'选择','command.search':'查找工具',
};
export function controlName(ref?:TargetRef){
  const anchor=String(ref?.locator.anchor??'');
  return names[anchor]??'高亮控件';
}
