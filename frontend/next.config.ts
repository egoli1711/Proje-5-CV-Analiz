import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: [],
  experimental: {
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      const existing = config.externals;
      const sqliteExternal = (
        data: { request?: string },
        callback: (err?: Error | null, result?: string) => void
      ) => {
        if (data.request === "node:sqlite") {
          return callback(null, "commonjs node:sqlite");
        }
        return callback();
      };

      if (Array.isArray(existing)) {
        config.externals = [...existing, sqliteExternal];
      } else if (existing) {
        config.externals = [existing, sqliteExternal];
      } else {
        config.externals = [sqliteExternal];
      }
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
