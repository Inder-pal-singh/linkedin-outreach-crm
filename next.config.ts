import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second dev server (e.g. for testing) use its own build folder without clobbering the main one.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
