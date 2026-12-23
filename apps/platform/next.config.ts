import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  // pino (via @igs/observability) must stay a Node require, not bundled (thread-stream workers)
  // pg and @simplewebauthn/server: staff sign-in with @asafarim/app-auth (STAFF_AUTH_MODE=app-auth), as in
  // apps/web: bundled, @simplewebauthn/server's @peculiar/x509 loses its `reflect-metadata` side-effect import
  // pdfkit (invoices, igs-pharma#309): loaded by Node from node_modules, like the ones above
  serverExternalPackages: ["pino", "thread-stream", "pg", "@simplewebauthn/server", "pdfkit"],

  // HTML responses get the full policy (CSP nonce, HSTS, …) from src/proxy.ts (T-011). This only
  // covers what the proxy matcher skips (_next/static, files with an extension).
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [{ key: "X-Content-Type-Options", value: "nosniff" }],
      },
    ];
  },

  // "Field intake" was renamed "Customer invitations": old bookmarks and links keep working
  async redirects() {
    return [{ source: "/field-intake", destination: "/customer-invitations", permanent: true }];
  },

  images: {
    remotePatterns: [],
  },
};

export default config;
