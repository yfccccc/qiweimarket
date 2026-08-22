/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.MARKETCLAW_NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  turbopack: {
    root: process.cwd()
  },
  experimental: {
    cpus: 1,
    workerThreads: false
  }
};

const configuredBuildId = process.env.MARKETCLAW_BUILD_ID?.trim();
if (configuredBuildId) nextConfig.generateBuildId = async () => configuredBuildId;

export default nextConfig;
