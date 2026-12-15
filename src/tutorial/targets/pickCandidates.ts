import type {UIHit} from './ui';

/** Hover belongs to the pointer. A choice belongs to the clicked element and
 * can include more than one semantic role (e.g. button vs. current value). */
export interface PickSelection {
  chosen: UIHit[];
  pinned?: {rows: UIHit[]; index: number};
}

export function chooseHit(selection: PickSelection, rows: UIHit[], index: number, additive: boolean): PickSelection {
  const hit = rows[index];
  if (!hit) return selection;
  const existing = selection.chosen.some(row => row.mount === hit.mount);
  if (additive && existing) return {chosen: selection.chosen.filter(row => row.mount !== hit.mount)};
  return {chosen: additive ? [...selection.chosen, hit] : [hit], pinned: {rows, index}};
}

export function nextCandidate(selection: PickSelection): PickSelection {
  const {pinned, chosen} = selection;
  if (!pinned || pinned.rows.length < 2) return selection;
  const original = pinned.rows[pinned.index]?.mount;
  const position = chosen.findIndex(row => row.mount === original);
  if (position < 0) return selection;
  for (let offset = 1; offset < pinned.rows.length; offset++) {
    const index = (pinned.index + offset) % pinned.rows.length;
    const hit = pinned.rows[index];
    if (chosen.some(row => row.mount === hit.mount)) continue;
    const updated = chosen.slice();
    updated[position] = hit;
    return {chosen: updated, pinned: {rows: pinned.rows, index}};
  }
  return selection;
}
