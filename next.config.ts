import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: [],
  // The offline retrieval fallback reads data/handbook.txt with fs at runtime.
  // Vercel's serverless bundler only traces imported modules, so include the
  // file explicitly or the fallback fails on a cold start / DB outage.
  outputFileTracingIncludes: {
    "/api/chat": ["./data/handbook.txt"],
  },
};

export default nextConfig;
