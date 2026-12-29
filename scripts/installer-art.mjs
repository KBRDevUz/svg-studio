import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const out = fileURLToPath(
  new URL("../apps/desktop/src-tauri/installer/art/", import.meta.url),
);
mkdirSync(out, { recursive: true });
// 24-bit BMPs for the Windows NSIS and WiX UI. Original Studio brand geometry.
function bmp(name, width, height, side) {
  const row = Math.ceil((width * 3) / 4) * 4;
  const data = Buffer.alloc(54 + row * height);
  data.write("BM");
  data.writeUInt32LE(data.length, 2);
  data.writeUInt32LE(54, 10);
  data.writeUInt32LE(40, 14);
  data.writeInt32LE(width, 18);
  data.writeInt32LE(height, 22);
  data.writeUInt16LE(1, 26);
  data.writeUInt16LE(24, 28);
  data.writeUInt32LE(row * height, 34);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / height;
      const k = Math.max(0, 1 - Math.hypot((u - 0.85) * 1.2, (v - 0.35) * 1.4));
      const line =
        Math.abs(u + v * 0.65 - 1.12) < 0.014 ||
        Math.abs(u + v * 0.65 - 1.23) < 0.006;
      const red = 22 + 50 * k,
        green = 25 + 8 * k,
        blue = 33 + 7 * k;
      const a = line && (side || u > 0.64) ? 0.85 : 0;
      const offset = 54 + (height - 1 - y) * row + x * 3;
      data[offset] = Math.round(blue * (1 - a) + 112 * a);
      data[offset + 1] = Math.round(green * (1 - a) + 96 * a);
      data[offset + 2] = Math.round(red * (1 - a) + 255 * a);
    }
  writeFileSync(out + name, data);
}
bmp("nsis-header.bmp", 150, 57, false);
bmp("nsis-sidebar.bmp", 164, 314, true);
bmp("wix-banner.bmp", 493, 58, false);
bmp("wix-dialog.bmp", 493, 312, true);
