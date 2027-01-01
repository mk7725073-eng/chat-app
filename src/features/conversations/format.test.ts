import { describe, expect, it } from "vitest";
import {
  dayLabel,
  fileKind,
  formatSize,
  formatTime,
  matches,
  previewText,
} from "./format";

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

describe("message previews", () => {
  const preview = (type: string, name = "a.bin", text = "") =>
    previewText({ text, deleted: false, file: { name, type, size: 1 } });

  it("names the kind of file, or shows its caption", () => {
    expect(preview("image/jpeg")).toBe("📷 Photo");
    expect(preview("image/jpeg", "a.jpg", "Naya design")).toBe(
      "📷 Naya design",
    );
    expect(preview("video/mp4")).toBe("🎥 Video");
    expect(preview("audio/webm", "voice-message.webm")).toBe(
      "🎤 Voice message",
    );
    expect(preview("audio/mpeg", "song.mp3")).toBe("🎵 song.mp3");
    expect(preview("application/pdf", "bill.pdf")).toBe("📄 bill.pdf");
  });
  it("shows nothing of a deleted message", () => {
    expect(previewText({ text: "", file: null, deleted: true })).toContain(
      "delete",
    );
  });
  it("never treats a scriptable type as an image", () => {
    expect(fileKind("image/svg+xml")).toBe("document");
    expect(fileKind("text/html")).toBe("document");
  });
  it("formats sizes and searches file names", () => {
    expect([500, 2048, 5.5 * 1024 ** 2].map(formatSize)).toEqual([
      "500 B",
      "2 KB",
      "5.5 MB",
    ]);
    const file = { name: "Bill-12.pdf", type: "application/pdf", size: 1 };
    expect(matches({ text: "", file }, "bill")).toBe(true);
    expect(matches({ text: "", file: null }, "bill")).toBe(false);
  });
});
