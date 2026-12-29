// Byte-budgeted, pin-aware LRU. A submitted GPU frame owns a pin until its
// completion fence resolves; eviction cannot destroy a texture in use.
export type TextureCacheStats = {
  entries: number;
  bytes: number;
  hits: number;
  misses: number;
  uploads: number;
  evictions: number;
  pending: number;
  directBitmaps: number;
};
type Entry<T> = { value: T; bytes: number; pins: number };
export class BitmapCache<T> {
  private entries = new Map<string, Entry<T>>();
  bytes = 0;
  hits = 0;
  misses = 0;
  uploads = 0;
  evictions = 0;
  constructor(
    readonly limit: number,
    readonly countLimit: number,
    private destroy: (v: T) => void,
  ) {}
  has(key: string) {
    return this.entries.has(key);
  }
  pin(key: string): T | undefined {
    const e = this.entries.get(key);
    if (!e) {
      this.misses++;
      return;
    }
    this.hits++;
    e.pins++;
    this.entries.delete(key);
    this.entries.set(key, e);
    return e.value;
  }
  unpin(key: string) {
    const e = this.entries.get(key);
    if (e) e.pins = Math.max(0, e.pins - 1);
  }
  // Reserve before uploading to keep GPU allocations bounded. Pinned entries
  // cannot be evicted; the caller must leave the image on CPU and retry later.
  reserve(bytes: number) {
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > this.limit)
      return false;
    while (
      this.bytes + bytes > this.limit ||
      this.entries.size >= this.countLimit
    ) {
      const item = [...this.entries].find(([, e]) => e.pins === 0);
      if (!item) return false;
      const [key, e] = item;
      this.entries.delete(key);
      this.bytes -= e.bytes;
      this.evictions++;
      this.destroy(e.value);
    }
    return true;
  }
  insert(key: string, value: T, bytes: number) {
    if (this.entries.has(key) || !this.reserve(bytes)) {
      this.destroy(value);
      return false;
    }
    this.entries.set(key, { value, bytes, pins: 0 });
    this.bytes += bytes;
    this.uploads++;
    return true;
  }
  clear() {
    for (const e of this.entries.values()) this.destroy(e.value);
    this.entries.clear();
    this.bytes = 0;
  }
  stats(pending = 0, directBitmaps = 0): TextureCacheStats {
    return {
      entries: this.entries.size,
      bytes: this.bytes,
      hits: this.hits,
      misses: this.misses,
      uploads: this.uploads,
      evictions: this.evictions,
      pending,
      directBitmaps,
    };
  }
}
// PNG/GIF/WebP/JPEG dimensions before decode where supported. Reject oversized
// compressed pictures before creating a full browser bitmap.
export function imageDimensions(data: string): { w: number; h: number } | null {
  const comma = data.indexOf(",");
  if (comma < 0) return null;
  const binary = atob(
    data
      .slice(comma + 1, comma + 1 + Math.min(data.length - comma - 1, 350_000))
      .replace(/[^A-Za-z0-9+/=]/g, ""),
  );
  const a = Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    v = new DataView(a.buffer);
  const u16 = (p: number) => v.getUint16(p, true),
    u32 = (p: number) => v.getUint32(p, true);
  if (
    a.length >= 24 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => a[i] === b) &&
    v.getUint32(8) === 13 &&
    String.fromCharCode(...a.slice(12, 16)) === "IHDR"
  )
    return { w: v.getUint32(16), h: v.getUint32(20) };
  if (a.length >= 10 && String.fromCharCode(...a.slice(0, 3)) === "GIF")
    return { w: u16(6), h: u16(8) };
  if (
    a.length >= 30 &&
    String.fromCharCode(...a.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...a.slice(8, 12)) === "WEBP"
  ) {
    const kind = String.fromCharCode(...a.slice(12, 16));
    if (kind === "VP8X")
      return {
        w: 1 + (a[24] | (a[25] << 8) | (a[26] << 16)),
        h: 1 + (a[27] | (a[28] << 8) | (a[29] << 16)),
      };
    if (kind === "VP8L" && a[20] === 47) {
      const x = u32(21);
      return { w: 1 + (x & 16383), h: 1 + ((x >>> 14) & 16383) };
    }
    if (kind === "VP8 " && a[23] === 157 && a[24] === 1 && a[25] === 42)
      return { w: u16(26) & 16383, h: u16(28) & 16383 };
  }
  if (a.length >= 4 && a[0] === 255 && a[1] === 216) {
    let p = 2;
    while (p + 4 <= a.length) {
      if (a[p++] !== 255) break;
      while (a[p] === 255) p++;
      const m = a[p++];
      if (m === 217 || m === 218) break;
      if (m === 1 || (m >= 208 && m <= 215)) continue;
      if (p + 2 > a.length) break;
      const len = v.getUint16(p);
      if (len < 2 || p + len > a.length) break;
      if (
        [
          192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207,
        ].includes(m) &&
        len >= 7
      )
        return { w: v.getUint16(p + 5), h: v.getUint16(p + 3) };
      p += len;
    }
  }
  return null;
}
export function premultiply<T extends ArrayBufferLike>(
  pixels: Uint8ClampedArray<T>,
): Uint8ClampedArray<T> {
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3] / 255;
    pixels[i] *= a;
    pixels[i + 1] *= a;
    pixels[i + 2] *= a;
  }
  return pixels;
}
