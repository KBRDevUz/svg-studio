import polygonClipping, { type MultiPolygon } from "polygon-clipping";
import { Shape } from "./model";
import { toRegions, worldPoint } from "./geometry";
import { localPoint } from "./curveMath";
export type ClipRegions = [number, number][][][];
export function maskRegions(mask: Shape): MultiPolygon {
  let region = toRegions(mask);
  if (mask.clipRegions !== undefined) {
    const clip = mask.clipRegions.map((p) =>
      p.map((r) =>
        r.map(([x, y]) => {
          const q = worldPoint(mask, { x: x * mask.w, y: y * mask.h });
          return [q.x, q.y] as [number, number];
        }),
      ),
    );
    region = clip.length ? polygonClipping.intersection(region, clip) : [];
  }
  return region;
}
export function clipToRegion(s: Shape, world: MultiPolygon): Shape {
  let region: ClipRegions = world.map((p) =>
    p.map((r) =>
      r.map(([x, y]) => {
        const q = localPoint(s, { x, y });
        return [q.x / s.w, q.y / s.h];
      }),
    ),
  );
  if (s.clipRegions !== undefined)
    region =
      s.clipRegions.length && region.length
        ? polygonClipping.intersection(s.clipRegions, region)
        : [];
  if (region.flat(2).length > 20000)
    throw Error("Clipping geometry exceeds point budget");
  return { ...s, clipRegions: region };
}
export function clipData(s: Shape) {
  return (s.clipRegions ?? [])
    .flatMap((p) =>
      p.map(
        (r) =>
          r
            .map(
              ([x, y], i) =>
                (i ? "L" : "M") +
                Number((x * s.w).toFixed(6)) +
                " " +
                Number((y * s.h).toFixed(6)),
            )
            .join(" ") + " Z",
      ),
    )
    .join(" ");
}
export const clipId = (id: string) =>
  "clip-" + id.replace(/[^a-zA-Z0-9_-]/g, "_");
export function clipMarkup(s: Shape) {
  return s.clipRegions === undefined
    ? ""
    : `<clipPath id="${clipId(s.id)}" clipPathUnits="userSpaceOnUse"><path d="${clipData(s)}" fill-rule="evenodd" clip-rule="evenodd"/></clipPath>`;
}

export function evenOddRegions(rings: [number, number][][]): ClipRegions {
  const polygons = rings.map((r) => [[r]] as ClipRegions);
  if (!polygons.length) return [];
  return polygons.length === 1
    ? polygons[0]
    : polygonClipping.xor(polygons[0], ...polygons.slice(1));
}
