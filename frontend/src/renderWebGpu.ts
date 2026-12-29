/// <reference types="@webgpu/types" />
// WebGPU draws analytic vector primitives and tessellated paths directly.
// Unsupported objects are composited in ordered Canvas2D runs, never reordered.
import { Board, Shape } from "./model";
import { Camera, SceneIndex, drawCanvasShape } from "./renderCanvas";
import { gpuMesh, type RendererStatus } from "./renderGpu";
import { gradientGeometry } from "./renderStyle";
import { BitmapCache, imageDimensions, premultiply } from "./bitmapCache";

const vectorWGSL = `
struct Camera { originViewport: vec4f, zoomPad: vec4f }
struct ObjectData {
  centerSize: vec4f, flipAngleOpacity: vec4f, kindRadiusStrokePaint: vec4f,
  coords: vec4f, fill: vec4f, stroke: vec4f, counts: vec4f,
  colors: array<vec4f,32>, offsets: array<vec4f,8>
}
@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<storage,read> objects: array<ObjectData>;
struct V { @builtin(position) pos: vec4f, @location(0) local: vec2f, @location(1) @interpolate(flat) idx: u32 }
@vertex fn vert(@location(0) local: vec2f,@location(1) id: f32) -> V {
  let o=objects[u32(id)];
  let p=(local-o.centerSize.zw*.5)*o.flipAngleOpacity.xy;
  let c=cos(o.flipAngleOpacity.z);let s=sin(o.flipAngleOpacity.z);
  let world=vec2f(c*p.x-s*p.y,s*p.x+c*p.y)+o.centerSize.xy;
  let screen=(world*camera.zoomPad.x+camera.originViewport.xy)/camera.originViewport.zw;
  return V(vec4f(screen.x*2.-1.,1.-screen.y*2.,0.,1.),local,u32(id));
}
fn premul(c: vec4f) -> vec4f {return vec4f(c.rgb*c.a,c.a);}
fn paint(o: ObjectData, local:vec2f) -> vec4f {
  if(o.kindRadiusStrokePaint.w==0.){return o.fill;}
  let p=local/o.centerSize.zw;let d=o.coords.zw-o.coords.xy;
  var t=dot(p-o.coords.xy,d)/max(dot(d,d),.00000001);
  if(o.kindRadiusStrokePaint.w==2.){t=length(p-o.coords.xy)/max(length(d),.0001);}
  t=clamp(t,0.,1.);
  var v=o.colors[0];var last=o.offsets[0][0];
  for(var i=1u;i<32u;i++){
    if(i>=u32(o.counts.x)){break;}
    let next=o.offsets[i/4u][i%4u];
    if(t<=next){return mix(v,o.colors[i],clamp((t-last)/max(next-last,.0000001),0.,1.));}
    last=next;v=o.colors[i];
  }
  return v;
}
@fragment fn frag(v:V) -> @location(0) vec4f {
  let o=objects[v.idx];let kind=o.kindRadiusStrokePaint.x;let radius=o.kindRadiusStrokePaint.y;
  let sw=o.kindRadiusStrokePaint.z;let size=o.centerSize.zw;
  var dist=-1.;
  if(kind==0.){
    let q=abs(v.local-size*.5)-size*.5+vec2f(radius);
    dist=length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)-radius;
  } else if(kind==1.){
    let p=abs(v.local-size*.5);let r=size*.5;
    let k0=length(p/r);let k1=length(p/(r*r));
    dist=select(k0*(k0-1.)/max(k1,.000001),-min(r.x,r.y),k1<.000001);
  }
  let aa=max(.0001,fwidth(dist)*.5);
  let fill=premul(paint(o,v.local))*select(1.-smoothstep(-aa,aa,dist),1.,kind==2.);
  let stroke=premul(o.stroke)*select(1.-smoothstep(-aa,aa,abs(dist)-sw*.5),0.,kind==2.||sw<=0.);
  return (stroke+fill*(1.-stroke.a))*o.flipAngleOpacity.w;
}`;
const textureWGSL = `
struct V { @builtin(position) pos:vec4f, @location(0) uv:vec2f }
@vertex fn vert(@builtin(vertex_index) i:u32)->V {
  let p=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.))[i];
  return V(vec4f(p,0.,1.),vec2f(p.x*.5+.5,.5-p.y*.5));
}
@group(0) @binding(0) var sampler0:sampler;
@group(0) @binding(1) var image:texture_2d<f32>;
@fragment fn frag(v:V)->@location(0) vec4f{return textureSample(image,sampler0,v.uv);}
`;
const bitmapWGSL = `
struct Camera {originViewport:vec4f,zoomPad:vec4f}
struct Bitmap {centerSize:vec4f,flipAngleOpacity:vec4f}
struct V {@builtin(position) pos:vec4f,@location(0) uv:vec2f,@location(1) @interpolate(flat) opacity:f32}
@group(0) @binding(0) var<uniform> camera:Camera;
@group(0) @binding(1) var<storage, read> bitmaps:array<Bitmap>;
@group(0) @binding(2) var bitmapSampler:sampler;
@group(0) @binding(3) var bitmapTexture:texture_2d<f32>;
@vertex fn vert(@builtin(vertex_index) i:u32,@builtin(instance_index) instance:u32)->V{
 let bitmap=bitmaps[instance];
 let uv=array<vec2f,6>(vec2f(0.,0.),vec2f(1.,0.),vec2f(1.,1.),vec2f(0.,0.),vec2f(1.,1.),vec2f(0.,1.))[i];
 let p=(uv-.5)*bitmap.centerSize.zw*bitmap.flipAngleOpacity.xy;
 let cs=cos(bitmap.flipAngleOpacity.z);let sn=sin(bitmap.flipAngleOpacity.z);
 let world=vec2f(cs*p.x-sn*p.y,sn*p.x+cs*p.y)+bitmap.centerSize.xy;
 let screen=(world*camera.zoomPad.x+camera.originViewport.xy)/camera.originViewport.zw;
 return V(vec4f(screen.x*2.-1.,1.-screen.y*2.,0.,1.),uv,bitmap.flipAngleOpacity.w);
}
@fragment fn frag(v:V)->@location(0) vec4f{return textureSample(bitmapTexture,bitmapSampler,v.uv)*v.opacity;}
`;
const floatsPerObject = 188;
function rgba(hex: string, opacity = 1) {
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
export function webGpuGeometry(
  s: Shape,
  zoom: number,
): { vertices: Float32Array; data: Float32Array } | null {
  const a = s.appearance,
    sw = s.stroke === "none" ? 0 : s.strokeWidth;
  if (
    s.clipRegions !== undefined ||
    s.alphaMasks?.length ||
    a?.shadow ||
    a?.blur ||
    a?.colorEffect ||
    a?.dash?.length ||
    s.w <= 0 ||
    s.h <= 0 ||
    s.w > 1e5 ||
    s.h > 1e5
  )
    return null;
  const kind = s.kind === "rect" ? 0 : s.kind === "ellipse" ? 1 : 2;
  if (
    kind === 0 &&
    sw &&
    (a?.join === "bevel" || a?.join === "round") &&
    !s.radius
  )
    return null;
  if (kind === 1 && sw && Math.max(s.w / s.h, s.h / s.w) > 4) return null;
  const mesh = kind === 2 && !sw ? gpuMesh(s) : null;
  if (kind === 2 && !mesh) return null;
  if (s.fill.kind !== "solid" && s.fill.stops.length > 32) return null;
  const d = new Float32Array(floatsPerObject);
  d.set([
    s.x + s.w / 2,
    s.y + s.h / 2,
    s.w,
    s.h,
    a?.flipX ? -1 : 1,
    a?.flipY ? -1 : 1,
    (s.rotation * Math.PI) / 180,
    s.opacity,
    kind,
    Math.min(s.radius, s.w / 2, s.h / 2),
    sw,
    s.fill.kind === "solid" ? 0 : s.fill.kind === "linear" ? 1 : 2,
  ]);
  d.set(rgba(s.stroke, a?.strokeOpacity ?? 1), 20);
  if (s.fill.kind === "solid")
    d.set(rgba(s.fill.color, a?.fillOpacity ?? 1), 16);
  else {
    const g = gradientGeometry(s.fill),
      stops = [...s.fill.stops].sort((a, b) => a.offset - b.offset);
    d.set([...g.from, ...g.to], 12);
    d[24] = stops.length;
    stops.forEach((v, i) => {
      d.set(
        rgba(v.color, (v.opacity ?? 1) * (a?.fillOpacity ?? 1)),
        28 + i * 4,
      );
      d[156 + i] = v.offset;
    });
  }
  const p = sw / 2 + 2 / zoom,
    x = -p,
    y = -p,
    r = s.w + p,
    b = s.h + p;
  return {
    vertices: mesh ?? new Float32Array([x, y, r, y, r, b, x, y, r, b, x, b]),
    data: d,
  };
}
type FrameResource = GPUBuffer | GPUTexture;
export class WebGpuRenderer {
  private scratch = document.createElement("canvas");
  private disposed = false;
  private failure = "";
  private inFlight = 0;
  private pendingFrame = false;
  private bitmaps = new BitmapCache<GPUTexture>(64 * 1024 * 1024, 48, (t) =>
    t.destroy(),
  );
  private pendingBitmaps = new Set<string>();
  private failedBitmaps = new Set<string>();
  private visibleBitmaps = new Set<string>();
  private geometryCache = new Map<
    Shape,
    { zoom: number; value: ReturnType<typeof webGpuGeometry> }
  >();
  private geometry(s: Shape, zoom: number) {
    const hit = this.geometryCache.get(s);
    if (hit?.zoom === zoom) return hit.value;
    const value = webGpuGeometry(s, zoom);
    if (this.geometryCache.size >= 4096)
      this.geometryCache.delete(this.geometryCache.keys().next().value!);
    this.geometryCache.set(s, { zoom, value });
    return value;
  }
  private imageSizes = new Map<string, number>();
  private decoding = 0;
  private canBitmap(s: Shape) {
    return (
      s.kind === "image" &&
      !!s.imageData &&
      !s.clipRegions &&
      !s.alphaMasks?.length &&
      !s.appearance?.shadow &&
      !s.appearance?.blur &&
      !s.appearance?.colorEffect &&
      s.w > 0 &&
      s.h > 0
    );
  }
  private queueBitmap(key: string) {
    if (
      this.disposed ||
      this.bitmaps.has(key) ||
      this.failedBitmaps.has(key) ||
      this.pendingBitmaps.has(key) ||
      this.loadingBitmaps.has(key) ||
      this.retryBitmaps.has(key)
    )
      return;
    if (this.pendingBitmaps.size >= 32) return;
    this.pendingBitmaps.add(key);
    this.pumpBitmaps();
  }
  private pumpBitmaps() {
    if (this.disposed) return;
    // Only two concurrent decodes. Off-screen requests are dropped before decode.
    for (const k of this.pendingBitmaps)
      if (!this.visibleBitmaps.has(k)) this.pendingBitmaps.delete(k);
    while (this.decoding < 2) {
      const key = this.pendingBitmaps.values().next().value as
        | string
        | undefined;
      if (!key) break;
      this.pendingBitmaps.delete(key);
      this.decoding++;
      // Prevent a second frame from enqueueing the same outstanding decode.
      this.loadingBitmaps.add(key);
      void this.decodeBitmap(key).finally(() => {
        this.decoding--;
        this.loadingBitmaps.delete(key);
        if (!this.disposed) {
          this.invalidate();
          this.pumpBitmaps();
        }
      });
    }
  }
  private loadingBitmaps = new Set<string>();
  private async decodeBitmap(key: string) {
    let bitmap: ImageBitmap | undefined, t: GPUTexture | undefined;
    try {
      const header = imageDimensions(key),
        max = this.device.limits.maxTextureDimension2D;
      if (
        !header ||
        header.w < 1 ||
        header.h < 1 ||
        header.w > max ||
        header.h > max ||
        header.w * header.h > 4_194_304
      )
        throw Error("Bitmap exceeds GPU texture budget");
      const m = /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(key);
      if (!m) throw Error("Invalid bitmap");
      bitmap = await createImageBitmap(
        new Blob([Uint8Array.from(atob(m[2]), (v) => v.charCodeAt(0))], {
          type: m[1],
        }),
      );
      if (this.disposed) return;
      const w = bitmap.width,
        h = bitmap.height,
        bytes = w * h * 4;
      if (w > max || h > max || bytes > 16 * 1024 * 1024)
        throw Error("Decoded bitmap exceeds budget");
      if (!this.visibleBitmaps.has(key)) return;
      // If all cache textures are pinned, the next completed frame retries.
      if (!this.bitmaps.reserve(bytes)) {
        this.retryBitmaps.add(key);
        return;
      }
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(bitmap, 0, 0);
      t = this.device.createTexture({
        size: [w, h],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      this.device.queue.writeTexture(
        { texture: t },
        premultiply(ctx.getImageData(0, 0, w, h).data),
        { bytesPerRow: w * 4, rowsPerImage: h },
        [w, h],
      );
      this.bitmaps.insert(key, t, bytes);
      t = undefined;
    } catch {
      if (!this.disposed) {
        if (this.failedBitmaps.size >= 128)
          this.failedBitmaps.delete(this.failedBitmaps.values().next().value!);
        this.failedBitmaps.add(key);
      }
    } finally {
      bitmap?.close();
      t?.destroy();
    }
  }
  private retryBitmaps = new Set<string>();
  private previous: RendererStatus = {
    backend: "WebGPU",
    direct: 0,
    raster: 0,
  };
  private constructor(
    private canvas: HTMLCanvasElement,
    private device: GPUDevice,
    private adapter: GPUAdapter,
    private context: GPUCanvasContext,
    private vector: GPURenderPipeline,
    private texture: GPURenderPipeline,
    private bitmap: GPURenderPipeline,
    private sampler: GPUSampler,
    private invalidate: () => void,
    private onFailure: (reason: string) => void,
  ) {
    void device.lost.then((info) => {
      if (!this.disposed) {
        this.failure = info.message || "WebGPU device lost";
        this.onFailure(this.failure);
      }
    });
    device.addEventListener("uncapturederror", (e) => {
      if (!this.disposed) {
        this.failure = (e as GPUUncapturedErrorEvent).error.message;
        this.onFailure(this.failure);
      }
    });
  }
  static async create(
    canvas: HTMLCanvasElement,
    invalidate: () => void,
    onFailure: (reason: string) => void,
  ) {
    if (!navigator.gpu) throw Error("WebGPU unavailable");
    const adapter = await navigator.gpu.requestAdapter({
      powerPreference: "high-performance",
    });
    if (!adapter) throw Error("No WebGPU adapter");
    const device = await adapter.requestDevice();
    try {
      const context = canvas.getContext("webgpu");
      if (!context) throw Error("WebGPU canvas unavailable");
      const format = navigator.gpu.getPreferredCanvasFormat();
      context.configure({ device, format, alphaMode: "premultiplied" });
      const blend: GPUBlendState = {
        color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
        alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
      };
      const make = async (code: string, vector: boolean) => {
        const shader = device.createShaderModule({ code });
        const info = await shader.getCompilationInfo();
        const errors = info.messages.filter((v) => v.type === "error");
        if (errors.length) throw Error(errors.map((v) => v.message).join("; "));
        return device.createRenderPipelineAsync({
          layout: "auto",
          vertex: {
            module: shader,
            entryPoint: "vert",
            buffers: vector
              ? [
                  {
                    arrayStride: 12,
                    attributes: [
                      { shaderLocation: 0, offset: 0, format: "float32x2" },
                      { shaderLocation: 1, offset: 8, format: "float32" },
                    ],
                  },
                ]
              : [],
          },
          fragment: {
            module: shader,
            entryPoint: "frag",
            targets: [{ format, blend }],
          },
          primitive: { topology: "triangle-list" },
        });
      };
      const [vector, texture, bitmap] = await Promise.all([
        make(vectorWGSL, true),
        make(textureWGSL, false),
        make(bitmapWGSL, false),
      ]);
      return new WebGpuRenderer(
        canvas,
        device,
        adapter,
        context,
        vector,
        texture,
        bitmap,
        device.createSampler({ magFilter: "linear", minFilter: "linear" }),
        invalidate,
        onFailure,
      );
    } catch (e) {
      device.destroy();
      throw e;
    }
  }
  dispose() {
    this.disposed = true;
    this.pendingBitmaps.clear();
    this.retryBitmaps.clear();
    this.visibleBitmaps.clear();
    this.bitmaps.clear();
    this.geometryCache.clear();
    this.context.unconfigure();
    this.device.destroy();
  }
  render(
    b: Board,
    index: SceneIndex,
    view: Camera,
    onReady: () => void,
  ): RendererStatus {
    if (this.disposed || this.failure)
      throw Error(this.failure || "WebGPU disposed");
    if (this.inFlight >= 2) {
      this.pendingFrame = true;
      return this.previous;
    }
    const d = this.device,
      z = view.zoom,
      origin = {
        x: view.width / 2 + view.pan.x - (b.width * z) / 2,
        y: view.height / 2 + view.pan.y - (b.height * z) / 2,
      };
    const directDpr = Math.min(2, window.devicePixelRatio || 1);
    const dpr = Math.min(
      directDpr,
      d.limits.maxTextureDimension2D / Math.max(view.width, view.height, 1),
      Math.sqrt(4_000_000 / Math.max(1, view.width * view.height)),
    );
    const w = Math.max(1, Math.floor(view.width * dpr)),
      h = Math.max(1, Math.floor(view.height * dpr));
    this.canvas.width !== w && (this.canvas.width = w);
    this.canvas.height !== h && (this.canvas.height = h);
    this.scratch.width !== w && (this.scratch.width = w);
    this.scratch.height !== h && (this.scratch.height = h);
    const draw = index
      .query({
        left: -origin.x / z,
        top: -origin.y / z,
        right: (view.width - origin.x) / z,
        bottom: (view.height - origin.y) / z,
      })
      .filter((s) => s.opacity > 0);
    const geometry = draw.map((s) => this.geometry(s, z));
    // Admit a stable visible working set to avoid cache thrashing under pressure.
    this.visibleBitmaps = new Set();
    let admittedBytes = 0;
    const blendScene = draw.some(
      (s) => s.appearance?.blend && s.appearance.blend !== "normal",
    );
    if (!blendScene)
      for (const s of draw) {
        if (!this.canBitmap(s) || this.visibleBitmaps.has(s.imageData!))
          continue;
        const key = s.imageData!;
        let bytes = this.imageSizes.get(key);
        if (bytes === undefined) {
          try {
            const h = imageDimensions(key);
            bytes = h && h.w > 0 && h.h > 0 ? h.w * h.h * 4 : Infinity;
          } catch {
            bytes = Infinity;
          }
          if (this.imageSizes.size >= 128)
            this.imageSizes.delete(this.imageSizes.keys().next().value!);
          this.imageSizes.set(key, bytes);
        }
        if (
          bytes > 16 * 1024 * 1024 ||
          admittedBytes + bytes > this.bitmaps.limit ||
          this.visibleBitmaps.size >= 48
        )
          continue;
        this.visibleBitmaps.add(key);
        admittedBytes += bytes;
      }
    const pins: string[] = [],
      bitmapTextures = draw.map((s) => {
        if (!this.canBitmap(s) || !this.visibleBitmaps.has(s.imageData!))
          return undefined;
        const key = s.imageData!,
          t = this.bitmaps.pin(key);
        if (t) pins.push(key);
        else this.queueBitmap(key);
        return t;
      });
    const cpu = draw.map((_, i) => !geometry[i] && !bitmapTextures[i]);
    let rasterRuns = 0;
    cpu.forEach((r, i) => {
      if (r && (i === 0 || !cpu[i - 1])) rasterRuns++;
    });
    const allRaster =
      draw.some(
        (s) => s.appearance?.blend && s.appearance.blend !== "normal",
      ) ||
      rasterRuns > 8 ||
      draw.length * floatsPerObject * 4 > d.limits.maxStorageBufferBindingSize;
    // Limit per-frame texture allocation. In complex scenes use a single accurate composite.
    const resources: FrameResource[] = [];
    const buffer = (v: Float32Array, usage: GPUBufferUsageFlags) => {
      const result = d.createBuffer({
        size: v.byteLength,
        usage: usage | GPUBufferUsage.COPY_DST,
        mappedAtCreation: true,
      });
      new Float32Array(result.getMappedRange()).set(v);
      result.unmap();
      resources.push(result);
      return result;
    };
    const encoder = d.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.context.getCurrentTexture().createView(),
          loadOp: "clear",
          storeOp: "store",
          clearValue: [0, 0, 0, 0],
        },
      ],
    });
    const c = this.scratch.getContext("2d")!;
    const clear = () => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, this.scratch.width, this.scratch.height);
      c.setTransform(dpr * z, 0, 0, dpr * z, dpr * origin.x, dpr * origin.y);
    };
    const composite = () => {
      const t = d.createTexture({
        size: [this.scratch.width, this.scratch.height],
        format: "rgba8unorm",
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
      resources.push(t);
      // Canvas2D supplies straight RGBA; upload premultiplied bytes explicitly.
      // This also works when external-image interoperability is unavailable (software GPUs).
      const pixels = c.getImageData(
        0,
        0,
        this.scratch.width,
        this.scratch.height,
      ).data;
      for (let i = 0; i < pixels.length; i += 4) {
        const a = pixels[i + 3] / 255;
        pixels[i] *= a;
        pixels[i + 1] *= a;
        pixels[i + 2] *= a;
      }
      d.queue.writeTexture(
        { texture: t },
        pixels,
        {
          bytesPerRow: this.scratch.width * 4,
          rowsPerImage: this.scratch.height,
        },
        [this.scratch.width, this.scratch.height],
      );
      pass.setPipeline(this.texture);
      pass.setBindGroup(
        0,
        d.createBindGroup({
          layout: this.texture.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: this.sampler },
            { binding: 1, resource: t.createView() },
          ],
        }),
      );
      pass.draw(3);
    };
    let direct = 0,
      raster = 0,
      directBitmaps = 0;
    try {
      clear();
      c.globalAlpha = b.backgroundOpacity ?? 1;
      c.fillStyle = b.background ?? "#fff";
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
      if (allRaster) {
        for (const s of draw) drawCanvasShape(c, s, onReady);
        composite();
        raster = draw.length;
      } else {
        composite();
        clear();
        const cam = buffer(
          new Float32Array([
            origin.x,
            origin.y,
            view.width,
            view.height,
            z,
            0,
            0,
            0,
          ]),
          GPUBufferUsage.UNIFORM,
        );
        for (let i = 0; i < draw.length; ) {
          if (bitmapTextures[i]) {
            const t = bitmapTextures[i]!;
            const start = i;
            while (i < draw.length && bitmapTextures[i] === t) i++;
            const count = i - start,
              data = new Float32Array(count * 8);
            for (let n = 0; n < count; n++) {
              const s = draw[start + n];
              data.set(
                [
                  s.x + s.w / 2,
                  s.y + s.h / 2,
                  s.w,
                  s.h,
                  s.appearance?.flipX ? -1 : 1,
                  s.appearance?.flipY ? -1 : 1,
                  (s.rotation * Math.PI) / 180,
                  s.opacity,
                ],
                n * 8,
              );
            }
            const u = buffer(data, GPUBufferUsage.STORAGE);
            pass.setPipeline(this.bitmap);
            pass.setBindGroup(
              0,
              d.createBindGroup({
                layout: this.bitmap.getBindGroupLayout(0),
                entries: [
                  { binding: 0, resource: { buffer: cam } },
                  { binding: 1, resource: { buffer: u } },
                  { binding: 2, resource: this.sampler },
                  { binding: 3, resource: t.createView() },
                ],
              }),
            );
            pass.draw(6, count);
            direct += count;
            directBitmaps += count;
            continue;
          }
          if (!geometry[i]) {
            while (i < draw.length && cpu[i]) {
              drawCanvasShape(c, draw[i++], onReady);
              raster++;
            }
            composite();
            clear();
            continue;
          }
          const start = i;
          let len = 0;
          while (i < draw.length && geometry[i]) {
            len += (geometry[i]!.vertices.length / 2) * 3;
            i++;
          }
          const data = new Float32Array((i - start) * floatsPerObject),
            verts = new Float32Array(len);
          let k = 0;
          for (let j = start; j < i; j++) {
            const g = geometry[j]!;
            data.set(g.data, (j - start) * floatsPerObject);
            for (let n = 0; n < g.vertices.length; n += 2) {
              verts[k++] = g.vertices[n];
              verts[k++] = g.vertices[n + 1];
              verts[k++] = j - start;
            }
            direct++;
          }
          const storage = buffer(data, GPUBufferUsage.STORAGE),
            vertex = buffer(verts, GPUBufferUsage.VERTEX);
          pass.setPipeline(this.vector);
          pass.setBindGroup(
            0,
            d.createBindGroup({
              layout: this.vector.getBindGroupLayout(0),
              entries: [
                { binding: 0, resource: { buffer: cam } },
                { binding: 1, resource: { buffer: storage } },
              ],
            }),
          );
          pass.setVertexBuffer(0, vertex);
          pass.draw(verts.length / 3);
        }
      }
      pass.end();
      d.queue.submit([encoder.finish()]);
      this.inFlight++;
      void d.queue.onSubmittedWorkDone().then(
        () => {
          this.inFlight--;
          for (const r of resources) r.destroy();
          for (const k of pins) this.bitmaps.unpin(k);
          if (this.retryBitmaps.size && !this.disposed) {
            this.retryBitmaps.clear();
            this.invalidate();
          }
          if (this.pendingFrame && !this.disposed) {
            this.pendingFrame = false;
            this.invalidate();
          }
        },
        () => {
          this.inFlight--;
          for (const r of resources) r.destroy();
          for (const k of pins) this.bitmaps.unpin(k);
          if (this.retryBitmaps.size && !this.disposed) {
            this.retryBitmaps.clear();
            this.invalidate();
          }
          if (this.pendingFrame && !this.disposed) {
            this.pendingFrame = false;
            this.invalidate();
          }
        },
      );
      this.previous = {
        backend: "WebGPU",
        direct,
        raster,
        textureCache: this.bitmaps.stats(
          this.pendingBitmaps.size + this.decoding,
          directBitmaps,
        ),
        ...(allRaster
          ? { reason: "Complex scene composited through Canvas2D" }
          : {}),
      };
      return this.previous;
    } catch (e) {
      for (const r of resources) r.destroy();
      for (const k of pins) this.bitmaps.unpin(k);
      throw e;
    }
  }
}
