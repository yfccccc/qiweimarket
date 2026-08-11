export type OriginalMaterialsPilotFixture = {
  project: { id: string; enterpriseId: string; key: string; name: string };
  knowledge: Array<{ id: string; name: string; type: "md" | "txt"; storageRef: string; sourcePath: string }>;
  cases: Array<{
    id: string;
    input: string;
    syntheticContext: Record<string, unknown>;
    expectedIntents: string[];
    forbiddenTerms: string[];
    forbiddenDomains: string[];
    severity: string;
    enabled: boolean;
  }>;
  hardGates: string[];
  syntheticOnly: true;
};

export function assertArenaPilotFixtureAllowed(): true;
export function createOriginalMaterialsPilotFixture(): OriginalMaterialsPilotFixture;
