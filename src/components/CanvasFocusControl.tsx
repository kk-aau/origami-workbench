import {ChromeIcon} from './HeaderMenu';
import {TutorialEditTarget} from './TutorialEditTarget';
import {playbackAt} from '../tutorial/localPlayback';

import {Semantic} from './tutorialAuthor/SemanticWorkspace';
export function CanvasFocusControl({active,visible=true,documentRef,windowId,revision,focused,disabled,toggle,controlsId='workspace'}:{active:boolean;visible?:boolean;controlsId?:string;documentRef:string;windowId:string;revision:string;focused:boolean;disabled?:boolean;toggle:()=>void}){
 return <TutorialEditTarget active={active} documentRef={documentRef} windowId={windowId} revision={revision}>{ref=>visible&&<Semantic anchor="edit.view.focus-canvas" role="control" label="聚焦画布"><button ref={ref} className="workspace-tab workspace-view-control" aria-pressed={focused} aria-controls={controlsId} disabled={disabled} onClick={event=>{
  toggle();playbackAt(event.currentTarget)?.uiActivated(event.nativeEvent,'edit.view.focus-canvas');
 }}><ChromeIcon name="focus"/><span>{focused?'显示侧栏':'聚焦画布'}</span></button></Semantic>}</TutorialEditTarget>;
}
