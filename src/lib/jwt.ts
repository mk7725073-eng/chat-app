/* ES256 tokens for our own sign-in. Server only: it uses node:crypto. */
import {
  createPrivateKey,
  createPublicKey,
  type JsonWebKey,
  sign,
  verify,
} from "node:crypto";

export type SigningKey = JsonWebKey & { kid?: string };

export interface Claims {
  sub: string;
  /** The server-side session; the token dies with it. */
  sid: string;
  role: "authenticated";
  aud: "authenticated";
  iat: number;
  exp: number;
}

const part = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

export function signToken(
  jwk: SigningKey,
  sub: string,
  sid: string,
  seconds: number,
  now = Date.now(),
) {
  const iat = Math.floor(now / 1000);
  const claims: Claims = {
    sub,
    sid,
    role: "authenticated",
    aud: "authenticated",
    iat,
    exp: iat + seconds,
  };
  const body = `${part({ alg: "ES256", kid: jwk.kid, typ: "JWT" })}.${part(claims)}`;
  const signature = sign("sha256", Buffer.from(body), {
    key: createPrivateKey({ key: jwk, format: "jwk" }),
    dsaEncoding: "ieee-p1363",
  });
  return `${body}.${signature.toString("base64url")}`;
}

/** The claims of an unexpired token signed with this key, else null. */
export function verifyToken(
  jwk: SigningKey,
  token: string,
  now = Date.now(),
): Claims | null {
  const [head, payload, signature, extra] = token.split(".");
  if (!signature || extra !== undefined) return null;
  // the algorithm is fixed here; the token's own header is never trusted
  const genuine = verify(
    "sha256",
    Buffer.from(`${head}.${payload}`),
    {
      key: createPublicKey({ key: jwk, format: "jwk" }),
      dsaEncoding: "ieee-p1363",
    },
    Buffer.from(signature, "base64url"),
  );
  if (!genuine) return null;
  const claims: Claims = JSON.parse(
    Buffer.from(payload, "base64url").toString(),
  );
  return claims.exp * 1000 > now ? claims : null;
}
