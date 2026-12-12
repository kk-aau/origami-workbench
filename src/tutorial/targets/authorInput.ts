import {strictAuthorInput} from './pickBarrier';
/** Capture-phase business shortcuts run before React dispatch. Only the
 * active author's controls and viewport input surface own their events. */
export function isTutorialAuthorInput(event:Event){
  return strictAuthorInput(event)||event.composedPath().some(node=>node instanceof Element&&node.hasAttribute('data-tutorial-author-input'));
}
