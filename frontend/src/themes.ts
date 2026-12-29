export type Palette = {
  chrome: string;
  panel: string;
  surface: string;
  canvas: string;
  field: string;
  border: string;
  hover: string;
  text: string;
  muted: string;
  accent: string;
  gridDot: string;
};
type Theme = {
  id: string;
  name: string;
  mode: "dark" | "light";
  palette: Palette;
};
const make = (
  id: string,
  name: string,
  mode: Theme["mode"],
  colors: string[],
): Theme => {
  const [
    chrome,
    panel,
    surface,
    canvas,
    field,
    border,
    hover,
    text,
    muted,
    accent,
    gridDot,
  ] = colors.map((c) => "#" + c);
  return {
    id,
    name,
    mode,
    palette: {
      chrome,
      panel,
      surface,
      canvas,
      field,
      border,
      hover,
      text,
      muted,
      accent,
      gridDot,
    },
  };
};
export const themes = [
  make("dark", "Graphite", "dark", [
    "111318",
    "191c23",
    "222630",
    "30343e",
    "14171e",
    "343944",
    "2b303a",
    "f3f4f7",
    "a2aab9",
    "ff8194",
    "4c5260",
  ]),
  make("onyx", "Onyx", "dark", [
    "09090b",
    "111113",
    "19191c",
    "202024",
    "0b0b0e",
    "323238",
    "242429",
    "f4f4f5",
    "a1a1aa",
    "e5e5e5",
    "404047",
  ]),
  make("slate", "Slate", "dark", [
    "131a23",
    "1b2430",
    "263445",
    "334257",
    "111923",
    "394b60",
    "304055",
    "edf3fa",
    "a6b7ca",
    "9ec5fc",
    "50647d",
  ]),
  make("ocean", "Deep ocean", "dark", [
    "091923",
    "112735",
    "18394b",
    "1e4256",
    "0a1e2a",
    "2f5364",
    "264453",
    "eef8fb",
    "9fbecb",
    "51d6e6",
    "416677",
  ]),
  make("forest", "Forest", "dark", [
    "101c17",
    "172820",
    "20392b",
    "2e4436",
    "101f17",
    "354e3e",
    "284233",
    "eff7ef",
    "a8c1ac",
    "8be0a0",
    "46624e",
  ]),
  make("violet", "Amethyst", "dark", [
    "181120",
    "21192c",
    "31253c",
    "3e304c",
    "191222",
    "4b3a56",
    "3c2c49",
    "f7f0fb",
    "c3b3d0",
    "d6a6ff",
    "614e73",
  ]),
  make("ember", "Ember", "dark", [
    "221510",
    "2e2019",
    "3d2d24",
    "4b3b30",
    "241811",
    "584337",
    "49362a",
    "fff3e9",
    "d4b9a6",
    "ffbb79",
    "73594a",
  ]),
  make("light", "Porcelain", "light", [
    "f8f9fb",
    "edf0f5",
    "ffffff",
    "d5dbe6",
    "ffffff",
    "cdd4df",
    "dfe5ee",
    "202532",
    "5c6575",
    "b52547",
    "a7b2c3",
  ]),
  make("paper", "Paper", "light", [
    "fffdf8",
    "f4f1e9",
    "ffffff",
    "e3ded4",
    "fffdf9",
    "d3cdc0",
    "e9e2d6",
    "28231e",
    "6b6153",
    "8b4d12",
    "b7ad9b",
  ]),
  make("mist", "Blue mist", "light", [
    "f3f8fd",
    "e8f1fa",
    "ffffff",
    "d7e6f4",
    "ffffff",
    "b9cddd",
    "d9e8f6",
    "1b3144",
    "4b6378",
    "155b9c",
    "a1bdd2",
  ]),
  make("mint", "Mint", "light", [
    "f4faf6",
    "e9f2ec",
    "ffffff",
    "d7e6da",
    "ffffff",
    "bed2c3",
    "dcebe0",
    "20392a",
    "4e6857",
    "176b3d",
    "a6c2ae",
  ]),
  make("contrast", "High contrast", "dark", [
    "000000",
    "090909",
    "151515",
    "202020",
    "000000",
    "a8a8a8",
    "333333",
    "ffffff",
    "dedede",
    "f4dc59",
    "8f8f8f",
  ]),
] as const;
export type ThemeId = string;
export const isTheme = (value: unknown): value is ThemeId =>
  typeof value === "string" &&
  (value === "system" || themes.some((t) => t.id === value));
export const themeFor = (id: ThemeId, systemLight = false) =>
  themes.find(
    (t) => t.id === (id === "system" ? (systemLight ? "light" : "dark") : id),
  ) ?? themes[0];
export const isHex = (v: unknown): v is string =>
  typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
export function luminance(hex: string) {
  const channels = [1, 3, 5]
    .map((n) => parseInt(hex.slice(n, n + 2), 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
export function contrastRatio(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function mixColor(a: string, b: string, percent: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(
          parseInt(a.slice(i, i + 2), 16) * (1 - percent) +
            parseInt(b.slice(i, i + 2), 16) * percent,
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function themeTokens(
  id: ThemeId,
  systemLight: boolean,
  customAccent: string,
) {
  const t = themeFor(id, systemLight),
    p = t.palette;
  const source = isHex(customAccent) ? customAccent : p.accent;
  // Preserve a readable focus/label color on both very light and very dark themes.
  let accent = source;
  for (let i = 0; i < 20 && contrastRatio(accent, p.panel) < 4.5; i++)
    accent = mixColor(accent, p.text, 0.12);
  const primaryText =
    contrastRatio(source, "#000000") >= contrastRatio(source, "#ffffff")
      ? "#000000"
      : "#ffffff";
  return {
    mode: t.mode,
    variables: {
      "--chrome": p.chrome,
      "--panel": p.panel,
      "--surface": p.surface,
      "--canvas": p.canvas,
      "--field": p.field,
      "--border": p.border,
      "--hover": p.hover,
      "--text": p.text,
      "--muted": p.muted,
      "--accent": accent,
      "--accent-bg": mixColor(p.panel, accent, 0.25),
      "--selected": mixColor(p.panel, accent, 0.16),
      "--grid-dot": p.gridDot,
      "--primary-bg": source,
      "--primary-text": primaryText,
    },
  };
}
