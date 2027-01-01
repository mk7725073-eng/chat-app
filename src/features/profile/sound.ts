import { profile } from "./store";

/* All sounds are generated with Web Audio: no audio files needed. */
let actx: AudioContext | null = null;

/** Sound starts only after a tap; call this on each one. */
export function wakeAudio() {
  // iPhones also report "interrupted", after a call
  if (actx && actx.state !== "running") actx.resume().catch(() => {});
}

function ctx() {
  try {
    actx ??= new AudioContext();
    wakeAudio();
    return actx;
  } catch {
    return null;
  }
}

function tone(
  a: AudioContext,
  f: number,
  t: number,
  d: number,
  v: number,
  type: OscillatorType,
) {
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.value = f;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(v, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + d);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + d + 0.05);
}

/** [frequency, seconds] notes, played one after another. */
const SOUNDS = {
  tap: [[660, 0.05]],
  match: [
    [880, 0.08],
    [1320, 0.12],
  ],
  coin: [
    [988, 0.07],
    [1319, 0.18],
  ],
  star: [
    [1047, 0.1],
    [1568, 0.15],
  ],
  level: [
    [523, 0.1],
    [784, 0.1],
    [1047, 0.1],
    [1568, 0.35],
  ],
  win: [
    [523, 0.12],
    [659, 0.12],
    [784, 0.12],
    [1047, 0.3],
  ],
  lose: [
    [392, 0.15],
    [330, 0.15],
    [262, 0.3],
  ],
  bad: [[180, 0.15]],
  tick: [[1200, 0.04]],
  go: [
    [784, 0.12],
    [1568, 0.25],
  ],
};

export type Sound = keyof typeof SOUNDS;

export function sfx(type: Sound) {
  if (!profile.get().snd) return;
  const a = ctx();
  if (!a) return;
  try {
    let t = a.currentTime;
    for (const [f, d] of SOUNDS[type]) {
      tone(a, f, t, d, 0.12, type === "bad" ? "sawtooth" : "triangle");
      t += d * 0.9;
    }
  } catch {
    /* ignore */
  }
}

/* soft looping background music */
const NOTES = [
  523.25, 659.25, 783.99, 987.77, 880, 783.99, 659.25, 587.33, 523.25, 659.25,
  783.99, 880, 1046.5, 880, 783.99, 659.25,
];
const BASS = [130.81, 110, 174.61, 196];

export const music = {
  timer: null as ReturnType<typeof setInterval> | null,
  step: 0,
  on: false,
  start() {
    if (this.timer || !profile.get().music) return;
    const a = ctx();
    if (!a) return;
    this.on = true;
    this.timer = setInterval(() => {
      // notes for a sleeping player would pile up and all sound at once
      if (document.hidden || a.state !== "running") return;
      const t = a.currentTime;
      const bass = BASS[Math.floor(this.step / 8) % 4];
      if (this.step % 2 === 0 || Math.random() < 0.35)
        tone(a, NOTES[this.step % 16], t, 0.45, 0.022, "sine");
      if (this.step % 8 === 0) tone(a, bass, t, 2.4, 0.04, "triangle");
      if (this.step % 8 === 4) tone(a, bass * 1.5, t, 1.2, 0.018, "sine");
      this.step++;
    }, 280);
  },
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.on = false;
  },
  pause() {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  },
  resume() {
    if (this.on && !this.timer && profile.get().music) {
      this.on = false;
      this.start();
    }
  },
};
