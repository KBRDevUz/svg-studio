import { invoke, isTauri } from "@tauri-apps/api/core";
import { parseDocument, Document } from "./model";
export async function validateProject(raw: string): Promise<Document> {
  const d = parseDocument(raw);
  if (isTauri()) await invoke("validate_project", { raw });
  return d;
}
