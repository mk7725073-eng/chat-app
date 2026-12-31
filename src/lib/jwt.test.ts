import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signToken, verifyToken } from "./jwt";

const newKey = () =>
  generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({
    format: "jwk",
  });
const key = newKey();
const now = 1_800_000_000_000;
const token = signToken(key, "user-1", "session-1", 60, now);

describe("jwt", () => {
  it("returns the claims of a token it signed", () => {
    expect(verifyToken(key, token, now)).toMatchObject({
      sub: "user-1",
      sid: "session-1",
      role: "authenticated",
      iat: now / 1000,
    });
  });

  it("refuses an expired token", () => {
    expect(verifyToken(key, token, now + 61_000)).toBeNull();
  });

  it("refuses a changed, unsigned or foreign token", () => {
    const [head, , signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ sub: "user-2", exp: now }),
    ).toString("base64url");
    expect(verifyToken(key, `${head}.${forged}.${signature}`, now)).toBeNull();
    expect(verifyToken(key, `${head}.${forged}.`, now)).toBeNull();
    expect(verifyToken(newKey(), token, now)).toBeNull();
    expect(verifyToken(key, "junk", now)).toBeNull();
  });
});
