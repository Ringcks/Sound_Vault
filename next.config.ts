import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.SOUNDVAULT_STANDALONE === "1" ? "standalone" : undefined,
  // Production uses Webpack to avoid Turbopack's CSS worker startup failure.
  webpack(config) {
    config.module.rules.push({
      test: /globals\.css$/,
      enforce: "pre",
      loader: "@tailwindcss/turbopack",
    });
    return config;
  },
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
