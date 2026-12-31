/* Draws the Match Blast board and runs its motion. Knows nothing about scoring. */
import { GameLoop } from "../engine/loop";
import { GOLD } from "../engine/palette";
import { Particles } from "../engine/particles";
import { quality } from "../engine/quality";
import { bake, fitCanvas, scaleOf } from "../engine/surface";
import {
  type Body,
  bodyAtRest,
  isGone,
  makeBody,
  popProgress,
  stepBodies,
} from "./board-physics";
import { drawGem, GEM_SHADES } from "./gem-art";
import { type Grid, SIZE } from "./logic";

export type Cell = [row: number, col: number];

interface Label {
  x: number;
  y: number;
  text: string;
  age: number;
}

const LABEL_TIME = 0.8;
const GROUND = "#100833";

export class BoardView {
  selected: Cell | null = null;
  /** Keyboard cursor, shown only while the board has key focus. */
  cursor: Cell | null = null;

  private bodies: Body[] = [];
  private byId = new Map<number, Body>();
  private particles = new Particles();
  private labels: Label[] = [];
  private waiting: { ready: () => boolean; done: () => void }[] = [];
  private sprites: HTMLCanvasElement[] = [];
  private backdrop: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null;
  private loop = new GameLoop(
    (dt) => this.step(dt),
    (alpha) => this.draw(alpha),
  );
  private observer = new ResizeObserver(() => this.wake());

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d");
    this.observer.observe(canvas);
  }

  destroy() {
    this.loop.stop();
    this.observer.disconnect();
  }
  wake() {
    this.loop.wake();
  }

  /** Makes the drawn gems match the grid. New gems drop in from their start row. */
  sync(grid: Grid, mode: "fall" | "spring") {
    const seen = new Set<number>();
    for (const row of grid) {
      for (const gem of row) {
        if (!gem) continue;
        seen.add(gem.id);
        let body = this.byId.get(gem.id);
        if (!body) {
          body = makeBody(gem.id, gem.t, gem.r, gem.c, gem.start);
          this.byId.set(gem.id, body);
          this.bodies.push(body);
        }
        body.type = gem.t;
        if (body.row !== gem.r || body.col !== gem.c || mode === "spring")
          body.mode = mode;
        body.row = gem.r;
        body.col = gem.c;
      }
    }
    this.bodies = this.bodies.filter(
      (b) => seen.has(b.id) || !this.byId.delete(b.id),
    );
    this.wake();
  }

  settled() {
    return this.until(() => this.bodies.every(bodyAtRest));
  }

  /** Breaks the gems in `cells`; resolves once they are gone. */
  pop(cells: Cell[], combo: number) {
    const hit = this.bodies.filter((b) =>
      cells.some(([r, c]) => b.row === r && b.col === c),
    );
    const cell = this.cell;
    const { particles } = quality();
    for (const b of hit) {
      b.popped = 0;
      this.particles.burst({
        x: (b.col + 0.5) * cell,
        y: (b.row + 0.5) * cell,
        count: Math.ceil((7 + Math.min(combo, 4)) * particles),
        colors: GEM_SHADES[b.type],
        shape: "shard",
        speed: cell * 5,
        gravity: cell * 16,
        drag: 1.2,
        size: cell * 0.11,
        life: 0.65,
      });
    }
    this.wake();
    return this.until(() => hit.every(isGone));
  }

  label(text: string, row: number, col: number) {
    this.labels.push({ x: col + 0.5, y: row + 0.5, text, age: 0 });
    this.wake();
  }

  /** Pulls a gem towards a neighbour by up to one cell; the neighbour makes room. */
  drag([r, c]: Cell, dr: number, dc: number) {
    const held = this.at(r, c);
    if (!held) return;
    const horizontal = Math.abs(dc) > Math.abs(dr);
    const limit = (v: number, at: number) =>
      Math.max(at > 0 ? -1 : 0, Math.min(at < SIZE - 1 ? 1 : 0, v));
    const x = horizontal ? limit(dc, c) : 0;
    const y = horizontal ? 0 : limit(dr, r);
    for (const b of this.bodies) {
      const side = horizontal
        ? b.row === r && b.col === c + Math.sign(x)
        : b.col === c && b.row === r + Math.sign(y);
      const pull = b === held ? 1 : side && x + y !== 0 ? -1 : 0;
      if (!pull) {
        if (b.mode === "held") b.mode = "spring";
        continue;
      }
      b.mode = "held";
      b.x.x = b.col + x * pull;
      b.y.x = b.row + y * pull;
      b.x.v = b.y.v = 0;
    }
    this.wake();
  }

  /** Lets go of dragged gems; springs carry them to their cells. */
  release() {
    for (const b of this.bodies) if (b.mode === "held") b.mode = "spring";
    this.wake();
  }

  private at(r: number, c: number) {
    return this.bodies.find((b) => b.row === r && b.col === c && b.popped < 0);
  }

  private get cell() {
    return this.canvas.clientWidth / SIZE;
  }

  private until(ready: () => boolean) {
    this.wake();
    return new Promise<void>((done) => this.waiting.push({ ready, done }));
  }

  private step(dt: number) {
    stepBodies(this.bodies, dt);
    this.particles.step(dt);
    for (const l of this.labels) l.age += dt;
    if (this.labels.length && this.labels[0].age > LABEL_TIME)
      this.labels.shift();
  }

  private rebuild(cell: number) {
    this.sprites = GEM_SHADES.map((_, type) =>
      bake(cell, cell, (ctx) => {
        ctx.translate(cell / 2, cell / 2);
        drawGem(ctx, type, cell * 0.84);
      }),
    );
    this.backdrop = bake(cell * SIZE, cell * SIZE, (ctx) => {
      ctx.fillStyle = GROUND;
      ctx.fillRect(0, 0, cell * SIZE, cell * SIZE);
      ctx.fillStyle = "rgba(255,255,255,0.04)";
      for (let i = 1; i < SIZE * SIZE; i += 2)
        ctx.fillRect(
          (i % SIZE) * cell,
          Math.floor(i / SIZE) * cell,
          cell,
          cell,
        );
    });
  }

  private draw(alpha: number) {
    const { ctx, canvas } = this;
    if (!ctx) return false;
    if (fitCanvas(canvas) || !this.backdrop) this.rebuild(canvas.width / SIZE);
    const cell = canvas.width / SIZE;
    const scale = scaleOf(canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.backdrop) ctx.drawImage(this.backdrop, 0, 0);

    const frame = (at: Cell, color: string, width: number) => {
      const w = width * scale;
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.roundRect(
        at[1] * cell + w,
        at[0] * cell + w,
        cell - w * 2,
        cell - w * 2,
        cell * 0.13,
      );
      ctx.stroke();
    };
    for (const b of this.bodies) {
      if (isGone(b)) continue;
      const x = b.px + (b.x.x - b.px) * alpha + 0.5;
      const y = b.py + (b.y.x - b.py) * alpha + 0.5;
      if (y < -0.5) continue;
      let size = 1;
      let turn = 0;
      let alpha2 = 1;
      let glow = false;
      if (b.popped >= 0) {
        // spins away to nothing
        const t = popProgress(b);
        size = 1 - t;
        turn = t * 2.1;
        alpha2 = 1 - t;
      } else if (this.selected?.[0] === b.row && this.selected[1] === b.col) {
        size = 1.15;
        glow = true;
      } else if (b.mode === "held") {
        size = 1.1;
      }
      const flat = Math.max(-0.2, Math.min(0.25, b.squash.x));
      ctx.setTransform(1, 0, 0, 1, x * cell, (y + flat * 0.36) * cell);
      if (turn) ctx.rotate(turn);
      ctx.scale(size * (1 + flat * 0.7), size * (1 - flat));
      ctx.globalAlpha = alpha2;
      ctx.shadowColor = glow ? "#ffffff" : "transparent";
      ctx.shadowBlur = glow ? 6 * scale : 0;
      ctx.drawImage(this.sprites[b.type], -cell / 2, -cell / 2, cell, cell);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    if (this.cursor) frame(this.cursor, GOLD, 3);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.particles.draw(ctx);
    this.drawLabels(ctx, cell / scale);

    // resolved after drawing, so the last frame of a move is always seen
    const ready = this.waiting.filter((w) => w.ready());
    if (ready.length) {
      this.waiting = this.waiting.filter((w) => !ready.includes(w));
      for (const w of ready) w.done();
    }
    return (
      this.waiting.length > 0 ||
      this.particles.count > 0 ||
      this.labels.length > 0 ||
      this.bodies.some(
        (b) =>
          !bodyAtRest(b) ||
          Math.abs(b.squash.x) > 0.004 ||
          Math.abs(b.squash.v) > 0.05,
      )
    );
  }

  private drawLabels(ctx: CanvasRenderingContext2D, cell: number) {
    if (!this.labels.length) return;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${cell * 0.4}px ${getComputedStyle(this.canvas).fontFamily}`;
    for (const { x, y, text, age } of this.labels) {
      const t = age / LABEL_TIME;
      const grow = Math.min(1, t * 6);
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - t) * 3);
      const half = (text.length * cell * 0.27) / 2 / cell;
      ctx.translate(
        Math.max(half, Math.min(SIZE - half, x)) * cell,
        (y - t * 0.8) * cell,
      );
      ctx.scale(0.6 + grow * 0.4, 0.6 + grow * 0.4);
      ctx.fillStyle = "#fff3c9";
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  }
}
