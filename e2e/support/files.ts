/* Test files made on the spot, so none are kept in the repository. */
import { deflateSync } from "node:zlib";
import type { Page } from "@playwright/test";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = 0xffffffff;
  for (const byte of body) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length);
  body.copy(out, 4);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
}

/** A PNG of one colour; `padding` extra bytes make it as big as wanted. */
export function png(width: number, height: number, padding = 0) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width);
  head.writeUInt32BE(height, 4);
  head.set([8, 2], 8);
  const row = Buffer.alloc(1 + width * 3, 120);
  row[0] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    ...(padding ? [chunk("prVt", Buffer.alloc(padding))] : []),
    chunk("IDAT", deflateSync(Buffer.concat(Array(height).fill(row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export const photo = (name = "photo.png", width = 3000, height = 2000) => ({
  name,
  mimeType: "image/png",
  buffer: png(width, height),
});

export const pdf = (name = "Bill 12 (final).pdf") => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n% zztest\n%%EOF\n"),
});

/** A short recording, made by the browser itself. */
export async function clip(page: Page) {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 120;
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
    const rec = new MediaRecorder(canvas.captureStream(15), {
      mimeType: "video/webm",
    });
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => parts.push(e.data);
    const stopped = new Promise((done) => {
      rec.onstop = done;
    });
    rec.start();
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? "red" : "gold";
      ctx.fillRect(0, 0, 160, 120);
      await new Promise((r) => setTimeout(r, 70));
    }
    rec.stop();
    await stopped;
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });
  return {
    name: "clip.webm",
    mimeType: "video/webm",
    buffer: Buffer.from(bytes),
  };
}
