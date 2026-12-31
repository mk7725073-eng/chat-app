/* Draws a CatchSim in the original night look: emoji falling into a gold basket. */
import { Particles } from "../engine/particles";
import { quality } from "../engine/quality";
import { bake, fitCanvas } from "../engine/surface";
import {
  BASKET_W,
  type CatchSim,
  GROUND_Y,
  ITEM_SIZE,
  type Item,
  RIM_Y,
  WORLD,
} from "./sim";
import { EMOJI, type SpriteName, TINT } from "./sprites";

const EMOJI_FONT =
  '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
/** Room around an emoji so its glyph is never clipped. */
const SPRITE_SIZE = ITEM_SIZE * 1.3;
const BASKET_TOP = RIM_Y - 2;
const BASKET_H = 30;
const LABEL_TIME = 0.67;

interface Label {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
}

export class CatchScene {
  private ctx: CanvasRenderingContext2D | null;
  private scale = 1;
  private sprites = new Map<SpriteName, HTMLCanvasElement>();
  private backdrop: HTMLCanvasElement | null = null;
  private basket: HTMLCanvasElement | null = null;
  private particles = new Particles();
  private labels: Label[] = [];
  /** Positions (0..1) and size of the faint stars in the sky. */
  private dots = Array.from({ length: 26 }, () => [
    Math.random(),
    Math.random(),
    Math.random() * 1.1 + 0.4,
  ]);

  constructor(
    private canvas: HTMLCanvasElement,
    private sim: CatchSim,
  ) {
    this.ctx = canvas.getContext("2d");
  }

  /** True while effects are still playing out. */
  get busy() {
    return this.particles.count > 0 || this.labels.length > 0;
  }

  step(dt: number) {
    this.particles.step(dt);
    for (const l of this.labels) l.age += dt;
    if (this.labels.length && this.labels[0].age > LABEL_TIME)
      this.labels.shift();
  }

  private burst(b: Parameters<Particles["burst"]>[0]) {
    this.particles.burst({
      ...b,
      count: Math.ceil(b.count * quality().particles),
    });
  }

  private label(x: number, text: string, color: string) {
    this.labels.push({ x, y: RIM_Y - 20, text, color, age: 0 });
  }

  caught(item: Item) {
    this.label(item.x, `+${item.points}`, "#fff3c9");
    this.burst({
      x: item.x,
      y: RIM_Y - 4,
      count: 9,
      colors: [TINT[item.name], "#e6c068", "#ffffff"],
      shape: "dot",
      speed: 150,
      spread: 2,
      gravity: 420,
      size: 2.6,
      life: 0.5,
    });
  }

  boom(item: Item) {
    const { x } = item;
    const y = RIM_Y - 6;
    this.label(x, "-1 ❤️", "#ff8fa8");
    this.burst({
      x,
      y,
      count: 14,
      colors: ["#4a4560", "#6d6a7a", "#8b889a"],
      shape: "smoke",
      speed: 90,
      drag: 3,
      gravity: -40,
      size: 13,
      life: 0.9,
    });
    this.burst({
      x,
      y,
      count: 22,
      colors: ["#ffd23f", "#ff5a7a", "#ff9f1a"],
      shape: "shard",
      speed: 300,
      gravity: 420,
      drag: 1,
      size: 4.5,
      life: 0.7,
    });
  }

  dust(item: Item) {
    this.burst({
      x: item.x,
      y: GROUND_Y,
      count: item.bad ? 9 : 6,
      colors: ["#4b3a8a", "#6a55b5"],
      shape: "smoke",
      speed: 60,
      spread: 2.6,
      drag: 3,
      size: 5,
      life: 0.5,
    });
  }

  spark(x: number) {
    this.burst({
      x,
      y: RIM_Y,
      count: 5,
      colors: ["#f9e5a8", "#e6c068"],
      shape: "shard",
      speed: 120,
      spread: 2,
      gravity: 400,
      size: 2.5,
      life: 0.4,
    });
  }

