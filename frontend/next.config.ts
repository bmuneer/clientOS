import type { NextConfig } from "next";

const judgingOnly = process.env.CLIENTOS_JUDGING_ONLY === "true";
const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async redirects() {
    return judgingOnly ? [{ source: "/", destination: "/agent-a-thon", permanent: false }] : [];
  },
  async rewrites() {
    if (judgingOnly) return [];
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_INTERNAL_URL || "http://127.0.0.1:8000"}/api/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};
export default config;
