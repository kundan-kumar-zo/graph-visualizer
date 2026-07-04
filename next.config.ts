import type { NextConfig } from "next";

// Two supported deploy modes:
//
// 1. Default (local dev, Vercel, Cloudflare Pages, Netlify) — a normal
//    Next.js app served from the root. No env vars needed.
//
// 2. Static export for GitHub Pages — set STATIC_EXPORT=true and
//    NEXT_PUBLIC_BASE_PATH=/<repo-name> so all asset URLs get prefixed.
//    Only the GH Pages workflow sets these.

const isStaticExport = process.env.STATIC_EXPORT === "true";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(isStaticExport
    ? {
        output: "export" as const,
        basePath,
        assetPrefix: basePath,
        trailingSlash: true,
        images: {
          // Static export can't run the built-in image optimizer.
          unoptimized: true,
        },
      }
    : {}),
};

export default nextConfig;
