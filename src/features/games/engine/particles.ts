export type ParticleShape = "shard" | "paper" | "dot" | "smoke";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  rot: number;
  spin: number;
  size: number;
  age: number;
  life: number;
  color: string;
  shape: ParticleShape;
}

export interface Burst {
  x: number;
  y: number;
  count: number;
  colors: string[];
  shape: ParticleShape;
  /** Launch speed; each particle gets 40-100% of it. */
  speed: number;
  /** Centre direction in radians (default straight up) and total spread. */
  angle?: number;
  spread?: number;
  gravity?: number;
  drag?: number;
  size: number;
  life: number;
}

export const POOL_SIZE = 300;

const blank = (): Particle => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  gravity: 0,
  drag: 0,
  rot: 0,
  spin: 0,
  size: 0,
  age: 0,
  life: 0,
  color: "",
  shape: "dot",
});

/** Fixed pool: the first `count` entries are alive, so play allocates nothing. */
export class Particles {
  count = 0;
  private pool = Array.from({ length: POOL_SIZE }, blank);

  burst(b: Burst) {
    const angle = b.angle ?? -Math.PI / 2;
    const spread = b.spread ?? Math.PI * 2;
    for (let i = 0; i < b.count && this.count < POOL_SIZE; i++) {
      const p = this.pool[this.count++];
      const a = angle + (Math.random() - 0.5) * spread;
      const speed = b.speed * (0.4 + Math.random() * 0.6);
      p.x = b.x;
      p.y = b.y;
      p.vx = Math.cos(a) * speed;
      p.vy = Math.sin(a) * speed;
      p.gravity = b.gravity ?? 0;
      p.drag = b.drag ?? 0;
      p.rot = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 16;
      p.size = b.size * (0.6 + Math.random() * 0.6);
      p.age = 0;
      p.life = b.life * (0.7 + Math.random() * 0.5);
      p.color = b.colors[Math.floor(Math.random() * b.colors.length)];
      p.shape = b.shape;
    }
  }

  step(dt: number) {
    for (let i = this.count - 1; i >= 0; i--) {
      const p = this.pool[i];
      p.age += dt;
      if (p.age >= p.life) {
        // swap with the last live one
        this.count--;
        this.pool[i] = this.pool[this.count];
        this.pool[this.count] = p;
        continue;
      }
      const keep = Math.max(0, 1 - p.drag * dt);
      p.vx *= keep;
      p.vy = p.vy * keep + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (let i = 0; i < this.count; i++) {
      const p = this.pool[i];
      const t = p.age / p.life;
      ctx.globalAlpha =
        p.shape === "smoke" ? 0.5 * (1 - t) : Math.min(1, (1 - t) * 2.5);
      ctx.fillStyle = p.color;
      if (p.shape === "dot" || p.shape === "smoke") {
        ctx.beginPath();
        ctx.arc(
          p.x,
          p.y,
          p.shape === "smoke"
            ? p.size * (0.6 + t * 1.4)
            : p.size * (1 - t * 0.6),
          0,
          7,
        );
        ctx.fill();
        continue;
      }
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === "shard") {
        const s = p.size * (1 - t * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.8, s * 0.6);
        ctx.lineTo(-s * 0.7, s * 0.5);
        ctx.fill();
      } else {
        // paper turns over as it falls
        const w = p.size * Math.cos(p.age * 9 + p.spin);
        ctx.fillRect(-w / 2, -p.size * 0.8, w, p.size * 1.6);
      }
      ctx.rotate(-p.rot);
      ctx.translate(-p.x, -p.y);
    }
    ctx.globalAlpha = 1;
  }
}
