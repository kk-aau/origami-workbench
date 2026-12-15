import {useLayoutEffect, useState, type PointerEvent as ReactPointerEvent, type RefObject} from 'react';
import type {DiagramSymbolKind} from '../app/diagramAnnotations';
import type {DiagramCalloutSymbolType} from '../app/diagramCalloutSymbols';
import type {Point} from '../core/types';
import {startInternalDrag} from '../ui/internalDrag';

type SymbolEntry = {kind: 'symbol'; value: DiagramSymbolKind} | {kind: 'callout'; value: DiagramCalloutSymbolType};
type Placement = {item: SymbolEntry; point: Point};
type SymbolSurface = {
  locate: (item: SymbolEntry, e: PointerEvent) => Point | null;
  preview: (placement: Placement | null) => void;
  place: (placement: Placement) => void;
};
const surfaces = new WeakMap<Element, SymbolSurface>();

/** Only mounted, enabled drawing surfaces can resolve a drop. */
export function useSymbolDropArea(
  svg: RefObject<SVGSVGElement | null>, enabled: boolean,
  locate: SymbolSurface['locate'], place: SymbolSurface['place']
) {
  const [preview, setPreview] = useState<Placement | null>(null);
  useLayoutEffect(() => {
    const owner = svg.current;
    if (!owner || !enabled) { setPreview(null); return; }
    surfaces.set(owner, {locate, place, preview: setPreview});
    return () => { surfaces.delete(owner); };
  });
  return enabled ? preview : null;
}

export function dragDiagramSymbol(event: ReactPointerEvent<HTMLButtonElement>, item: SymbolEntry & {caption: string}) {
  const workspace = event.currentTarget.closest('[data-diagram-workspace]');
  let previous: Element | null = null;
  return startInternalDrag(event, {
    kind: 'precise',
    label: item.kind === 'callout' ? '松开选择区域' : '松开放置' + item.caption,
    hint: '拖到主图 · Esc 取消',
    resolve(node, e) {
      const canvas = node?.closest('svg[data-diagram-model]');
      if (!canvas || canvas.closest('[data-diagram-workspace]') !== workspace) return null;
      const surface = surfaces.get(canvas);
      const point = surface?.locate(item, e);
      return surface && point ? {canvas, surface, placement: {item, point}} : null;
    },
    preview(target) {
      if (previous && target?.canvas !== previous) surfaces.get(previous)?.preview(null);
      previous = target?.canvas ?? null;
      if (target) target.surface.preview(target.placement);
    },
    drop({surface, placement}) { surface.place(placement); }
  });
}
