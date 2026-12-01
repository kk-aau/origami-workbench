import type {SimulationSceneOptions} from '../engine/simScene';
import ColorPicker from '../ui/ColorPicker';
import {NumberSetting} from './SimulationNumberSetting';

export interface SimulationSceneControlsProps {
  scene: SimulationSceneOptions;
  background: string;
  onChangeScene: (patch: Partial<SimulationSceneOptions>) => void;
  onChangeBackground: (background: string) => void;
  disabled?: boolean;
}

export default function SimulationSceneControls({scene, background, onChangeScene, onChangeBackground, disabled = false}: SimulationSceneControlsProps) {
  return <>
    <div className="sim-visibility-options">
      <label><input type="checkbox" checked={scene.enabled} disabled={disabled} onChange={e => onChangeScene({enabled: e.target.checked})}/>启用场景光影</label>
    </div>
    <div className="sim-settings-grid sim-color-settings">
      <label>背景色<ColorPicker aria-label="背景色" value={background} disabled={disabled} onChange={onChangeBackground}/></label>
    </div>
    <fieldset className="sim-scene-options" disabled={disabled || !scene.enabled}>
      <legend>场景效果</legend>
      <div className="sim-visibility-options">
        {([['gradient','渐变背景'], ['lighting','纸面布光'], ['shadows','地面投影']] as const).map(([key,label]) =>
          <label key={key}><input type="checkbox" checked={scene[key]} onChange={e => onChangeScene({[key]: e.target.checked})}/>{label}</label>
        )}
      </div>
      <div className="sim-number-settings">
        <NumberSetting label="光源方位角" help="绕模型旋转光源（°）" value={scene.lightAzimuth} min={-180} max={180} step={1} disabled={!scene.lighting && !scene.shadows} onChange={lightAzimuth => onChangeScene({lightAzimuth})}/>
        <NumberSetting label="光源仰角" help="90° 时从正上方照射" value={scene.lightElevation} min={10} max={90} step={1} disabled={!scene.lighting && !scene.shadows} onChange={lightElevation => onChangeScene({lightElevation})}/>
        <NumberSetting label="主光强度" help="调节纸面明暗" value={scene.lightIntensity} min={0} max={2} step={.05} disabled={!scene.lighting} onChange={lightIntensity => onChangeScene({lightIntensity})}/>
        <NumberSetting label="阴影浓度" help="调节地面投影的深浅" value={scene.shadowOpacity} min={0} max={1} step={.01} disabled={!scene.shadows} onChange={shadowOpacity => onChangeScene({shadowOpacity})}/>
      </div>
    </fieldset>
  </>;
}
