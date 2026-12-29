import type { Pixels } from "./rasterImport";
export type GifFrame = Pixels & { delay: number };
export type DecodedGif = {
  width: number;
  height: number;
  frames: GifFrame[];
  loop: number | null;
};
/** Bounded GIF87a/89a LZW decompression. Reject incomplete/overflowing output. */
export function decodeGifLzw(
  data: Uint8Array,
  min: number,
  count: number,
): Uint8Array {
  if (min < 2 || min > 8 || count < 1 || count > 16_777_216)
    throw Error("Invalid GIF LZW dimensions");
  const clear = 1 << min,
    end = clear + 1,
    prefix = new Int16Array(4096),
    suffix = new Uint8Array(4096),
    stack = new Uint8Array(4097),
    out = new Uint8Array(count);
  let bits = 0,
    pos = 0,
    used = 0,
    old = -1,
    first = 0,
    next = end + 1,
    width = min + 1;
  const read = () => {
    if (bits + width > data.length * 8) return -1;
    let code = 0;
    for (let i = 0; i < width; i++, bits++)
      code |= ((data[bits >> 3] >> (bits & 7)) & 1) << i;
    return code;
  };
  let ended = false;
  while (true) {
    let code = read();
    if (code < 0) break;
    if (code === clear) {
      next = end + 1;
      width = min + 1;
      old = -1;
      continue;
    }
    if (code === end) {
      ended = true;
      break;
    }
    if (code > next || code >= 4096 || (old < 0 && code >= clear))
      throw Error("Invalid GIF LZW code");
    const original = code;
    used = 0;
    if (code === next) {
      if (old < 0) throw Error("Invalid GIF dictionary");
      stack[used++] = first;
      code = old;
    }
    while (code >= clear) {
      if (code >= next || used >= 4096)
        throw Error("Invalid GIF dictionary chain");
      stack[used++] = suffix[code];
      code = prefix[code];
    }
    first = code;
    stack[used++] = first;
    while (used) {
      if (pos >= count) throw Error("GIF pixel overflow");
      out[pos++] = stack[--used];
    }
    if (old >= 0 && next < 4096) {
      prefix[next] = old;
      suffix[next] = first;
      next++;
      if (next === 1 << width && width < 12) width++;
    }
    old = original;
  }
  if (!ended || pos !== count) throw Error("Truncated GIF pixels");
  return out;
}
export function decodeGif(bytes: Uint8Array): DecodedGif {
  if (
    bytes.length > 4_000_000 ||
    bytes.length < 13 ||
    !/^GIF8[79]a$/.test(String.fromCharCode(...bytes.subarray(0, 6)))
  )
    throw Error("Invalid or oversized GIF");
  let pos = 6;
  const read = () => {
    if (pos >= bytes.length) throw Error("Truncated GIF");
    return bytes[pos++];
  };
  const word = () => read() | (read() << 8);
  const take = (n: number) => {
    if (n < 0 || pos + n > bytes.length) throw Error("Truncated GIF block");
    const x = bytes.subarray(pos, pos + n);
    pos += n;
    return x;
  };
  const blocks = () => {
    const chunks: Uint8Array[] = [];
    let len = 0;
    for (let n = read(); n; n = read()) {
      chunks.push(take(n));
      len += n;
    }
    const buf = new Uint8Array(len);
    let at = 0;
    for (const c of chunks) {
      buf.set(c, at);
      at += c.length;
    }
    return buf;
  };
  const width = word(),
    height = word(),
    packed = read(),
    bg = read();
  read();
  if (!width || !height || width * height > 4_000_000)
    throw Error("GIF exceeds 4 megapixels");
  const global = packed & 128 ? take(3 * (1 << ((packed & 7) + 1))) : null;
  let gce = { delay: 0.1, disposal: 0, transparent: -1 },
    loop: number | null = null;
  let screen = new Uint8ClampedArray(width * height * 4);
  const frames: GifFrame[] = [];
  function clearRect(
    x: number,
    y: number,
    w: number,
    h: number,
    transparent: boolean,
  ) {
    for (let row = y; row < y + h; row++)
      for (let col = x; col < x + w; col++) {
        const i = (row * width + col) * 4;
        if (!transparent && global && bg * 3 + 2 < global.length)
          screen.set(
            [global[bg * 3], global[bg * 3 + 1], global[bg * 3 + 2], 255],
            i,
          );
        else screen.fill(0, i, i + 4);
      }
  }
  while (pos < bytes.length) {
    const tag = read();
    if (tag === 0x3b) {
      if (!frames.length) throw Error("GIF has no frames");
      return { width, height, frames, loop };
    }
    if (tag === 0x21) {
      const label = read();
      if (label === 0xf9) {
        if (read() !== 4) throw Error("Invalid GIF graphics control");
        const f = read(),
          delay = word(),
          index = read();
        if (read() !== 0) throw Error("Invalid GIF extension");
        gce = {
          delay: Math.max(0.01, delay / 100 || 0.1),
          disposal: (f >> 2) & 7,
          transparent: f & 1 ? index : -1,
        };
      } else if (label === 0xff) {
        const name = String.fromCharCode(...take(read()));
        const b = blocks();
        if (
          ["NETSCAPE2.0", "ANIMEXTS1.0"].includes(name) &&
          b[0] === 1 &&
          b.length >= 3
        )
          loop = b[1] | (b[2] << 8);
      } else {
        blocks();
        if (label === 0x01) gce = { delay: 0.1, disposal: 0, transparent: -1 };
      }
      continue;
    }
    if (tag !== 0x2c) throw Error("Unsupported GIF block");
    const x = word(),
      y = word(),
      w = word(),
      h = word(),
      flags = read();
    if (
      !w ||
      !h ||
      x + w > width ||
      y + h > height ||
      frames.length >= 120 ||
      (frames.length + 1) * width * height > 24_000_000
    )
      throw Error("GIF exceeds frame or decoded-pixel budget");
    const palette = flags & 128 ? take(3 * (1 << ((flags & 7) + 1))) : global;
    if (!palette) throw Error("Missing GIF color table");
    const min = read(),
      indices = decodeGifLzw(blocks(), min, w * h);
    if (!frames.length) clearRect(0, 0, width, height, gce.transparent >= 0);
    const saved = gce.disposal === 3 ? screen.slice() : null;
    const rows: number[] = [];
    if (flags & 64) {
      for (const [start, step] of [
        [0, 8],
        [4, 8],
        [2, 4],
        [1, 2],
      ])
        for (let row = start; row < h; row += step) rows.push(row);
    } else for (let row = 0; row < h; row++) rows.push(row);
    let p = 0;
    for (const row of rows)
      for (let col = 0; col < w; col++) {
        const c = indices[p++];
        if (c === gce.transparent) continue;
        if (c * 3 + 2 >= palette.length) throw Error("Invalid GIF color index");
        screen.set(
          [palette[c * 3], palette[c * 3 + 1], palette[c * 3 + 2], 255],
          ((y + row) * width + x + col) * 4,
        );
      }
    frames.push({ width, height, data: screen.slice(), delay: gce.delay });
    if (gce.disposal === 2) clearRect(x, y, w, h, gce.transparent >= 0);
    else if (saved) screen = saved;
    gce = { delay: 0.1, disposal: 0, transparent: -1 };
  }
  throw Error("GIF missing trailer");
}
