import { describe, expect, it } from "vitest";
import { dayLabel, formatTime } from "./format";

const now = new Date(2026, 0, 15, 12, 0).getTime();

describe("chat times", () => {
  it("shows time today, then Yesterday, then the date", () => {
    expect(formatTime(new Date(2026, 0, 15, 9, 5).getTime(), now)).toBe(
      "09:05",
    );
    expect(formatTime(new Date(2026, 0, 14, 9, 5).getTime(), now)).toBe(
      "Yesterday",
    );
    expect(formatTime(new Date(2026, 0, 2).getTime(), now)).toBe("2/1/26");
    expect(dayLabel(now, now)).toBe("Today");
  });
});