  private rebuild() {
    const k = this.canvas.width / WORLD.w;
    this.scale = k;
    const px = Math.ceil(SPRITE_SIZE * k);
    this.sprites.clear();
    for (const name of Object.keys(EMOJI) as SpriteName[]) {
      this.sprites.set(
        name,
        bake(px, px, (c) => {
          c.font = `${ITEM_SIZE * k}px ${EMOJI_FONT}`;
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(EMOJI[name], px / 2, px / 2);
        }),
      );
    }
    const { width, height } = this.canvas;
    this.backdrop = bake(width, height, (c) => {
      const sky = c.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#2c1675");
      sky.addColorStop(1, "#0a0420");
      c.fillStyle = sky;
      c.fillRect(0, 0, width, height);
      c.fillStyle = "rgba(230,192,104,0.5)";
      for (const [x, y, r] of this.dots) {
        c.beginPath();
        c.arc(x * width, y * height * 0.8, r * k, 0, Math.PI * 2);
        c.fill();
      }
    });
    this.basket = bake(BASKET_W * k, BASKET_H * k, (c) => {
      c.scale(k, k);
      const gold = c.createLinearGradient(0, 0, BASKET_W, 0);
      gold.addColorStop(0, "#9c6d1d");
      gold.addColorStop(0.5, "#f9e5a8");
      gold.addColorStop(1, "#9c6d1d");
      c.fillStyle = gold;
      c.beginPath();
      c.moveTo(0, 2);
      c.lineTo(BASKET_W, 2);
      c.lineTo(BASKET_W * 0.86, BASKET_H);
      c.lineTo(BASKET_W * 0.14, BASKET_H);
      c.fill();
      c.fillStyle = "#4b23b5";
      c.fillRect(0, 0, BASKET_W, 5);
      c.fillStyle = "rgba(255,255,255,0.35)";
      c.fillRect(BASKET_W * 0.2, 10, BASKET_W * 0.6, 3);
    });
  }

  draw(alpha: number) {
    const { ctx, canvas, sim } = this;
    if (!ctx) return;
    if (fitCanvas(canvas) || !this.backdrop) this.rebuild();
    const k = this.scale;
    if (!this.backdrop || !this.basket) return;
    const mix = (a: number, b: number) => a + (b - a) * alpha;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.backdrop, 0, 0);

    for (const i of sim.items) {
      ctx.setTransform(k, 0, 0, k, mix(i.px, i.x) * k, mix(i.py, i.y) * k);
      ctx.rotate(mix(i.prot, i.rot));
      if (i.landed >= 0) ctx.globalAlpha = Math.max(0, 1 - i.landed * 2);
      const img = this.sprites.get(i.name);
      if (img)
        ctx.drawImage(
          img,
          -SPRITE_SIZE / 2,
          -SPRITE_SIZE / 2,
          SPRITE_SIZE,
          SPRITE_SIZE,
        );
      ctx.globalAlpha = 1;
    }

    // the basket leans from its foot and dips under each catch
    ctx.setTransform(
      k,
      0,
      0,
      k,
      mix(sim.basketPrev, sim.basket.x) * k,
      (BASKET_TOP + sim.dip.x + BASKET_H) * k,
    );
    ctx.rotate(sim.tilt.x);
    ctx.drawImage(this.basket, -BASKET_W / 2, -BASKET_H, BASKET_W, BASKET_H);

    ctx.setTransform(k, 0, 0, k, 0, 0);
    this.particles.draw(ctx);
    if (this.labels.length) {
      ctx.font = `700 15px ${getComputedStyle(canvas).fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const l of this.labels) {
        ctx.globalAlpha = Math.max(0, 1 - l.age * 1.5);
        ctx.fillStyle = l.color;
        ctx.fillText(
          l.text,
          Math.max(28, Math.min(WORLD.w - 28, l.x)),
          l.y - l.age * 40,
        );
      }
      ctx.globalAlpha = 1;
    }
  }
}
