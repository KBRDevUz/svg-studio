// Bounded ICC RGB matrix/shaper parser. ICC.1 tag format: r/g/bXYZ, r/g/bTRC.
// Supports relative colorimetric RGB proofing, not LUT-based CMYK profiles.
import { rgb, hex } from "./color";
export type Vec3 = [number, number, number];
export type Matrix3 = [Vec3, Vec3, Vec3];
export type Curve =
  | { kind: "gamma"; gamma: number }
  | { kind: "table"; values: number[] }
  | { kind: "param"; type: number; values: number[] };
export type IccProfile = {
  name: string;
  version: number;
  matrix: Matrix3;
  inverse: Matrix3;
  curves: [Curve, Curve, Curve];
};
export const SRGB_D50: Matrix3 = [
  [0.4360747, 0.3850649, 0.1430804],
  [0.2225045, 0.7168786, 0.0606169],
  [0.0139322, 0.0971045, 0.7141733],
];
const mul = (m: Matrix3, v: Vec3): Vec3 =>
  m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as Vec3;
export function inverse3(m: Matrix3): Matrix3 {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-8)
    throw Error("Singular ICC colorant matrix");
  return [
    [e * i - f * h, c * h - b * i, b * f - c * e],
    [f * g - d * i, a * i - c * g, c * d - a * f],
    [d * h - e * g, b * g - a * h, a * e - b * d],
  ].map((row) => row.map((v) => v / det)) as Matrix3;
}
const SRGB_INV = inverse3(SRGB_D50),
  clamp = (v: number) => Math.max(0, Math.min(1, v));
const decode = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const encode = (v: number) =>
  v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
