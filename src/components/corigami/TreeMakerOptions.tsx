import {NumberField} from '../Fields';
import {defaultTreeMakerSettings,type TreeMakerSettings} from '../../app/corigami/treeMaker';

type Props={
  value:TreeMakerSettings;disabled:boolean;
  onChange:(settings:TreeMakerSettings)=>void;onClose:()=>void;
};

export default function TreeMakerOptions({value,disabled,onChange,onClose}:Props){
  const changed=value.projection!=='auto'||value.angle!==0||!value.rotate;
  return <section className="co-advanced" aria-label="TreeMaker 高级选项">
    <div className="co-opt-scroll">
      <div className="co-opt-tools">
        <div className="co-opt-title">
          <h2>高级选项</h2><span>TreeMaker</span>
          <button type="button" disabled={disabled||!changed} onClick={()=>onChange(defaultTreeMakerSettings)}>全部重置</button>
          <button type="button" aria-label="关闭高级选项" onClick={onClose}>×</button>
        </div>
      </div>
      <div className="co-opt-row co-tm-row">
        <label>骨架投影
          <select value={value.projection} disabled={disabled}
            onChange={e=>onChange({...value,projection:e.target.value as TreeMakerSettings['projection']})}>
            <option value="auto">自动选择</option>
            <option value="XY">正面 XY</option>
            <option value="XZ">俯视 XZ</option>
            <option value="ZY">侧面 ZY</option>
          </select>
        </label>
        <p>投影用来摆放起始节点。枝长取自原骨架。若枝尖重合，会先沿圆周分开。</p>
      </div>
      <div className="co-opt-row co-tm-row">
        <NumberField label="起始角度" suffix="°" min={-180} max={180} step="any" value={value.angle} disabled={disabled}
          restoreOnInvalid onChange={angle=>onChange({...value,angle})}/>
        <input type="range" min={-180} max={180} step={1} value={value.angle} disabled={disabled} aria-label="旋转初始布局"
          onChange={e=>onChange({...value,angle:e.currentTarget.valueAsNumber})}/>
        <p>旋转纸上的起始布局，原骨架保持不动。</p>
      </div>
      <div className="co-opt-row co-tm-row">
        <label><strong>尝试其他方向</strong><input type="checkbox" checked={value.rotate} disabled={disabled}
          onChange={e=>onChange({...value,rotate:e.target.checked})}/></label>
        <p>若首次无法生成完整折痕图，自动换方向再试。关闭后只计算指定方向。</p>
      </div>
    </div>
  </section>;
}
