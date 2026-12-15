import {useEffect} from 'react';
import {controlTitle} from './tooltips';
import './fieldValidation.css';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function describeProblem(field: Field) {
  const valid = field.validity;
  if (valid.customError) return field.validationMessage;
  if (valid.badInput) return '请输入有效的数值。';
  if (valid.valueMissing) return field instanceof HTMLSelectElement ? '请选择一项。' : '请填写此项。';
  if (valid.tooLong && !(field instanceof HTMLSelectElement)) return `最多可输入 ${field.maxLength} 个字符。`;
  if (valid.tooShort && !(field instanceof HTMLSelectElement)) return `请至少输入 ${field.minLength} 个字符。`;
  if (field instanceof HTMLInputElement) {
    if (valid.rangeUnderflow || valid.rangeOverflow) {
      if (field.min && field.max) return `请输入 ${field.min} 至 ${field.max} 之间的数值。`;
      return valid.rangeUnderflow ? `输入值不能小于 ${field.min}。` : `输入值不能大于 ${field.max}。`;
    }
    if (valid.stepMismatch && field.type === 'number') {
      const step = field.step || '1';
      const base = field.min || field.defaultValue || '0';
      if (step === '1' && Number.isInteger(Number(base))) return '请输入整数。';
      return `请以 ${base} 为基准，按 ${step} 的步长输入数值。`;
    }
    if (valid.typeMismatch && field.type === 'url') return '请输入完整的网址。';
    if (valid.typeMismatch && field.type === 'email') return '请输入有效的电子邮箱地址。';
  if (valid.patternMismatch) return controlTitle(field) || '请按字段要求的格式填写。';
  }
  return field.validationMessage;
}

/** Keep HTML constraint validation and place its message in the workbench's active dialog or canvas. */
export default function FieldValidationNotice() {
  useEffect(() => {
    const id = 'workbench-field-problem';
    let pending: Field | undefined;
    let dismiss: (() => void) | undefined;
    function show(field: Field) {
      dismiss?.();
      if (!field.isConnected || field.validity.valid || !field.getClientRects().length) return;
      field.focus();
      const note = document.createElement('div');
      note.className = 'workbench-field-problem';
      note.id = id;
      note.setAttribute('role', 'alert');
      note.setAttribute('popover', 'manual');
      note.textContent = describeProblem(field);
      const container = typeof note.showPopover === 'function'
        ? field.closest('dialog[open], :popover-open') : field.closest('dialog[open]');
      (container ?? document.body).append(note);
      note.showPopover?.();
      const previous = field.getAttribute('aria-describedby');
      field.setAttribute('aria-describedby', [previous, id].filter(Boolean).join(' '));
      const listeners = new AbortController();
      const close = () => {
        listeners.abort();
        observer.disconnect();
        note.remove();
        const descriptions = field.getAttribute('aria-describedby')?.split(/\s+/).filter(key => key !== id).join(' ');
        if (descriptions) field.setAttribute('aria-describedby', descriptions);
        else field.removeAttribute('aria-describedby');
        dismiss = undefined;
      };
      function position() {
        const box = field.getBoundingClientRect();
        if (!field.isConnected || !box.width || !box.height) { close(); return; }
        const left = Math.max(8, Math.min(box.left, window.innerWidth - note.offsetWidth - 8));
        const top = box.bottom + 6 + note.offsetHeight <= window.innerHeight - 8
          ? box.bottom + 6 : Math.max(8, box.top - note.offsetHeight - 6);
        note.style.left = left + 'px';
        note.style.top = top + 'px';
      }
      const observer = new ResizeObserver(position);
      observer.observe(field);
      dismiss = close;
      position();
      const options = {signal: listeners.signal};
      field.addEventListener('input', close, options);
      field.addEventListener('blur', close, options);
      field.addEventListener('keydown', event => { if ((event as KeyboardEvent).key === 'Escape') close(); }, options);
      document.addEventListener('scroll', position, {...options, capture: true});
      window.addEventListener('resize', position, options);
    }
    function onInvalid(event: Event) {
      const field = event.target;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return;
      event.preventDefault();
      if (pending) return; // A submit may report several fields; start at the first.
      pending = field;
      queueMicrotask(() => {
        if (pending === field) { pending = undefined; show(field); }
      });
    }
    document.addEventListener('invalid', onInvalid, true);
    return () => { pending = undefined; dismiss?.(); document.removeEventListener('invalid', onInvalid, true); };
  }, []);
  return null;
}
