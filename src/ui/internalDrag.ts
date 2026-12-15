import {hasGesture, startGesture, suppressGestureClick, type GestureKind} from './gestures';

type DragStart = Pick<PointerEvent, 'button' | 'isPrimary' | 'pointerId' | 'pointerType' | 'clientX' | 'clientY'> & {currentTarget: HTMLElement};

interface DragOptions<T> {
  kind: GestureKind;
  label: string;
  hint: string;
  start?: () => void;
  /** Hit-test the release again. Never reuse the last hover as a drop target. */
  resolve: (node: Element | null, event: PointerEvent) => T | null;
  preview: (target: T | null) => void;
  drop: (target: T) => void;
  end?: () => void;
}

/** Local component drag. File import and native desktop window moves stay native. */
export function startInternalDrag<T>(event: DragStart, options: DragOptions<T>) {
  const {currentTarget: source, pointerId, clientX, clientY} = event;
  const doc = source.ownerDocument, win = doc.defaultView;
  if (!win || !event.isPrimary || event.button !== 0 || hasGesture(doc)) return;
  const distance = event.pointerType === 'touch' ? 7 : 4;
  const controller = new win.AbortController();
  const capture = {capture: true, signal: controller.signal};
  let badge: HTMLElement | undefined;
  let release: (() => void) | undefined;
  const close = () => {
    if (controller.signal.aborted) return;
    controller.abort();
    release?.();
    if (source.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId);
    if (badge) {
      badge.remove();
      options.preview(null);
      options.end?.();
    }
  };
  const find = (e: PointerEvent) => {
    const target = doc.elementFromPoint(e.clientX, e.clientY);
    return options.resolve(target, e);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    if (!source.isConnected || source.matches(':disabled') || !(e.buttons & 1)) { close(); return; }
    if (!badge) {
      if (Math.hypot(e.clientX - clientX, e.clientY - clientY) < distance) return;
      if (hasGesture(doc)) { close(); return; }
      source.setPointerCapture(pointerId);
      release = startGesture({currentTarget: source, pointerId}, options.kind, {cancel: close});
      suppressGestureClick(doc, pointerId);
      badge = doc.createElement('div');
      badge.className = 'wb-drag-label';
      badge.setAttribute('aria-hidden', 'true');
      doc.body.appendChild(badge);
      options.start?.();
    }
    e.preventDefault();
    const target = find(e);
    options.preview(target);
    const valid = target !== null;
    if (badge.dataset.valid !== String(valid)) {
      badge.dataset.valid = String(valid);
      badge.textContent = valid ? options.label : options.hint;
    }
    // Offset the label from the target, including near the right and bottom edges.
    const left = e.clientX + 18, top = e.clientY + 18;
    const x = left + badge.offsetWidth > win.innerWidth ? e.clientX - badge.offsetWidth - 18 : left;
    const y = top + badge.offsetHeight > win.innerHeight ? e.clientY - badge.offsetHeight - 18 : top;
    badge.style.transform = 'translate(' + Math.max(0, x) + 'px,' + Math.max(0, y) + 'px)';
  };
  win.addEventListener('pointermove', move, capture);
  win.addEventListener('pointerup', e => {
    if (e.pointerId !== pointerId) return;
    try {
      if (!badge || !source.isConnected || source.matches(':disabled') || e.button !== 0) return;
      const target = find(e);
      if (target !== null) options.drop(target);
    } finally { close(); }
  }, capture);
  win.addEventListener('pointercancel', e => { if (e.pointerId === pointerId) close(); }, capture);
  win.addEventListener('blur', close, {signal: controller.signal});
  win.addEventListener('pagehide', close, {signal: controller.signal});
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) close(); }, capture);
  win.addEventListener('pointerdown', e => { if (e.isPrimary) close(); }, capture);
  return close;
}
