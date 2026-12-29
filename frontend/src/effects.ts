import type { Appearance } from "./model";
export const colorEffects = {
  grayscale:
    "0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0",
  sepia:
    "0.393 0.769 0.189 0 0 0.349 0.686 0.168 0 0 0.272 0.534 0.131 0 0 0 0 0 1 0",
  invert: "-1 0 0 0 1 0 -1 0 0 1 0 0 -1 0 1 0 0 0 1 0",
} as const;
export type ColorEffect = keyof typeof colorEffects;
export const effectPresets: Record<string, Partial<Appearance>> = {
  "Clear effects": {
    blur: undefined,
    shadow: undefined,
    colorEffect: undefined,
  },
  "Soft shadow": {
    blur: 0,
    shadow: { x: 0, y: 8, blur: 24, color: "#000000", opacity: 0.32 },
  },
  "Deep shadow": {
    blur: 0,
    shadow: { x: 8, y: 16, blur: 36, color: "#000000", opacity: 0.55 },
  },
  "Hard offset": {
    blur: 0,
    shadow: { x: 6, y: 6, blur: 0, color: "#171717", opacity: 1 },
  },
  "Violet glow": {
    blur: 0,
    shadow: { x: 0, y: 0, blur: 26, color: "#9072ff", opacity: 0.8 },
  },
  "Cyan glow": {
    blur: 0,
    shadow: { x: 0, y: 0, blur: 22, color: "#00c8ff", opacity: 0.75 },
  },
  "Frosted blur": { blur: 12, shadow: undefined },
  Monochrome: { colorEffect: "grayscale" },
  Vintage: { colorEffect: "sepia" },
  Negative: { colorEffect: "invert" },
};
