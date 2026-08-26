export type ReleaseIdentity = {
  service: "marketclaw";
  commit: string;
  buildId: string;
  releaseTag: string;
  source: "release-artifact";
};

const fullCommit = /^[0-9a-f]{40}$/;
const releaseTag = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/;

export function createReleaseIdentity(environment: NodeJS.ProcessEnv): ReleaseIdentity | null {
  const commit = environment.MARKETCLAW_BUILD_COMMIT?.trim() ?? "";
  const tag = environment.MARKETCLAW_RELEASE_TAG?.trim() ?? "";
  if (!fullCommit.test(commit) || !releaseTag.test(tag)) return null;
  return {
    service: "marketclaw",
    commit,
    buildId: commit.slice(0, 12),
    releaseTag: tag,
    source: "release-artifact"
  };
}

export const releaseIdentity = createReleaseIdentity({
  MARKETCLAW_BUILD_COMMIT: process.env.MARKETCLAW_BUILD_COMMIT,
  MARKETCLAW_RELEASE_TAG: process.env.MARKETCLAW_RELEASE_TAG
});
