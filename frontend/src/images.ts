import { imageDimensions } from "./bitmapCache";
import { Shape, shape, solid } from "./model";
export function imageMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71)
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return "image/jpeg";
  const four = (i: number) => String.fromCharCode(...bytes.slice(i, i + 4));
  if (four(0) === "RIFF" && four(8) === "WEBP") return "image/webp";
  if (four(0) === "GIF8") return "image/gif";
  return null;
}
export function bytesDataUrl(data: Uint8Array): string {
  const mime = imageMime(data);
  if (!mime || data.length > 4_000_000)
    throw Error("Unsupported image or image exceeds 4 MB");
  let text = "";
  for (let i = 0; i < data.length; i += 16384)
    text += String.fromCharCode(...data.subarray(i, i + 16384));
  return "data:" + mime + ";base64," + btoa(text);
}
export function validateImageData(v: unknown): v is string {
  return (
    typeof v === "string" &&
    v.length <= 5_400_000 &&
    /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)
  );
}
export async function imageObject(
  file: File,
  maxW: number,
  maxH: number,
): Promise<Shape> {
  if (file.size > 4_000_000) throw Error("Image exceeds 4 MB");
  const data = bytesDataUrl(new Uint8Array(await file.arrayBuffer()));
  const dim = imageDimensions(data);
  if (!dim || dim.w < 1 || dim.h < 1 || dim.w * dim.h > 16_777_216)
    throw Error(
      "Image exceeds 16 megapixel decode budget or has invalid dimensions",
    );
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
    const w = Math.max(1, bitmap.width * scale),
      h = Math.max(1, bitmap.height * scale);
    return {
      ...shape("image", (maxW - w) / 2, (maxH - h) / 2, w, h),
      name: file.name,
      imageData: data,
      fill: solid("none"),
      stroke: "none",
    };
  } finally {
    bitmap.close();
  }
}
