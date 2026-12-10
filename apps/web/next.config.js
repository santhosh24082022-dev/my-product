/* global process */
const API_URL = process.env.API_URL ?? "http://localhost:8000";

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next", // lets a test build live beside a running dev server
  transpilePackages: ["@repo/ui", "@repo/types", "@repo/config", "@repo/api-client"],
  // Same-origin API: the browser talks to /api/*, Next forwards it to FastAPI.
  // This keeps the httpOnly session cookie first-party and removes the need for CORS.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_URL}/api/:path*` },
      { source: "/uploads/:path*", destination: `${API_URL}/uploads/:path*` }, // product images
    ];
  },
};

export default nextConfig;
