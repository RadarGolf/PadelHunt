import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Room for a full-size character layer uploaded in Admin > Wardrobe.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // Character art: the names carry a hash of the picture, so a phone never needs to ask for one twice.
  async headers() {
    return [
      {
        source: "/character/v2/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
    ];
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
