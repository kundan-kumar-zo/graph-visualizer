import type { NextConfig } from "next";

// When deploying to GitHub Pages at https://<user>.github.io/<repo>,
// all assets need to be prefixed with `/<repo>`. The GitHub Actions
// workflow sets NEXT_PUBLIC_BASE_PATH to the repo name; leave it unset
// for local dev and hosts like Vercel that serve at the root.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "export",
  basePath,
  assetPrefix: basePath,
  trailingSlash: true,
  images: {
    // Static export can't run the built-in image optimizer.
    unoptimized: true,
  },
};

export default nextConfig;
