/** Pointer state belongs to the surface's document, including independent WebViews. */
export type GestureKind = 'pan' | 'move' | 'precise' | 'rotate' | 'resize-x' | 'resize-y' | 'resize-nwse' | 'resize-nesw' | 'drag';
type PointerOwner = {pointerId: number; currentTarget: Element};
interface GestureOptions {
  /** Roll back a preview. Never runs on pointerup or explicit release. */
  cancel?: () => void;
}
interface Gesture {
  pointerId: number;
  owner: Element;
  finish: (cancelled: boolean) => void;
}
const gestures = new WeakMap<Document, Gesture>();
const suppressedClick = new WeakMap<Document, number>();

/** Browsers can synthesize a click after releasing capture, including on the
 * common ancestor of the dragged control and its drop location. */
export function suppressGestureClick(doc: Document, pointerId: number) {
  suppressedClick.set(doc, pointerId);
}

export function hasGesture(doc: Document) {
  return gestures.has(doc);
}

export function cancelGesture(doc: Document) {
  gestures.get(doc)?.finish(true);
}

/**
 * One cursor lease per document. The component owns pointer capture and commits
 * its own changes. Releasing an old lease cannot clear a later gesture.
 */
export function startGesture({pointerId, currentTarget: owner}: PointerOwner, kind: GestureKind, options: GestureOptions = {}): () => void {
  const doc = owner.ownerDocument;
  const win = doc.defaultView;
  if (!win) return () => {};
  const previous = gestures.get(doc);
  // A threshold-based control may promote an already captured press into a
  // drag. Transfer bookkeeping in place without releasing its native capture.
  if (previous) previous.finish(previous.owner !== owner || previous.pointerId !== pointerId);
  const controller = new win.AbortController();
  const capture = {capture: true, signal: controller.signal};
  const finish = (cancelled: boolean) => {
    if (gestures.get(doc) !== entry) return;
    gestures.delete(doc);
    controller.abort();
    doc.documentElement.removeAttribute('data-workbench-gesture');
    owner.removeAttribute('data-active-gesture');
    if (cancelled) {
      if (options.cancel) suppressGestureClick(doc, pointerId);
      try { options.cancel?.(); }
      finally {
        if (!gestures.has(doc) && owner.hasPointerCapture(pointerId)) owner.releasePointerCapture(pointerId);
      }
    }
  };
  const entry = {pointerId, owner, finish};
  gestures.set(doc, entry);
  owner.setAttribute('data-active-gesture', kind);
  doc.documentElement.setAttribute('data-workbench-gesture', kind);
  win.addEventListener('pointerup', event => {
    if (event.pointerId === pointerId) finish(false);
  }, capture);
  const abort = () => finish(true);
  const interrupt = (event: PointerEvent) => {
    if (event.pointerId === pointerId) abort();
  };
  win.addEventListener('pointercancel', interrupt, capture);
  win.addEventListener('lostpointercapture', event => {
    if (event.target === owner || !owner.isConnected) interrupt(event);
  }, capture);
  win.addEventListener('blur', abort, {signal: controller.signal});
  win.addEventListener('pagehide', abort, {signal: controller.signal});
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) abort(); }, capture);
  if (options.cancel) win.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      event.stopImmediatePropagation();
      abort();
    }
  }, capture);
  return () => finish(false);
}

/** For native SVG/HTML controls that own the full pointer sequence. */
export function captureGesture(event: PointerOwner, kind: GestureKind, cancel?: () => void) {
  event.currentTarget.setPointerCapture(event.pointerId);
  return startGesture(event, kind, {cancel});
}

const intent: Record<string, GestureKind | undefined> = {
  grab: 'drag', grabbing: 'drag', move: 'move', crosshair: 'precise',
  'ew-resize': 'resize-x', 'col-resize': 'resize-x', 'ns-resize': 'resize-y', 'row-resize': 'resize-y',
  'nwse-resize': 'resize-nwse', 'nesw-resize': 'resize-nesw'
};

/** Existing surfaces keep their business handlers. Only follow explicit pointer
 * capture with a recognised cursor. Native fields, text and touch scrolling
 * never obtain a workbench gesture from a plain pointerdown. */
export function installGestureTracking(doc: Document) {
  const win = doc.defaultView;
  if (!win) return () => {};
  const controller = new win.AbortController();
  const capture = {capture: true, signal: controller.signal};
  let down: {pointerId: number; target: Element; button: number} | undefined;
  function reset() { down = undefined; }
  // Register before strict teaching pickers and workspace capture handlers.
  // Keyboard activation and a subsequent real press must always go through.
  const forget = () => suppressedClick.delete(doc);
  const consume = (event: MouseEvent) => {
    const id = suppressedClick.get(doc);
    if (id === undefined || !event.detail || ('pointerId' in event && event.pointerId !== id)) return;
    forget();
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  win.addEventListener('click', consume, capture);
  win.addEventListener('auxclick', consume, capture);
  win.addEventListener('pointerdown', forget, capture);
  win.addEventListener('pagehide', forget, capture);
  doc.addEventListener('pointerdown', e => {
    if (!e.isPrimary) return;
    reset();
    const target = e.target;
    if (!(target instanceof win.Element) || target.closest('input,textarea,select,[contenteditable="true"],[inert],:disabled')) return;
    down = {pointerId: e.pointerId, target, button: e.button};
  }, capture);
  doc.addEventListener('gotpointercapture', e => {
    if (e.pointerId !== down?.pointerId || hasGesture(doc) || !(e.target instanceof win.Element)) return;
    const owner = e.target;
    if (!owner.contains(down.target) || (e.pointerType === 'touch' && !owner.hasAttribute('data-gesture'))) return;
    const cursor = win.getComputedStyle(down.target).cursor.split(',').pop()?.trim() ?? '';
    const kind = down.button === 1 ? 'pan' : intent[cursor];
    if (kind) startGesture({pointerId: e.pointerId, currentTarget: owner}, kind);
  }, {signal: controller.signal});
  const clear = (e: PointerEvent) => { if (e.pointerId === down?.pointerId) reset(); };
  doc.addEventListener('pointerup', clear, capture);
  doc.addEventListener('pointercancel', clear, capture);
  win.addEventListener('blur', reset, {signal: controller.signal});
  return () => { controller.abort(); reset(); cancelGesture(doc); forget(); };
}
