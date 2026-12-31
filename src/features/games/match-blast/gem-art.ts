/* The six gems of the original game: a shape, three shades and a soft shine. */

type Point = [number, number];

interface GemStyle {
  /** Outline in a 0..100 box; none means a circle. */
  shape?: Point[];
  /** Light, body and dark shade. */
  shades: [string, string, string];
  /** Size within the box. */
  size?: number;
}

/** ruby, emerald, sapphire, topaz, amethyst, pearl */
const STYLES: GemStyle[] = [
  {
    shape: [
      [50, 2],
      [98, 50],
      [50, 98],
      [2, 50],
    ],
    shades: ["#ff9fbd", "#d10f4c", "#6e0024"],
  },
  {
    shape: [
      [30, 2],
      [70, 2],
      [98, 30],
      [98, 70],
      [70, 98],
      [30, 98],
      [2, 70],
      [2, 30],
    ],
    shades: ["#9ff7cb", "#11a86a", "#05502f"],
  },
  { shades: ["#cbe9ff", "#1d6fb8", "#0a2f5c"] },
  {
    shape: [
      [25, 4],
      [75, 4],
      [99, 50],
      [75, 96],
      [25, 96],
      [1, 50],
    ],
    shades: ["#fff1b8", "#e6a92a", "#8a5a0c"],
  },
  {
    shape: [
      [50, 4],
      [97, 92],
      [3, 92],
    ],
    shades: ["#ecd2ff", "#8b3fd1", "#3d1170"],
  },
  { shades: ["#ffffff", "#f1e6d4", "#b9a68a"], size: 0.84 },
];

/** Light, body and dark shade of each gem, for the pieces it breaks into. */
export const GEM_SHADES = STYLES.map((s) => s.shades);

/** Draws one gem centred on the origin in a square of side `box`. */
export function drawGem(
  ctx: CanvasRenderingContext2D,
  type: number,
  box: number,
) {
  const { shape, shades, size = 1 } = STYLES[type];
  const side = box * size;
  const at = (percent: number) => (percent / 100 - 0.5) * side;
  ctx.save();
  ctx.beginPath();
  if (shape) {
    for (const [x, y] of shape) ctx.lineTo(at(x), at(y));
    ctx.closePath();
  } else ctx.arc(0, 0, side / 2, 0, Math.PI * 2);

  // round gems shade from a point near the top left, cut ones along the diagonal
  const fill = shape
    ? ctx.createLinearGradient(at(0), at(0), at(100), at(100))
    : ctx.createRadialGradient(at(35), at(30), 0, at(35), at(30), side * 0.95);
  fill.addColorStop(0, shades[0]);
  fill.addColorStop(0.55, shades[1]);
  fill.addColorStop(1, shades[2]);
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.clip();
  ctx.filter = "blur(1px)";
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.ellipse(at(35), at(27), side * 0.13, side * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
