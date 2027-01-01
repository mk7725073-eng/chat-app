import { afterEach, beforeEach, expect, it, vi } from "vitest";

let state: string;
let notes: number;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  state = "suspended";
  notes = 0;
  const param = {
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  };
  class FakeAudio {
    currentTime = 0;
    destination = {};
    get state() {
      return state;
    }
    resume = async () => {};
    createGain = () => ({ gain: param, connect() {} });
    createOscillator() {
      notes++;
      return {
        frequency: {},
        connect: (next: unknown) => next,
        start() {},
        stop() {},
      };
    }
  }
  vi.stubGlobal("AudioContext", FakeAudio);
  vi.stubGlobal("document", { hidden: false });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("queues no music while the phone has not allowed sound yet", async () => {
  const { music } = await import("./sound");
  music.start();
  vi.advanceTimersByTime(10_000);
  expect(notes).toBe(0);
  state = "running";
  vi.advanceTimersByTime(3000);
  expect(notes).toBeGreaterThan(0);
  music.stop();
});