export function evalCurve(c: Curve, x: number) {
  x = clamp(x);
  if (c.kind === "gamma") return x ** c.gamma;
  if (c.kind === "table") {
    const i = x * (c.values.length - 1),
      k = Math.floor(i);
    return (
      c.values[k] +
      (c.values[Math.min(k + 1, c.values.length - 1)] - c.values[k]) * (i - k)
    );
  }
  const [g, a = 1, b = 0, cc = 0, d = 0, e = 0, f = 0] = c.values;
  switch (c.type) {
    case 0:
      return x ** g;
    case 1:
      return x >= -b / a ? Math.max(0, a * x + b) ** g : 0;
    case 2:
      return x >= -b / a ? Math.max(0, a * x + b) ** g + cc : cc;
    case 3:
      return x >= d ? Math.max(0, a * x + b) ** g : cc * x;
    case 4:
      return x >= d ? Math.max(0, a * x + b) ** g + e : cc * x + f;
    default:
      throw Error("Unsupported ICC curve");
  }
}
function validateCurve(c: Curve) {
  let last = -1;
  for (let i = 0; i <= 256; i++) {
    const y = evalCurve(c, i / 256);
    if (!Number.isFinite(y) || y < -0.01 || y > 1.01 || y + 1e-5 < last)
      throw Error("Invalid or nonmonotonic ICC curve");
    last = y;
  }
  if (evalCurve(c, 1) - evalCurve(c, 0) < 0.5)
    throw Error("ICC curve has insufficient dynamic range");
  return c;
}
export function invertCurve(c: Curve, x: number) {
  let a = 0,
    b = 1;
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2;
    if (evalCurve(c, m) < x) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
export function parseIcc(bytes: Uint8Array, name = "Imported ICC"): IccProfile {
  if (bytes.length < 132 || bytes.length > 4_000_000)
    throw Error("ICC profile exceeds size limits");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sig = (offset: number) =>
    String.fromCharCode(...bytes.subarray(offset, offset + 4));
  const declared = v.getUint32(0),
    version = bytes[8];
  if (
    declared < 132 ||
    declared > bytes.length ||
    sig(36) !== "acsp" ||
    ![2, 4].includes(version)
  )
    throw Error("Invalid or unsupported ICC header");
  if (sig(16) !== "RGB " || sig(20) !== "XYZ ")
    throw Error(
      "Only RGB matrix/shaper ICC profiles with XYZ PCS are supported; CMYK/LUT profiles require a separate engine",
    );
  const count = v.getUint32(128);
  if (count > 256 || 132 + 12 * count > declared)
    throw Error("Invalid ICC tag table");
  const tags = new Map<string, { p: number; n: number }>();
  for (let i = 0; i < count; i++) {
    const at = 132 + i * 12,
      id = sig(at),
      p = v.getUint32(at + 4),
      n = v.getUint32(at + 8);
    if (
      tags.has(id) ||
      p < 132 + count * 12 ||
      p % 4 ||
      n < 8 ||
      p + n > declared
    )
      throw Error("Invalid ICC tag bounds");
    tags.set(id, { p, n });
  }
  // LUT color transforms take precedence in full ICC engines; do not silently
  // present a matrix proof for a profile whose intended behavior is LUT-based.
  if ([...tags.keys()].some((k) => /^(?:A2B|B2A|D2B|B2D)[0-3]$/.test(k)))
    throw Error("LUT profiles are not supported by this matrix proof engine");
  const get = (id: string) => {
    const t = tags.get(id);
    if (!t) throw Error("Missing ICC tag " + id);
    return t;
  };
  const fix = (p: number) => v.getInt32(p) / 65536;
  const columns = ["rXYZ", "gXYZ", "bXYZ"].map((id) => {
    const { p, n } = get(id);
    if (n < 20 || sig(p) !== "XYZ ") throw Error("Invalid ICC XYZ tag");
    const col = [fix(p + 8), fix(p + 12), fix(p + 16)];
    if (col.some((x) => Math.abs(x) > 4)) throw Error("Invalid ICC colorants");
    return col;
  });
  const matrix = columns[0].map((_, i) => columns.map((c) => c[i])) as Matrix3;
  const curves = ["rTRC", "gTRC", "bTRC"].map((id) => {
    const { p, n } = get(id),
      kind = sig(p);
    let curve: Curve;
    if (kind === "curv") {
      if (n < 12) throw Error("Invalid ICC curve tag");
      const k = v.getUint32(p + 8);
      if (k > 65536 || 12 + 2 * k > n)
        throw Error("ICC curve table exceeds bounds");
      if (k === 0) curve = { kind: "gamma", gamma: 1 };
      else if (k === 1)
        curve = { kind: "gamma", gamma: v.getUint16(p + 12) / 256 };
      else {
        const values = Array.from(
          { length: k },
          (_, i) => v.getUint16(p + 12 + i * 2) / 65535,
        );
        if (values.some((x, i) => i > 0 && x < values[i - 1]))
          throw Error("Nonmonotonic ICC curve table");
        curve = { kind: "table", values };
      }
    } else if (kind === "para") {
      if (n < 12) throw Error("Invalid ICC parametric tag");
      const type = v.getUint16(p + 8),
        k = [1, 3, 4, 5, 7][type];
      if (!k || 12 + k * 4 > n) throw Error("Unsupported ICC parametric curve");
      const values = Array.from({ length: k }, (_, i) => fix(p + 12 + i * 4));
      if (
        values[0] <= 0 ||
        values[0] > 10 ||
        values.some((x) => Math.abs(x) > 100) ||
        (type > 0 && values[1] <= 0)
      )
        throw Error("Invalid ICC parametric coefficients");
      curve = { kind: "param", type, values };
    } else throw Error("Unsupported ICC TRC tag");
    return validateCurve(curve);
  }) as IccProfile["curves"];
  return {
    name: name.slice(0, 200),
    version,
    matrix,
    inverse: inverse3(matrix),
    curves,
  };
}
export function matrixProfile(name: string, matrix: Matrix3): IccProfile {
  const curve: Curve = {
    kind: "param",
    type: 4,
    values: [2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045, 0, 0],
  };
  return {
    name,
    version: 4,
    matrix,
    inverse: inverse3(matrix),
    curves: [curve, curve, curve],
  };
}
export const builtinProofs = {
  srgb: matrixProfile("sRGB", SRGB_D50),
  p3: matrixProfile("Display P3 (D50 PCS)", [
    [0.515102, 0.291965, 0.157153],
    [0.241182, 0.692236, 0.0665819],
    [-0.00104941, 0.0418818, 0.784378],
  ]),
  // Adobe RGB 1998 D50 colorants with its nominal gamma, not an embedded profile.
  adobe: {
    ...matrixProfile("Adobe RGB 1998 (D50 PCS)", [
      [0.6097559, 0.2052401, 0.149224],
      [0.3111242, 0.625656, 0.0632197],
      [0.0194811, 0.0608902, 0.7448387],
    ]),
    curves: [
      { kind: "gamma", gamma: 563 / 256 },
      { kind: "gamma", gamma: 563 / 256 },
      { kind: "gamma", gamma: 563 / 256 },
    ] as IccProfile["curves"],
  },
};
export function profileTransform(
  profile: IccProfile,
  encoded: Vec3,
  device = false,
) {
  const xyz = mul(SRGB_D50, encoded.map(decode) as Vec3);
  const native = mul(profile.inverse, xyz);
  const outOfGamut = native.some(
    (v, i) =>
      v < evalCurve(profile.curves[i], 0) - 0.0001 ||
      v > evalCurve(profile.curves[i], 1) + 0.0001,
  );
  const clamped = native.map((x, i) =>
    Math.min(
      evalCurve(profile.curves[i], 1),
      Math.max(evalCurve(profile.curves[i], 0), x),
    ),
  ) as Vec3;
  const out = mul(SRGB_INV, mul(profile.matrix, clamped)).map((x) =>
    clamp(encode(x)),
  ) as Vec3;
  return {
    out,
    outOfGamut,
    device: device
      ? (clamped.map((x, i) => invertCurve(profile.curves[i], x)) as Vec3)
      : undefined,
  };
}
export function proofColor(profile: IccProfile, color: string) {
  const result = profileTransform(profile, rgb(color), true);
  return { ...result, color: hex(result.out) };
}
// Precompute the matrix composition, endpoints and gamma tables for a bounded
// artboard preview. No mutation of source document color or alpha.
export function proofPixels(
  profile: IccProfile,
  pixels: Uint8ClampedArray,
  warning = false,
) {
  let outOfGamut = 0,
    visible = 0;
  const table = Array.from({ length: 256 }, (_, i) => decode(i / 255));
  const product = (a: Matrix3, b: Matrix3) =>
    a.map((row) =>
      [0, 1, 2].map(
        (j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j],
      ),
    ) as Matrix3;
  const m = product(profile.inverse, SRGB_D50),
    n = product(SRGB_INV, profile.matrix);
  const low = profile.curves.map((c) => evalCurve(c, 0)),
    high = profile.curves.map((c) => evalCurve(c, 1));
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    visible++;
    const r = table[pixels[i]],
      g = table[pixels[i + 1]],
      b = table[pixels[i + 2]];
    let x = m[0][0] * r + m[0][1] * g + m[0][2] * b,
      y = m[1][0] * r + m[1][1] * g + m[1][2] * b,
      z = m[2][0] * r + m[2][1] * g + m[2][2] * b;
    const bad =
      x < low[0] - 0.0001 ||
      x > high[0] + 0.0001 ||
      y < low[1] - 0.0001 ||
      y > high[1] + 0.0001 ||
      z < low[2] - 0.0001 ||
      z > high[2] + 0.0001;
    if (bad) outOfGamut++;
    if (warning && bad) {
      pixels[i] = 255;
      pixels[i + 1] = 55;
      pixels[i + 2] = 160;
      continue;
    }
    x = Math.min(high[0], Math.max(low[0], x));
    y = Math.min(high[1], Math.max(low[1], y));
    z = Math.min(high[2], Math.max(low[2], z));
    for (let j = 0; j < 3; j++)
      pixels[i + j] =
        255 * clamp(encode(n[j][0] * x + n[j][1] * y + n[j][2] * z));
  }
  return { outOfGamut, visible };
}
