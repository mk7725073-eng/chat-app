import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";
const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL as string).host;

// ponytail: inline scripts stay allowed, Next needs them without per-request nonces
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://${supabase}`,
  `media-src 'self' blob: https://${supabase}`,
  "font-src 'self'",
  `connect-src 'self' https://${supabase} wss://${supabase}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = Object.entries({
  "Content-Security-Policy": csp,
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
}).map(([key, value]) => ({ key, value }));

const nextConfig: NextConfig = {
  /* config options here */
  // the dev badge would sit on top of the app's own tab bar
  devIndicators: false,
  poweredByHeader: false,
  // the dev server would print what each action is called with: codes and tokens
  logging: { serverFunctions: false },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
