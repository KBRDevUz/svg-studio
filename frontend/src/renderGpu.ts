// WebGL2 hybrid vector renderer. Supported geometry is drawn directly by GLSL;
// unsupported per-layer operations are composited as premultiplied raster runs.
import { Board, Shape, Point, polygonPoints } from "./model";
import {
  Camera,
  SceneIndex,
  drawCanvasShape,
  renderViewport,
} from "./renderCanvas";
import { gradientGeometry } from "./renderStyle";
import { flattenPath } from "./curveMath";
import { parseSvgPath } from "./svgPath";

export type RendererStatus = {
  backend: "WebGL2" | "WebGPU" | "Canvas2D fallback";
  direct: number;
  raster: number;
  reason?: string;
  textureCache?: import("./bitmapCache").TextureCacheStats;
};
const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const equal = (a: Point, b: Point) =>
  Math.abs(a.x - b.x) < 1e-7 && Math.abs(a.y - b.y) < 1e-7;
// Bounded ear clipping; reject intersecting or degenerate polygons rather than
// incorrectly filling compound or self-intersecting paths.
export function triangulate(input: Point[]): Float32Array | null {
  const points = input.filter((p, i) => i === 0 || !equal(p, input[i - 1]));
  if (points.length > 2 && equal(points[0], points.at(-1)!)) points.pop();
  if (
    points.length < 3 ||
    points.length > 512 ||
    points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))
  )
    return null;
  for (let i = 0; i < points.length; i++)
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      const a = points[i],
        b = points[(i + 1) % points.length],
        c = points[j],
        d = points[(j + 1) % points.length];
      const x = cross(a, b, c),
        y = cross(a, b, d),
        z = cross(c, d, a),
        w = cross(c, d, b);
      if (
        x * y <= 0 &&
        z * w <= 0 &&
        Math.max(a.x, b.x) >= Math.min(c.x, d.x) &&
        Math.max(c.x, d.x) >= Math.min(a.x, b.x) &&
        Math.max(a.y, b.y) >= Math.min(c.y, d.y) &&
        Math.max(c.y, d.y) >= Math.min(a.y, b.y)
      )
        return null;
    }
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    area += a.x * b.y - a.y * b.x;
  }
  if (Math.abs(area) < 1e-8) return null;
  const order = points.map((_, i) => i);
  if (area < 0) order.reverse();
  const out: number[] = [];
  while (order.length > 3) {
    let found = false;
    for (let i = 0; i < order.length; i++) {
      const ia = order[(i + order.length - 1) % order.length],
        ib = order[i],
        ic = order[(i + 1) % order.length];
      const a = points[ia],
        b = points[ib],
        c = points[ic];
      if (cross(a, b, c) <= 1e-8) continue;
      if (
        order.some(
          (j) =>
            j !== ia &&
            j !== ib &&
            j !== ic &&
            cross(a, b, points[j]) >= -1e-8 &&
            cross(b, c, points[j]) >= -1e-8 &&
            cross(c, a, points[j]) >= -1e-8,
        )
      )
        continue;
      out.push(a.x, a.y, b.x, b.y, c.x, c.y);
      order.splice(i, 1);
      found = true;
      break;
    }
    if (!found) return null;
  }
  for (const i of order) out.push(points[i].x, points[i].y);
  return new Float32Array(out);
}
const meshes = new WeakMap<Shape, Float32Array | null>();
export function gpuMesh(s: Shape): Float32Array | null {
  if (meshes.has(s)) return meshes.get(s)!;
  let p: Point[] | null = null;
  try {
    if (s.kind === "polygon" || s.kind === "star")
      p = polygonPoints(s.w, s.h, s.kind === "star" ? 5 : 6, s.kind === "star");
    else if (s.kind === "path" && !s.regions?.length) {
      if (s.d) {
        const paths = parseSvgPath(s.d);
        if (paths.length === 1 && paths[0].closed)
          p = flattenPath(paths[0].points, true, 0.25);
      } else if (s.closed) p = flattenPath(s.points, true, 0.25);
    }
  } catch {}
  const result = p ? triangulate(p) : null;
  meshes.set(s, result);
  return result;
}
function rgba(hex: string, opacity = 1): number[] {
  if (hex === "none") return [0, 0, 0, 0];
  let h = hex.slice(1);
  if (h.length === 3)
    h = h
      .split("")
      .map((v) => v + v)
      .join("");
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
    opacity,
  ];
}
const vectorVertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 aLocal;
uniform vec2 uCenter,uSize,uFlip,uOrigin,uViewport;
uniform float uAngle,uZoom;
out vec2 vLocal;
void main(){
  vLocal=aLocal;
  vec2 p=(aLocal-uSize*.5)*uFlip;
  float c=cos(uAngle),s=sin(uAngle);
  p=vec2(c*p.x-s*p.y,s*p.x+c*p.y)+uCenter;
  vec2 screen=(p*uZoom+uOrigin)/uViewport;
  gl_Position=vec4(screen.x*2.-1.,1.-screen.y*2.,0.,1.);
}`;
const vectorFragment = `#version 300 es
precision highp float;
in vec2 vLocal;
out vec4 outColor;
uniform vec2 uSize,uFrom,uTo;
uniform int uKind,uPaint,uNumStops;
uniform float uRadius,uStrokeWidth,uOpacity;
uniform vec4 uFill,uStroke;
uniform vec4 uStops[32];
uniform float uOffsets[32];
vec4 premul(vec4 c){return vec4(c.rgb*c.a,c.a);}
vec4 gradient(){
  if(uPaint==0)return uFill;
  vec2 p=vLocal/uSize,d=uTo-uFrom;
  float t=uPaint==1?dot(p-uFrom,d)/max(dot(d,d),.00000001):length(p-uFrom)/max(length(d),.0001);
  t=clamp(t,0.,1.);
  vec4 v=uStops[0];
  for(int i=1;i<32;i++){
    if(i>=uNumStops)break;
    if(t<=uOffsets[i])return mix(v,uStops[i],clamp((t-uOffsets[i-1])/max(uOffsets[i]-uOffsets[i-1],.0000001),0.,1.));
    v=uStops[i];
  }
  return v;
}
void main(){
  float dist=-1.;
  if(uKind==0){
    vec2 q=abs(vLocal-uSize*.5)-uSize*.5+vec2(uRadius);
    dist=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-uRadius;
  }else if(uKind==1){
    vec2 p=abs(vLocal-uSize*.5),r=uSize*.5;
    float k0=length(p/r),k1=length(p/(r*r));
    dist=k1<.000001?-min(r.x,r.y):k0*(k0-1.)/k1;
  }
  float aa=max(.0001,fwidth(dist)*.5);
  float fillMask=uKind==2?1.:1.-smoothstep(-aa,aa,dist);
  vec4 fill=premul(gradient())*fillMask;
  float strokeMask=uKind==2||uStrokeWidth<=0.?0.:1.-smoothstep(-aa,aa,abs(dist)-uStrokeWidth*.5);
  vec4 stroke=premul(uStroke)*strokeMask;
  outColor=(stroke+fill*(1.-stroke.a))*uOpacity;
}`;
const imageFragment = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uOpacity;
in vec2 vLocal;
out vec4 outColor;
void main(){outColor=texture(uTex,vLocal/uSize)*uOpacity;}`;
const textureVertex = `#version 300 es
layout(location=0) in vec2 aLocal;
out vec2 uv;
void main(){ gl_Position=vec4(aLocal,0.,1.); uv=vec2(aLocal.x*.5+.5,.5-aLocal.y*.5); }`;
const textureFragment = `#version 300 es
precision highp float;
uniform sampler2D uTex;
in vec2 uv;
out vec4 outColor;
void main(){ outColor=texture(uTex,uv); }`;
function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const shaders = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((type, i) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, i ? fs : vs);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw Error(msg || "Shader compilation failed");
    }
    return shader;
  });
  const p = gl.createProgram()!;
  for (const s of shaders) gl.attachShader(p, s);
  gl.linkProgram(p);
  for (const s of shaders) gl.deleteShader(s);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const msg = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw Error(msg || "Shader link failed");
  }
  return p;
}
function quad(x: number, y: number, w: number, h: number) {
  return new Float32Array([
    x,
    y,
    x + w,
    y,
    x + w,
    y + h,
    x,
    y,
    x + w,
    y + h,
    x,
    y + h,
  ]);
}
export class GpuRenderer {
  private gl: WebGL2RenderingContext;
  private vector: WebGLProgram;
  private textureProgram: WebGLProgram;
  private imageProgram: WebGLProgram;
  private visibleTextures = new Set<string>();
  private imageTextures = new Map<
    string,
    { texture?: WebGLTexture; loading: boolean; bytes: number }
  >();
  private buffer: WebGLBuffer;
  private vao: WebGLVertexArrayObject;
  private texture: WebGLTexture;
  private scratch = document.createElement("canvas");
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private current: WebGLProgram | null = null;
  private lost = false;
  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    this.invalidate();
  };
  private onRestored = () => {
    this.invalidate();
  };
  constructor(
    readonly canvas: HTMLCanvasElement,
    private invalidate: () => void,
  ) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw Error("WebGL2 unavailable");
    this.gl = gl;
    this.vector = program(gl, vectorVertex, vectorFragment);
    this.textureProgram = program(gl, textureVertex, textureFragment);
    this.imageProgram = program(gl, vectorVertex, imageFragment);
    this.buffer = gl.createBuffer()!;
    this.vao = gl.createVertexArray()!;
    this.texture = gl.createTexture()!;
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
  }
  dispose() {
    const gl = this.gl;
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    gl.deleteProgram(this.vector);
    gl.deleteProgram(this.textureProgram);
    gl.deleteProgram(this.imageProgram);
    for (const e of this.imageTextures.values())
      if (e.texture) gl.deleteTexture(e.texture);
    this.imageTextures.clear();
    gl.deleteBuffer(this.buffer);
    gl.deleteVertexArray(this.vao);
    gl.deleteTexture(this.texture);
  }
  private use(p: WebGLProgram) {
    if (this.current !== p) {
      this.gl.useProgram(p);
      this.current = p;
    }
  }
  private uniform(name: string) {
    const key =
      (this.current === this.vector
        ? "v"
        : this.current === this.imageProgram
          ? "i"
          : "t") + name;
    if (!this.uniforms.has(key))
      this.uniforms.set(key, this.gl.getUniformLocation(this.current!, name));
    return this.uniforms.get(key)!;
  }
  private vertices(v: Float32Array) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, v.length / 2);
  }
  private composite() {
    const gl = this.gl;
    this.use(this.textureProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.scratch,
    );
    gl.uniform1i(this.uniform("uTex"), 0);
    this.vertices(quad(-1, -1, 2, 2));
  }
  private getImage(data: string) {
    if (!this.visibleTextures.has(data)) return;
    let e = this.imageTextures.get(data);
    if (e) {
      this.imageTextures.delete(data);
      this.imageTextures.set(data, e);
      return e.texture;
    }
    const gl = this.gl,
      entry = { loading: true, bytes: 0 } as {
        texture?: WebGLTexture;
        loading: boolean;
        bytes: number;
      };
    // LRU by encoded source, bounded by entry count and GPU allocation size.
    while (this.imageTextures.size >= 24) {
      const k = [...this.imageTextures.keys()].find(
        (k) => !this.visibleTextures.has(k),
      );
      if (k === undefined) return;
      const old = this.imageTextures.get(k)!;
      if (old.texture) gl.deleteTexture(old.texture);
      this.imageTextures.delete(k);
    }
    this.imageTextures.set(data, entry);
    const image = new Image();
    image.onload = () => {
      if (
        this.lost ||
        gl.isContextLost() ||
        this.imageTextures.get(data) !== entry
      )
        return;
      const bytes = image.naturalWidth * image.naturalHeight * 4,
        max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      entry.loading = false;
      if (
        bytes > 32 * 1024 * 1024 ||
        image.naturalWidth > max ||
        image.naturalHeight > max
      )
        return;
      let used = [...this.imageTextures.values()].reduce(
        (n, e) => n + e.bytes,
        0,
      );
      for (const [k, old] of this.imageTextures) {
        if (used + bytes <= 64 * 1024 * 1024) break;
        if (k !== data && !this.visibleTextures.has(k) && !old.loading) {
          if (old.texture) gl.deleteTexture(old.texture);
          used -= old.bytes;
          this.imageTextures.delete(k);
        }
      }
      if (used + bytes > 64 * 1024 * 1024) return;
      const tex = gl.createTexture();
      if (!tex) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
      if (gl.getError() !== gl.NO_ERROR) {
        gl.deleteTexture(tex);
        return;
      }
      entry.texture = tex;
      entry.bytes = bytes;
      this.invalidate();
    };
    image.onerror = () => {
      entry.loading = false;
    };
    image.src = data;
    return undefined;
  }
  private directImage(s: Shape, view: Camera, origin: Point) {
    const image = this.getImage(s.imageData ?? "");
    if (!image) return false;
    const gl = this.gl,
      a = s.appearance;
    this.use(this.imageProgram);
    const u = (n: string) => this.uniform(n);
    gl.uniform2f(u("uCenter"), s.x + s.w / 2, s.y + s.h / 2);
    gl.uniform2f(u("uSize"), s.w, s.h);
    gl.uniform2f(u("uFlip"), a?.flipX ? -1 : 1, a?.flipY ? -1 : 1);
    gl.uniform2f(u("uOrigin"), origin.x, origin.y);
    gl.uniform2f(u("uViewport"), view.width, view.height);
    gl.uniform1f(u("uZoom"), view.zoom);
    gl.uniform1f(u("uAngle"), (s.rotation * Math.PI) / 180);
    gl.uniform1f(u("uOpacity"), s.opacity);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.uniform1i(u("uTex"), 0);
    this.vertices(quad(0, 0, s.w, s.h));
    return true;
  }
  private canDirect(s: Shape): boolean {
    const a = s.appearance;
    if (
      s.clipRegions !== undefined ||
      s.alphaMasks?.length ||
      a?.shadow ||
      a?.blur ||
      a?.colorEffect ||
      a?.dash?.length ||
      s.kind === "text" ||
      s.kind === "line" ||
      s.w > 1e5 ||
      s.h > 1e5
    )
      return false;
    if (s.kind === "image") return !!this.getImage(s.imageData ?? "");
    if (s.kind === "rect")
      return !(
        s.stroke !== "none" &&
        s.strokeWidth &&
        (a?.join === "bevel" || a?.join === "round") &&
        !s.radius
      );
    if (s.kind === "ellipse")
      return !(
        s.stroke !== "none" &&
        s.strokeWidth &&
        Math.max(s.w / s.h, s.h / s.w) > 4
      );
    return (s.stroke === "none" || !s.strokeWidth) && !!gpuMesh(s);
  }
  private direct(s: Shape, view: Camera, origin: Point): boolean {
    const a = s.appearance;
    if (
      s.clipRegions !== undefined ||
      s.alphaMasks?.length ||
      a?.shadow ||
      a?.blur ||
      a?.colorEffect ||
      a?.dash?.length ||
      s.kind === "text" ||
      s.kind === "line" ||
      s.w > 1e5 ||
      s.h > 1e5
    )
      return false;
    if (s.kind === "image") return this.directImage(s, view, origin);
    const kind = s.kind === "rect" ? 0 : s.kind === "ellipse" ? 1 : 2;
    if (
      kind === 0 &&
      s.stroke !== "none" &&
      s.strokeWidth &&
      (a?.join === "bevel" || a?.join === "round") &&
      !s.radius
    )
      return false;
    // The ellipse distance approximation is unsuitable for extremely eccentric stroked ellipses.
    if (
      kind === 1 &&
      s.stroke !== "none" &&
      s.strokeWidth &&
      Math.max(s.w / s.h, s.h / s.w) > 4
    )
      return false;
    const sw = s.stroke === "none" ? 0 : s.strokeWidth;
    const mesh = kind === 2 ? (sw ? null : gpuMesh(s)) : null;
    if (kind === 2 && !mesh) return false;
    const gl = this.gl;
    this.use(this.vector);
    const u = (n: string) => this.uniform(n);
    gl.uniform2f(u("uCenter"), s.x + s.w / 2, s.y + s.h / 2);
    gl.uniform2f(u("uSize"), s.w, s.h);
    gl.uniform2f(u("uFlip"), a?.flipX ? -1 : 1, a?.flipY ? -1 : 1);
    gl.uniform2f(u("uOrigin"), origin.x, origin.y);
    gl.uniform2f(u("uViewport"), view.width, view.height);
    gl.uniform1f(u("uZoom"), view.zoom);
    gl.uniform1f(u("uAngle"), (s.rotation * Math.PI) / 180);
    gl.uniform1i(u("uKind"), kind);
    gl.uniform1f(u("uRadius"), Math.min(s.radius, s.w / 2, s.h / 2));
    gl.uniform1f(u("uStrokeWidth"), sw);
    gl.uniform1f(u("uOpacity"), s.opacity);
    gl.uniform4fv(u("uStroke"), rgba(s.stroke, a?.strokeOpacity ?? 1));
    if (s.fill.kind === "solid") {
      gl.uniform1i(u("uPaint"), 0);
      gl.uniform4fv(u("uFill"), rgba(s.fill.color, a?.fillOpacity ?? 1));
      gl.uniform1i(u("uNumStops"), 0);
    } else {
      const stops = [...s.fill.stops]
          .sort((a, b) => a.offset - b.offset)
          .slice(0, 32),
        g = gradientGeometry(s.fill);
      gl.uniform1i(u("uPaint"), s.fill.kind === "linear" ? 1 : 2);
      gl.uniform1i(u("uNumStops"), stops.length);
      gl.uniform4fv(
        u("uStops[0]"),
        new Float32Array(
          stops.flatMap((t) =>
            rgba(t.color, (t.opacity ?? 1) * (a?.fillOpacity ?? 1)),
          ),
        ),
      );
      gl.uniform1fv(
        u("uOffsets[0]"),
        new Float32Array(stops.map((t) => t.offset)),
      );
      gl.uniform2fv(u("uFrom"), g.from);
      gl.uniform2fv(u("uTo"), g.to);
    }
    const pad = sw * 0.5 + 2 / view.zoom;
    this.vertices(mesh ?? quad(-pad, -pad, s.w + pad * 2, s.h + pad * 2));
    return true;
  }
  render(
    b: Board,
    index: SceneIndex,
    view: Camera,
    onReady: () => void,
  ): RendererStatus {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) throw Error("WebGL context lost");
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const dpr = Math.min(
      2,
      window.devicePixelRatio || 1,
      max / Math.max(view.width, view.height, 1),
    );
    const w = Math.max(1, Math.floor(view.width * dpr)),
      h = Math.max(1, Math.floor(view.height * dpr));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    if (this.scratch.width !== w) this.scratch.width = w;
    if (this.scratch.height !== h) this.scratch.height = h;
    const c = this.scratch.getContext("2d")!;
    this.current = null;
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const z = view.zoom,
      origin = {
        x: view.width / 2 + view.pan.x - (b.width * z) / 2,
        y: view.height / 2 + view.pan.y - (b.height * z) / 2,
      };
    const draw = index
      .query({
        left: -origin.x / z,
        top: -origin.y / z,
        right: (view.width - origin.x) / z,
        bottom: (view.height - origin.y) / z,
      })
      .filter((s) => s.opacity > 0);
    this.visibleTextures = new Set(
      [
        ...new Set(
          draw
            .filter(
              (s) =>
                s.kind === "image" &&
                s.imageData &&
                s.clipRegions === undefined &&
                !s.alphaMasks?.length &&
                !s.appearance?.shadow &&
                !s.appearance?.blur &&
                !s.appearance?.colorEffect,
            )
            .map((s) => s.imageData!),
        ),
      ].slice(0, 24),
    );
    if (
      draw.some((s) => s.appearance?.blend && s.appearance.blend !== "normal")
    ) {
      // Blend modes depend on the complete destination; use a single consistent Canvas2D composite, not isolated layers.
      renderViewport(this.scratch, b, index, view, onReady);
      this.composite();
      return {
        backend: "WebGL2",
        direct: 0,
        raster: draw.length,
        reason: "Complex blend scene composited through Canvas2D",
      };
    }
    const clear = () => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, h);
      c.setTransform(dpr * z, 0, 0, dpr * z, dpr * origin.x, dpr * origin.y);
    };
    clear();
    c.save();
    c.globalAlpha = b.backgroundOpacity ?? 1;
    c.fillStyle = b.background ?? "#ffffff";
    c.fillRect(0, 0, b.width, b.height);
    c.globalAlpha = 1;
    const gridStep = Math.max(2, Math.min(256, view.gridSize ?? 10));
    if (view.grid && z * gridStep > 2.5) {
      c.strokeStyle = "#dadbe5";
      c.lineWidth = 0.5 / z;
      c.beginPath();
      for (let x = 0; x <= b.width; x += gridStep) {
        c.moveTo(x, 0);
        c.lineTo(x, b.height);
      }
      for (let y = 0; y <= b.height; y += gridStep) {
        c.moveTo(0, y);
        c.lineTo(b.width, y);
      }
      c.stroke();
    }
    c.restore();
    this.composite();
    clear();
    let direct = 0,
      raster = 0,
      pending = false;
    for (const s of draw) {
      // Flush pending CPU layers before subsequent GPU geometry to keep exact stack order.
      if (this.canDirect(s)) {
        if (pending) {
          this.composite();
          clear();
          pending = false;
        }
        if (this.direct(s, view, origin)) {
          direct++;
          continue;
        }
      }
      drawCanvasShape(c, s, onReady);
      pending = true;
      raster++;
    }
    if (pending) this.composite();
    if (gl.getError() !== gl.NO_ERROR) throw Error("GPU rendering error");
    return { backend: "WebGL2", direct, raster };
  }
}
