/** Small deterministic single-track video muxers. WebCodecs provides actual
 * compressed samples; this module writes standard containers, not fake files. */
export type VideoSample = {
  timestamp: number; // microseconds, presentation/decode order
  duration: number;
  key: boolean;
  data: Uint8Array<ArrayBuffer>;
};
export type VideoTrack = {
  width: number;
  height: number;
  codec: string;
  samples: VideoSample[];
  description?: Uint8Array<ArrayBuffer>;
};
const ascii = (s: string) => new TextEncoder().encode(s);
const bytes = (...n: number[]) => Uint8Array.from(n);
const zeros = (n: number) => new Uint8Array(n);
function join(...parts: Uint8Array<ArrayBuffer>[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
function u16(n: number) {
  const out = new Uint8Array(2);
  new DataView(out.buffer).setUint16(0, n);
  return out;
}
function u32(n: number) {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n);
  return out;
}
function numBytes(n: number, count: number, signed = false) {
  const out = new Uint8Array(count);
  let v = BigInt(n);
  if (signed && v < 0n) v += 1n << BigInt(count * 8);
  for (let i = count - 1; i >= 0; i--) {
    out[i] = Number(v & 255n);
    v >>= 8n;
  }
  return out;
}
function validate(t: VideoTrack) {
  if (
    !Number.isInteger(t.width) ||
    !Number.isInteger(t.height) ||
    t.width < 1 ||
    t.height < 1 ||
    t.width > 8192 ||
    t.height > 8192 ||
    !t.samples.length ||
    !t.samples[0].key
  )
    throw Error("Invalid video track");
  let duration = 0,
    total = 0;
  for (const s of t.samples) {
    if (
      !Number.isSafeInteger(s.timestamp) ||
      s.timestamp !== duration ||
      !Number.isSafeInteger(s.duration) ||
      s.duration < 1 ||
      !s.data.length
    )
      throw Error(
        "Video samples must be contiguous, in timestamp order, and nonempty",
      );
    duration += s.duration;
    total += s.data.length;
  }
  if (duration > 0xffffffff || total > 128 * 1024 * 1024)
    throw Error("Video container budget exceeded");
  return { duration, total };
}
function box(type: string, ...payload: Uint8Array<ArrayBuffer>[]) {
  const body = join(...payload);
  return join(u32(body.length + 8), ascii(type), body);
}
function full(
  type: string,
  flags: number,
  ...payload: Uint8Array<ArrayBuffer>[]
) {
  return box(type, u32(flags), ...payload);
}
const matrix = join(
  u32(0x10000),
  u32(0),
  u32(0),
  u32(0),
  u32(0x10000),
  u32(0),
  u32(0),
  u32(0),
  u32(0x40000000),
);
const timescale = 1_000_000;
function mp4Movie(t: VideoTrack, duration: number, offset: number) {
  const description = t.description!;
  const mvhd = full(
    "mvhd",
    0,
    zeros(8),
    u32(timescale),
    u32(duration),
    u32(0x10000),
    u16(0),
    zeros(10),
    matrix,
    zeros(24),
    u32(2),
  );
  const tkhd = full(
    "tkhd",
    7,
    zeros(8),
    u32(1),
    u32(0),
    u32(duration),
    zeros(8),
    u16(0),
    u16(0),
    u16(0),
    u16(0),
    matrix,
    u32(t.width * 65536),
    u32(t.height * 65536),
  );
  const mdhd = full(
    "mdhd",
    0,
    zeros(8),
    u32(timescale),
    u32(duration),
    u16(0x55c4),
    u16(0),
  );
  const hdlr = full(
    "hdlr",
    0,
    u32(0),
    ascii("vide"),
    zeros(12),
    ascii("SVG Studio\0"),
  );
  const vmhd = full("vmhd", 1, zeros(8));
  const dinf = box("dinf", full("dref", 0, u32(1), full("url ", 1)));
  const name = ascii("SVG Studio");
  const compressor = join(bytes(name.length), name, zeros(31 - name.length));
  const avc1 = box(
    "avc1",
    zeros(6),
    u16(1),
    zeros(16),
    u16(t.width),
    u16(t.height),
    u32(0x480000),
    u32(0x480000),
    u32(0),
    u16(1),
    compressor,
    u16(24),
    u16(0xffff),
    box("avcC", description),
  );
  const stsd = full("stsd", 0, u32(1), avc1);
  const runs: { count: number; duration: number }[] = [];
  for (const s of t.samples) {
    const last = runs.at(-1);
    if (last?.duration === s.duration) last.count++;
    else runs.push({ count: 1, duration: s.duration });
  }
  const stts = full(
    "stts",
    0,
    u32(runs.length),
    ...runs.map((r) => join(u32(r.count), u32(r.duration))),
  );
  const stsc = full("stsc", 0, u32(1), u32(1), u32(t.samples.length), u32(1));
  const stsz = full(
    "stsz",
    0,
    u32(0),
    u32(t.samples.length),
    ...t.samples.map((s) => u32(s.data.length)),
  );
  const stco = full("stco", 0, u32(1), u32(offset));
  const keys = t.samples.flatMap((s, i) => (s.key ? [u32(i + 1)] : []));
  const stss = full("stss", 0, u32(keys.length), ...keys);
  const stbl = box("stbl", stsd, stts, stsc, stsz, stco, stss);
  return box(
    "moov",
    mvhd,
    box("trak", tkhd, box("mdia", mdhd, hdlr, box("minf", vmhd, dinf, stbl))),
  );
}
export function muxMp4(t: VideoTrack): Blob {
  const { duration, total } = validate(t);
  if (
    !t.codec.startsWith("avc1") ||
    !t.description ||
    t.description.length < 7 ||
    t.description[0] !== 1
  )
    throw Error(
      "MP4 requires AVC/H.264 length-prefixed samples and an AVC configuration record",
    );
  const ftyp = box(
    "ftyp",
    ascii("isom"),
    u32(0x200),
    ascii("isomiso2avc1mp41"),
  );
  const placeholder = mp4Movie(t, duration, 0),
    moov = mp4Movie(t, duration, ftyp.length + placeholder.length + 8);
  return new Blob(
    [
      ftyp,
      moov,
      u32(total + 8),
      ascii("mdat"),
      ...t.samples.map((s) => s.data),
    ],
    { type: "video/mp4" },
  );
}

// EBML sizes reserve the all-ones value for unknown size.
function vint(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw Error("Invalid EBML size");
  let length = 1;
  while (n >= 2 ** (7 * length) - 1) length++;
  const out = numBytes(n, length);
  out[0] |= 1 << (8 - length);
  return out;
}
function id(n: number) {
  let len = 1;
  while (n >= 2 ** (8 * len)) len++;
  return numBytes(n, len);
}
function element(n: number, ...payload: Uint8Array<ArrayBuffer>[]) {
  const body = join(...payload);
  return join(id(n), vint(body.length), body);
}
function uint(n: number, value: number, fixed = 0) {
  let length = fixed || 1;
  while (value >= 2 ** (length * 8)) length++;
  return element(n, numBytes(value, length));
}
function signed(n: number, value: number) {
  let length = 1;
  while (value < -(2 ** (length * 8 - 1)) || value >= 2 ** (length * 8 - 1))
    length++;
  return element(n, numBytes(value, length, true));
}
function str(n: number, value: string) {
  return element(n, ascii(value));
}
function float(n: number, value: number) {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setFloat64(0, value);
  return element(n, out);
}
function seek(target: number, position: number) {
  return element(
    0x4dbb,
    element(0x53ab, id(target)),
    uint(0x53ac, position, 8),
  );
}
export function muxWebm(t: VideoTrack): Blob {
  const { duration } = validate(t);
  const codec =
    t.codec === "vp8" ? "V_VP8" : t.codec.startsWith("vp09") ? "V_VP9" : null;
  if (!codec) throw Error("WebM requires VP8 or VP9");
  const ebml = element(
    0x1a45dfa3,
    uint(0x4286, 1),
    uint(0x42f7, 1),
    uint(0x42f2, 4),
    uint(0x42f3, 8),
    str(0x4282, "webm"),
    uint(0x4287, 4),
    uint(0x4285, 2),
  );
  // TimestampScale=1000 nanoseconds (1us), so every project timestamp is exact.
  // One cluster per frame avoids signed 16-bit relative timestamp overflow.
  const info = element(
    0x1549a966,
    uint(0x2ad7b1, 1000),
    float(0x4489, duration),
    str(0x4d80, "SVG Studio"),
    str(0x5741, "SVG Studio"),
  );
  const tracks = element(
    0x1654ae6b,
    element(
      0xae,
      uint(0xd7, 1),
      uint(0x73c5, 1),
      uint(0x83, 1),
      uint(0x9c, 0),
      str(0x86, codec),
      element(0xe0, uint(0xb0, t.width), uint(0xba, t.height)),
    ),
  );
  const seekHead = (a: number, b: number, c: number) =>
    element(
      0x114d9b74,
      seek(0x1549a966, a),
      seek(0x1654ae6b, b),
      seek(0x1c53bb6b, c),
    );
  const initial = seekHead(0, 0, 0);
  let offset = initial.length + info.length + tracks.length;
  const clusters: Uint8Array<ArrayBuffer>[] = [],
    cuePoints: Uint8Array<ArrayBuffer>[] = [];
  for (let i = 0; i < t.samples.length; i++) {
    const s = t.samples[i];
    if (s.key)
      cuePoints.push(
        element(
          0xbb,
          uint(0xb3, s.timestamp),
          element(0xb7, uint(0xf7, 1), uint(0xf1, offset)),
        ),
      );
    const block = element(0xa1, bytes(0x81, 0, 0, 0), s.data); // track 1, timestamp=0, no lacing
    const group = element(
      0xa0,
      block,
      uint(0x9b, s.duration),
      ...(s.key
        ? []
        : [signed(0xfb, t.samples[i - 1].timestamp - s.timestamp)]),
    );
    const cluster = element(0x1f43b675, uint(0xe7, s.timestamp), group);
    clusters.push(cluster);
    offset += cluster.length;
  }
  const cues = element(0x1c53bb6b, ...cuePoints);
  const head = seekHead(initial.length, initial.length + info.length, offset);
  const length = offset + cues.length;
  return new Blob(
    [ebml, id(0x18538067), vint(length), head, info, tracks, ...clusters, cues],
    { type: "video/webm" },
  );
}
