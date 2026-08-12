/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.MARKETCLAW_NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  experimental: {
    cpus: 1,
    workerThreads: false
  }
};

export default nextConfig;
