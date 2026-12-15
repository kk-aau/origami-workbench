import type {usePanelPosition} from '../../ui/usePanelPosition';

export function PickGrip({position}:{position:ReturnType<typeof usePanelPosition>}) {
  return <button type="button" className="pick-grip" data-gesture="drag" aria-label="移动拾取条"
    title="拖动拾取条 · 方向键移动 · Shift 微调 · 双击或 Home 复位"
    {...position.dragProps} onKeyDown={position.key} onDoubleClick={position.reset}>
    <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true">{[4,10].flatMap(x=>[4,9,14].map(y=><circle key={x+'-'+y} cx={x} cy={y} r="1.35" fill="currentColor"/>))}</svg>
  </button>;
}
