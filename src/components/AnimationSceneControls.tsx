import {useId, useLayoutEffect, useRef, useState} from 'react';
import SimulationSceneControls, {type SimulationSceneControlsProps} from './SimulationSceneControls';
import './simulation-controls.css';

export default function AnimationSceneControls(props: SimulationSceneControlsProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    const popup = panel.current, button = trigger.current;
    if (!popup || !button) return;
    const dialog = button.closest('[role="dialog"],dialog');
    const toolbar = button.closest('.diagram-animation-viewbar,.diagram-full-heading') ?? button;
    const playback = dialog?.querySelector('.diagram-animation-controls');
    const position = () => {
      const bounds = dialog?.getBoundingClientRect();
      const left = Math.max(0, bounds?.left ?? 0) + 8;
      const right = Math.min(window.innerWidth, bounds?.right ?? window.innerWidth) - 8;
      const bottom = Math.min(window.innerHeight, playback?.getBoundingClientRect().top ?? bounds?.bottom ?? window.innerHeight) - 8;
      const top = toolbar.getBoundingClientRect().bottom + 4;
      popup.style.width = `${Math.min(420, right - left)}px`;
      popup.style.left = `${Math.max(left, Math.min(button.getBoundingClientRect().left, right - popup.offsetWidth))}px`;
      popup.style.top = `${top}px`;
      popup.style.maxHeight = `${Math.max(0, bottom - top)}px`;
    };
    position();
    popup.querySelector<HTMLInputElement>('input')?.focus({preventScroll: true});
    const resize = new ResizeObserver(position);
    if (dialog) resize.observe(dialog);
    if (playback) resize.observe(playback);
    resize.observe(toolbar);
    window.addEventListener('resize', position);
    // Light dismissal stops at the iframe document boundary.
    const frame = dialog?.querySelector('iframe');
    let canvas: Document | null = null;
    const dismiss = () => popup.hidePopover();
    const observeCanvas = () => {
      canvas?.removeEventListener('pointerdown', dismiss, true);
      canvas = frame?.contentDocument ?? null;
      canvas?.addEventListener('pointerdown', dismiss, true);
    };
    observeCanvas();
    frame?.addEventListener('load', observeCanvas);
    return () => {
      resize.disconnect();
      window.removeEventListener('resize', position);
      canvas?.removeEventListener('pointerdown', dismiss, true);
      frame?.removeEventListener('load', observeCanvas);
    };
  }, [open]);

  return <div className="animation-scene-controls" onKeyDown={event => {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      panel.current?.hidePopover();
      trigger.current?.focus();
    }
  }} onBlur={event => {
    if (open && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) panel.current?.hidePopover();
  }}>
    <button ref={trigger} type="button" popoverTarget={id} aria-expanded={open} aria-controls={id} disabled={props.disabled}>场景光影</button>
    <div ref={panel} id={id} popover="auto" className="animation-scene-panel" role="group" aria-label="场景光影设置" onToggle={event => {
      if (event.target === event.currentTarget) setOpen(event.newState === 'open');
    }}>
      {open && <SimulationSceneControls {...props}/>}
    </div>
  </div>;
}
