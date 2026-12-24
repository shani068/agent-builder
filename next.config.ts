import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir:
    process.platform === "win32" && process.env.NODE_ENV === "development"
      ? "node_modules/.cache/next"
      : ".next",
  experimental: {
    agentFeedback: true,
  },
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
