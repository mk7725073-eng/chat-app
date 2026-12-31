import { describe, expect, it } from "vitest";
import { type Attempts, failed, secondsLeft } from "./lockout";

describe("lockout", () => {
  it("locks on the 5th failure and doubles after that", () => {
    let a: Attempts = { n: 0 };
    for (let i = 0; i < 4; i++) a = failed(a, 0);
    expect(secondsLeft(a, 0)).toBe(0);
    a = failed(a, 0);
    expect(secondsLeft(a, 0)).toBe(30);
    a = failed(a, 0);
    expect(secondsLeft(a, 0)).toBe(60);
    expect(secondsLeft(a, 61_000)).toBe(0);
  });
});
