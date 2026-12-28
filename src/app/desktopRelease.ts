import release from '../../desktop-tauri/release.json' with {type:'json'};
import {VERSION} from './state';

export const frontendBaseline=VERSION+'-'+release.candidate;

/** A legacy development host can serve newer UI files. A release number
 * alone is not evidence that this pair is an installed or portable build. */
export function desktopRelease(hostVersion:string,publicUpdates:unknown,baseline=frontendBaseline){
  const packaged=publicUpdates===true;
  const enabled=packaged&&hostVersion===baseline;
  const detail='前端基线 v'+baseline+' · 宿主 v'+hostVersion;
  return {
    enabled,
    label:enabled?'v'+hostVersion:packaged?'版本不一致':'开发版 · 基于 v'+baseline,
    detail:enabled?'正式版 v'+hostVersion:detail,
    reason:enabled?'':packaged?'前端与宿主版本不一致，已暂停检查更新。':'开发版不参与正式版更新。',
  };
}
