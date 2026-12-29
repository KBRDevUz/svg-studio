import { zipSync, strToU8 } from "fflate";
import { Document } from "./model";
import { rasterizePng, svgMarkup, download } from "./format";
export async function exportArtboards(
  d: Document,
  format: "svg" | "png" | "both",
  progress?: (done: number, total: number) => void,
) {
  if (d.boards.length > 100) throw Error("Artboard export count exceeded");
  if (
    format !== "svg" &&
    d.boards.reduce(
      (sum, b) => sum + Math.ceil(b.width) * Math.ceil(b.height),
      0,
    ) > 64_000_000
  )
    throw Error("PNG batch exceeds 64 million pixels");
  const entries: Record<string, Uint8Array> = {},
    manifest: {
      name: string;
      id: string;
      width: number;
      height: number;
      files: string[];
    }[] = [];
  let bytes = 0;
  const add = (name: string, data: Uint8Array) => {
    bytes += data.byteLength;
    if (bytes > 64_000_000) throw Error("Batch export exceeds 64 MB");
    entries[name] = data;
  };
  for (const [i, b] of d.boards.entries()) {
    const name =
      String(i + 1).padStart(3, "0") +
      "-" +
      (b.name
        .replace(/[^\p{L}\p{N}._ -]/gu, "_")
        .replace(/^\.+/, "")
        .slice(0, 100) || "Artboard");
    const files: string[] = [],
      doc = { ...d, activeBoard: b.id };
    if (format !== "png") {
      const path = name + ".svg";
      add(path, strToU8(svgMarkup(doc)));
      files.push(path);
    }
    if (format !== "svg") {
      const path = name + ".png";
      add(path, new Uint8Array(await (await rasterizePng(doc)).arrayBuffer()));
      files.push(path);
    }
    manifest.push({
      name: b.name,
      id: b.id,
      width: b.width,
      height: b.height,
      files,
    });
    progress?.(i + 1, d.boards.length);
  }
  add(
    "manifest.json",
    strToU8(
      JSON.stringify(
        { document: d.name, format, artboards: manifest },
        null,
        2,
      ),
    ),
  );
  const zip = zipSync(entries, { level: 3 });
  download(
    d.name + "-artboards.zip",
    new Blob([new Uint8Array(zip)], { type: "application/zip" }),
  );
}
