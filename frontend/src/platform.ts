import { invoke, isTauri } from "@tauri-apps/api/core";
import { parseDocument, Document, Point } from "./model";
export async function validateProject(raw: string): Promise<Document> {
  const d = parseDocument(raw);
  if (isTauri()) await invoke("validate_project", { raw });
  return d;
}

import { flattenPath } from "./curveMath";
export async function flattenGeometry(
  points: Point[],
  closed: boolean,
  tolerance: number,
): Promise<Point[]> {
  if (isTauri())
    return invoke("flatten_geometry", { points, closed, tolerance });
  return flattenPath(points, closed, tolerance);
}
