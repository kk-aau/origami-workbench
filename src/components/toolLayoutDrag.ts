import type {PointerEvent as ReactPointerEvent} from 'react';
import type {ToolLayoutController, ToolLayoutDrag, ToolLayoutDrop} from './useToolLayout';
import {startInternalDrag} from '../ui/internalDrag';

export function resolveLayoutDrop(layout: ToolLayoutController, moving: ToolLayoutDrag, node: Element | null, event: PointerEvent): ToolLayoutDrop | null {
  const surfaceNode = node?.closest<HTMLElement>('[data-tool-layout-owner]');
  if (!surfaceNode || surfaceNode.dataset.toolLayoutOwner !== layout.dragOwner || !node?.closest('.custom-tools-viewport')) return null;
  const {toolLayoutSide: side, toolLayoutSurface: surface} = surfaceNode.dataset;
  if ((side !== 'left' && side !== 'right' && side !== 'pool') || (surface !== 'rail' && surface !== 'canvas')) return null;
  const pool = side === 'pool';
  const group = node.closest<HTMLElement>('[data-layout-group]');
  const groupId = pool ? undefined : group?.dataset.layoutGroup;
  const groups = layout.template.groups.filter(group => group.side === side && group.id !== moving.id);
  if (moving.kind === 'group') {
    if (moving.id === groupId) return null;
    const rect = group?.getBoundingClientRect();
    const after = !!rect && event.clientY > rect.top + rect.height / 2;
    const index = groups.findIndex(candidate => candidate.id === groupId);
    return {side, surface, groupId, index: index < 0 ? groups.length : index + Number(after), after};
  }
  const button = node.closest<HTMLElement>('[data-layout-tool]');
  const itemId = button?.dataset.layoutTool;
  if (moving.id === itemId) return null;
  const rect = button?.getBoundingClientRect();
  const after = !!rect && event.clientX > rect.left + rect.width / 2;
  const items = (pool ? layout.template.unassigned : groups.find(g => g.id === groupId)?.items ?? []).filter(item => item !== moving.id);
  const index = itemId ? items.indexOf(itemId) : -1;
  return {side, surface, groupId, itemId, index: index < 0 ? items.length : index + Number(after), after};
}

export function dragLayoutEntry(event: ReactPointerEvent<HTMLButtonElement>, layout: ToolLayoutController, moving: ToolLayoutDrag, name: string) {
  if (!layout.editing) return;
  event.stopPropagation();
  return startInternalDrag(event, {
    kind: 'drag',
    label: '移动' + name,
    hint: '拖到工具栏或工具池 · Esc 取消',
    start: () => layout.beginDrag(moving),
    resolve(node, e) {
      const target = resolveLayoutDrop(layout, moving, node, e);
      const viewport = node?.closest('.custom-tools-viewport');
      if (target && viewport && e.type === 'pointermove') {
        const bounds = viewport.getBoundingClientRect();
        if (e.clientY < bounds.top + 30) viewport.scrollTop -= 12;
        else if (e.clientY > bounds.bottom - 30) viewport.scrollTop += 12;
      }
      return target;
    },
    preview: target => layout.setDrop(previous =>
      previous?.groupId === target?.groupId && previous?.side === target?.side && previous?.surface === target?.surface &&
      previous?.itemId === target?.itemId && previous?.after === target?.after && previous?.index === target?.index ? previous : target),
    drop: target => layout.finishDrop(target, moving),
    end: layout.stopDrag
  });
}
