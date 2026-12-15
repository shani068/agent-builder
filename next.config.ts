import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep dev manifests outside the files Cursor locks on Windows.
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
