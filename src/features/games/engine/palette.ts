/* Colours shared by the canvases and the SVG covers (CSS tokens: styles/brand.css). */
export const BOARD = "#123d2b";
export const WELL = "#1a4a35";
export const WELL_LIT = "#2b6a4d";
export const CREAM = "#f6efe0";
export const GOLD = "#e3a72f";
export const RED = "#c5402f";
export const GREEN = "#14704a";
export const SKY = "#dcebe2";

/** ruby, emerald, sapphire, topaz, amethyst, pearl */
export const GEMS = [
  "#d10f4c",
  "#11a86a",
  "#1d6fb8",
  "#e6a92a",
  "#8b3fd1",
  "#f1e6d4",
];

export const CONFETTI = [GREEN, GOLD, RED, "#8dbb9d", "#de8fa3", CREAM];

/** Mixes a hex colour towards white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number) {
  const to = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (to - c) * k);
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}
