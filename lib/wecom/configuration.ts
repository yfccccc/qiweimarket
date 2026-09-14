export class WecomConfigurationError extends Error {
  constructor(message = "WeCom third-party configuration is unavailable") {
    super(message);
    this.name = "WecomConfigurationError";
  }
}

function required(name: string) {
  const value = process.env[name]?.trim() ?? "";
  if (!value) throw new WecomConfigurationError();
  return value;
}

export function thirdPartyConfiguration() {
  const suiteId = required("WECOM_SUITE_ID");
  return {
    suiteId,
    suiteSecret: required("WECOM_SUITE_SECRET"),
    appOrigin: new URL(required("WECOM_APP_ORIGIN")).origin
  };
}

export function configuredSuiteId() {
  return process.env.WECOM_SUITE_ID?.trim() || "";
}
