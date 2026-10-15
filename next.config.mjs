/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.MARKETCLAW_NEXT_DIST_DIR || ".next",
  agentRules: false,
  reactStrictMode: true,
  serverExternalPackages: ["officeparser", "xlsx", "fflate", "pdfjs-dist"],
  turbopack: {
    root: process.cwd()
  },
  experimental: {
    cpus: 1,
    workerThreads: false
  },
  env: {
    MARKETCLAW_BUILD_COMMIT: process.env.MARKETCLAW_BUILD_COMMIT?.trim() || "",
    MARKETCLAW_RELEASE_TAG: process.env.MARKETCLAW_RELEASE_TAG?.trim() || ""
  }
};

const configuredCommit = process.env.MARKETCLAW_BUILD_COMMIT?.trim() || "";
const configuredReleaseTag = process.env.MARKETCLAW_RELEASE_TAG?.trim() || "";
const validCommit = /^[0-9a-f]{40}$/.test(configuredCommit);
const validReleaseTag = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/.test(configuredReleaseTag);
if (process.env.MARKETCLAW_RELEASE_BUILD_REQUIRED === "true" && (!validCommit || !validReleaseTag)) {
  throw new Error("Release builds require an injected full commit and release tag");
}
if (validCommit && validReleaseTag) nextConfig.generateBuildId = async () => configuredCommit.slice(0, 12);

export default nextConfig;
