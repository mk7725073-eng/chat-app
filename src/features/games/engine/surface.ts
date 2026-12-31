import { quality } from "./quality";

/** Matches a canvas to its CSS size at device sharpness; returns true when it changed. */
export function fitCanvas(canvas: HTMLCanvasElement) {
  const dpr = Math.min(window.devicePixelRatio || 1, quality().maxDpr);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (!w || (canvas.width === w && canvas.height === h)) return false;
  canvas.width = w;
  canvas.height = h;
  return true;
}

/** Real pixels per CSS pixel of a fitted canvas. */
export const scaleOf = (canvas: HTMLCanvasElement) =>
  canvas.width / (canvas.clientWidth || 1);

/** Draws once into an offscreen canvas, so each frame only copies pixels. */
export function bake(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  return canvas;
}
