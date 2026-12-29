import type { Point } from "./model";
export type Subpath = { points: Point[]; closed: boolean };
const isCommand = (s: string) => /^[MmZzLlHhVvCcSsQqTtAa]$/.test(s);
const pt = (x: number, y: number): Point => ({ x, y });
function arcCurves(
  a: Point,
  rx: number,
  ry: number,
  angle: number,
  large: boolean,
  sweep: boolean,
  b: Point,
): [Point, Point, Point][] {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry || (a.x === b.x && a.y === b.y)) return [];
  const phi = (angle * Math.PI) / 180,
    c = Math.cos(phi),
    s = Math.sin(phi),
    dx = (a.x - b.x) / 2,
    dy = (a.y - b.y) / 2,
    x = c * dx + s * dy,
    y = -s * dx + c * dy;
  let f = (x * x) / (rx * rx) + (y * y) / (ry * ry);
  if (f > 1) {
    f = Math.sqrt(f);
    rx *= f;
    ry *= f;
  }
  const coeff =
    (large === sweep ? -1 : 1) *
    Math.sqrt(
      Math.max(
        0,
        (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) /
          (rx * rx * y * y + ry * ry * x * x),
      ),
    );
  const cx1 = (coeff * rx * y) / ry,
    cy1 = (-coeff * ry * x) / rx,
    cx = c * cx1 - s * cy1 + (a.x + b.x) / 2,
    cy = s * cx1 + c * cy1 + (a.y + b.y) / 2;
  const theta = Math.atan2((y - cy1) / ry, (x - cx1) / rx);
  let delta = Math.atan2((-y - cy1) / ry, (-x - cx1) / rx) - theta;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const count = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2))),
    step = delta / count;
  const map = (u: number, v: number) =>
    pt(cx + c * rx * u - s * ry * v, cy + s * rx * u + c * ry * v);
  return Array.from({ length: count }, (_, i) => {
    const t = theta + i * step,
      e = t + step,
      k = (4 / 3) * Math.tan(step / 4);
    return [
      map(Math.cos(t) - k * Math.sin(t), Math.sin(t) + k * Math.cos(t)),
      map(Math.cos(e) + k * Math.sin(e), Math.sin(e) - k * Math.cos(e)),
      i === count - 1 ? b : map(Math.cos(e), Math.sin(e)),
    ];
  });
}
export function parseSvgPath(raw: string): Subpath[] {
  if (raw.length > 200000) throw Error("Path too large");
  const pattern =
    /[MmZzLlHhVvCcSsQqTtAa]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g;
  const tokens = raw.match(pattern) ?? [];
  if (raw.replace(pattern, "").replace(/[\s,]/g, ""))
    throw Error("Invalid SVG path token");
  const paths: Subpath[] = [];
  let i = 0,
    cmd = "",
    current = pt(0, 0),
    start = pt(0, 0),
    prevCtrl: Point | null = null,
    prevQ: Point | null = null,
    prev = "",
    sub: Subpath | null = null,
    points = 0;
  function ensure() {
    if (!sub) throw Error("Path must start with move command");
    return sub;
  }
  function add(p: Point) {
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      Math.abs(p.x) > 1e7 ||
      Math.abs(p.y) > 1e7 ||
      ++points > 20000
    )
      throw Error("Path geometry exceeds limit");
    ensure().points.push(p);
    current = p;
  }
  function next() {
    const tok = tokens[i++];
    if (tok === undefined || isCommand(tok))
      throw Error("Incomplete path command");
    const n = Number(tok);
    if (!Number.isFinite(n) || Math.abs(n) > 1e7)
      throw Error("Invalid path value");
    return n;
  }
  function xy(rel: boolean) {
    const x = next(),
      y = next();
    return pt(x + (rel ? current.x : 0), y + (rel ? current.y : 0));
  }
  function bez(c1: Point, c2: Point, end: Point) {
    const a = ensure().points.at(-1)!;
    a.outX = c1.x - a.x;
    a.outY = c1.y - a.y;
    add({ ...end, inX: c2.x - end.x, inY: c2.y - end.y });
    prevCtrl = c2;
  }
  while (i < tokens.length) {
    if (isCommand(tokens[i])) cmd = tokens[i++];
    else if (!cmd) throw Error("Missing SVG command");
    const opcode = cmd.toUpperCase(),
      rel = cmd !== opcode;
    if (opcode === "M") {
      start = xy(rel);
      sub = { points: [], closed: false };
      paths.push(sub);
      add(start);
      cmd = rel ? "l" : "L";
    } else if (opcode === "Z") {
      const p = ensure();
      p.closed = true;
      current = start;
      sub = null;
      cmd = "";
    } else {
      // SVG permits commands after close without a new M; begin a new contour at the closed origin.
      if (!sub && paths.length) {
        sub = { points: [], closed: false };
        paths.push(sub);
        add(current);
      }
      ensure();
      if (opcode === "L") add(xy(rel));
      else if (opcode === "H") {
        const x = next();
        add(pt(x + (rel ? current.x : 0), current.y));
      } else if (opcode === "V") {
        const y = next();
        add(pt(current.x, y + (rel ? current.y : 0)));
      } else if (opcode === "C") {
        const c1 = xy(rel),
          c2 = xy(rel),
          end = xy(rel);
        bez(c1, c2, end);
      } else if (opcode === "S") {
        const control = prevCtrl as Point | null,
          c1 =
            control && ["C", "S"].includes(prev)
              ? pt(2 * current.x - control.x, 2 * current.y - control.y)
              : current,
          c2 = xy(rel),
          end = xy(rel);
        bez(c1, c2, end);
      } else if (opcode === "Q" || opcode === "T") {
        const q: Point =
            opcode === "Q"
              ? xy(rel)
              : prevQ && ["Q", "T"].includes(prev)
                ? pt(2 * current.x - prevQ.x, 2 * current.y - prevQ.y)
                : current,
          end = xy(rel);
        bez(
          pt(
            current.x + (2 / 3) * (q.x - current.x),
            current.y + (2 / 3) * (q.y - current.y),
          ),
          pt(end.x + (2 / 3) * (q.x - end.x), end.y + (2 / 3) * (q.y - end.y)),
          end,
        );
        prevQ = q;
      } else if (opcode === "A") {
        const rx = next(),
          ry = next(),
          a = next(),
          l = next(),
          s = next();
        if (![0, 1].includes(l) || ![0, 1].includes(s))
          throw Error("Invalid arc flag");
        const end = xy(rel),
          curves = arcCurves(current, rx, ry, a, !!l, !!s, end);
        if (!curves.length) add(end);
        else for (const [a, b, c] of curves) bez(a, b, c);
      } else throw Error("Unsupported SVG path command");
    }
    prev = opcode;
    if (!["C", "S"].includes(opcode)) prevCtrl = null;
    if (!["Q", "T"].includes(opcode)) prevQ = null;
  }
  return paths
    .filter((p) => p.points.length >= 2)
    .map((p) => {
      if (p.closed && p.points.length > 2) {
        const f = p.points[0],
          l = p.points.at(-1)!;
        if (Math.hypot(f.x - l.x, f.y - l.y) < 1e-8) {
          f.inX = l.inX;
          f.inY = l.inY;
          p.points.pop();
        }
      }
      return p;
    });
}
