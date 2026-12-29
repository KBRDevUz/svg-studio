import type { Shape } from "./model";
/** Keep group membership and component instances intact: move contiguous siblings only. */
export function reorderLayers(
  objects: Shape[],
  ids: readonly string[],
  target: string,
  above: boolean,
): Shape[] {
  const chosen = new Set(ids),
    moving = objects.filter((s) => chosen.has(s.id)),
    dest = objects.find((s) => s.id === target);
  if (
    !dest ||
    chosen.has(target) ||
    !moving.length ||
    dest.locked ||
    moving.some((s) => s.locked || s.component) ||
    dest.component
  )
    return objects;
  const parent = (s: Shape) =>
    JSON.stringify((s.groupPath ?? []).map((g) => g.id));
  if (moving.some((s) => parent(s) !== parent(dest))) return objects;
  const rest = objects.filter((s) => !chosen.has(s.id)),
    at = rest.findIndex((s) => s.id === target) + (above ? 1 : 0);
  rest.splice(at, 0, ...moving);
  return rest.every((s, i) => s === objects[i]) ? objects : rest;
}
