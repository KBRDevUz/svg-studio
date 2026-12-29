/** Bounded, dependency-free GIF89a encoder with adaptive local palettes and LZW.
 * GIF supports binary transparency and 10ms timing units, not continuous alpha. */
const RESET = 256,
  END = 257;
type Bin = { id: number; count: number; r: number; g: number; b: number };
const binId = (r: number, g: number, b: number) =>
  ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
function paletteFor(rgba: Uint8ClampedArray) {
  const bins = new Map<number, Bin>();
  for (let p = 0; p < rgba.length; p += 4) {
    if (rgba[p + 3] < 128) continue;
    const id = binId(rgba[p], rgba[p + 1], rgba[p + 2]);
    let b = bins.get(id);
    if (!b) {
      b = { id, count: 0, r: 0, g: 0, b: 0 };
      bins.set(id, b);
    }
    b.count++;
    b.r += rgba[p];
    b.g += rgba[p + 1];
    b.b += rgba[p + 2];
  }
  const boxes: Bin[][] = [[...bins.values()]];
  function stats(box: Bin[]) {
    let lo = [31, 31, 31],
      hi = [0, 0, 0],
      weight = 0;
    for (const bin of box) {
      const channels = [bin.id >> 10, (bin.id >> 5) & 31, bin.id & 31];
      for (let c = 0; c < 3; c++) {
        lo[c] = Math.min(lo[c], channels[c]);
        hi[c] = Math.max(hi[c], channels[c]);
      }
      weight += bin.count;
    }
    const ranges = hi.map((v, c) => v - lo[c]);
    const axis = ranges.indexOf(Math.max(...ranges));
    return { axis, weight, score: ranges[axis] * Math.sqrt(weight) };
  }
  const scores = new WeakMap<Bin[], ReturnType<typeof stats>>();
  while (boxes.length < 255) {
    let pick = -1,
      best = 0,
      axis = 0,
      weight = 0;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].length < 2) continue;
      let s = scores.get(boxes[i]);
      if (!s) {
        s = stats(boxes[i]);
        scores.set(boxes[i], s);
      }
      if (s.score > best) {
        pick = i;
        best = s.score;
        axis = s.axis;
        weight = s.weight;
      }
    }
    if (pick === -1) break;
    const shift = (2 - axis) * 5,
      box = boxes[pick].sort(
        (a, b) =>
          ((a.id >> shift) & 31) - ((b.id >> shift) & 31) || a.id - b.id,
      );
    let sum = 0,
      cut = 1;
    for (; cut < box.length; cut++) {
      sum += box[cut - 1].count;
      if (sum >= weight / 2) break;
    }
    cut = Math.min(cut, box.length - 1);
    boxes.splice(pick, 1, box.slice(0, cut), box.slice(cut));
  }
  const palette = new Uint8Array(768),
    map = new Uint8Array(32768);
  boxes.forEach((box, i) => {
    let n = 0,
      r = 0,
      g = 0,
      b = 0;
    for (const bin of box) {
      n += bin.count;
      r += bin.r;
      g += bin.g;
      b += bin.b;
      map[bin.id] = i + 1;
    }
    if (n)
      palette.set(
        [Math.round(r / n), Math.round(g / n), Math.round(b / n)],
        (i + 1) * 3,
      );
  });
  const indexed = new Uint8Array(rgba.length / 4);
  for (let p = 0, j = 0; p < rgba.length; p += 4, j++)
    if (rgba[p + 3] >= 128)
      indexed[j] = map[binId(rgba[p], rgba[p + 1], rgba[p + 2])];
  return { palette, indexed };
}

/** GIF's dictionary grows one emitted code behind the encoder. */
export function gifLzw(indices: Uint8Array): Uint8Array {
  let bits = 0,
    nbits = 0,
    width = 9,
    next = 258;
  const result: number[] = [];
  const dictionary = new Map<number, number>();
  const emit = (code: number) => {
    bits |= code << nbits;
    nbits += width;
    while (nbits >= 8) {
      result.push(bits & 255);
      bits >>>= 8;
      nbits -= 8;
    }
    if (next === 1 << width && width < 12) width++;
  };
  emit(RESET);
  if (indices.length) {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i],
        pair = (prefix << 8) | k,
        found = dictionary.get(pair);
      if (found !== undefined) {
        prefix = found;
        continue;
      }
      emit(prefix);
      if (next < 4096) dictionary.set(pair, next++);
      else {
        emit(RESET);
        dictionary.clear();
        width = 9;
        next = 258;
      }
      prefix = k;
    }
    emit(prefix);
  }
  emit(END);
  if (nbits) result.push(bits & 255);
  return Uint8Array.from(result);
}
const ascii = (s: string) => new TextEncoder().encode(s);
const le = (n: number) => [n & 255, (n >> 8) & 255];
export class GifEncoder {
  private parts: Uint8Array<ArrayBuffer>[] = [];
  private bytes = 0;
  private count = 0;
  private finished = false;
  constructor(
    readonly width: number,
    readonly height: number,
    loop: boolean | number,
  ) {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width > 65535 ||
      height > 65535
    )
      throw Error("Invalid GIF dimensions");
    this.push(
      ascii("GIF89a"),
      Uint8Array.from([
        ...le(width),
        ...le(height),
        0xf0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
      ]),
    );
    const cycles = typeof loop === "boolean" ? (loop ? 0 : 1) : loop;
    if (!Number.isInteger(cycles) || cycles < 0 || cycles > 65536)
      throw Error("Invalid GIF repeat count");
    if (cycles !== 1)
      this.push(
        Uint8Array.from([0x21, 0xff, 11]),
        ascii("NETSCAPE2.0"),
        Uint8Array.from([3, 1, ...le(cycles === 0 ? 0 : cycles - 1), 0]),
      );
  }
  private push(...parts: Uint8Array<ArrayBuffer>[]) {
    for (const p of parts) {
      this.bytes += p.byteLength;
      if (this.bytes > 64 * 1024 * 1024)
        throw Error("GIF exceeds the 64 MiB encoded budget");
      this.parts.push(p);
    }
  }
  addFrame(rgba: Uint8ClampedArray, delayCs: number) {
    if (
      this.finished ||
      rgba.length !== this.width * this.height * 4 ||
      !Number.isInteger(delayCs) ||
      delayCs < 2 ||
      delayCs > 65535
    )
      throw Error("Invalid GIF frame");
    const { palette, indexed } = paletteFor(rgba),
      compressed = gifLzw(indexed);
    // Restore the transparent background between independent complete frames.
    this.push(
      Uint8Array.from([
        0x21,
        0xf9,
        4,
        0x09,
        ...le(delayCs),
        0,
        0,
        0x2c,
        0,
        0,
        0,
        0,
        ...le(this.width),
        ...le(this.height),
        0x87,
      ]),
      palette,
      Uint8Array.from([8]),
    );
    for (let i = 0; i < compressed.length; i += 255) {
      const block = compressed.slice(i, i + 255);
      this.push(Uint8Array.from([block.length]), block);
    }
    this.push(Uint8Array.from([0]));
    this.count++;
  }
  finish(): Blob {
    if (!this.count || this.finished)
      throw Error("GIF has no frames or is already finished");
    this.finished = true;
    this.push(Uint8Array.from([0x3b]));
    return new Blob(this.parts, { type: "image/gif" });
  }
}
