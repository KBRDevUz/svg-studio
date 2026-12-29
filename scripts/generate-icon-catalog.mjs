// Build an offline, data-only catalog from the locked Lucide dependency.
// Only known static SVG primitives/attributes are allowed into the editor.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { icons } from "lucide-react";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
const require = createRequire(import.meta.url);
const pkg = require.resolve("lucide-react/package.json");
const allowed = {
  path: ["d"],
  circle: ["cx", "cy", "r", "fill"],
  ellipse: ["cx", "cy", "rx", "ry"],
  rect: ["x", "y", "width", "height", "rx", "ry"],
  line: ["x1", "y1", "x2", "y2"],
  polygon: ["points"],
  polyline: ["points"],
};
const items = Object.entries(icons)
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([name, Icon]) => {
    const svg = renderToStaticMarkup(createElement(Icon));
    const body = svg.slice(svg.indexOf(">") + 1, -6);
    const nodes = [];
    let consumed = "";
    for (const m of body.matchAll(
      /<([a-z]+)((?: [a-z0-9-]+="[^"]*")*)><\/\1>/g,
    )) {
      const [, tag, raw] = m;
      if (!Object.hasOwn(allowed, tag))
        throw Error("Unexpected icon node: " + tag);
      const attrs = {};
      for (const [, key, value] of raw.matchAll(/ ([a-z0-9-]+)="([^"]*)"/g)) {
        if (!allowed[tag].includes(key))
          throw Error("Unexpected icon attribute: " + key);
        if (
          !(key === "fill"
            ? value === "currentColor"
            : /^[-+\d.eE,\sMmLlHhVvCcSsQqTtAaZz]*$/.test(value))
        )
          throw Error("Unexpected icon value: " + value);
        attrs[key] = value;
      }
      consumed += m[0];
      nodes.push([tag, attrs]);
    }
    if (!nodes.length || consumed !== body)
      throw Error("Invalid icon markup: " + name);
    return {
      id: name
        .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
        .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
        .toLowerCase(),
      nodes,
    };
  });
if (
  new Set(items.map((i) => i.id)).size !== items.length ||
  items.length < 1500
)
  throw Error("Unexpected icon catalog");
const license =
  readFileSync(join(dirname(pkg), "LICENSE"), "utf8") +
  `\nFeather portions — MIT License\nCopyright (c) 2013-2022 Cole Bemis\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.\n`;
const out = new URL("../frontend/src/generated/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(
  new URL("iconCatalog.json", out),
  JSON.stringify({
    version: JSON.parse(readFileSync(pkg, "utf8")).version,
    license,
    items,
  }),
);
writeFileSync(
  new URL("../frontend/public/icon-license.txt", import.meta.url),
  license,
);
console.log("Offline icon catalog: " + items.length + " icons");
