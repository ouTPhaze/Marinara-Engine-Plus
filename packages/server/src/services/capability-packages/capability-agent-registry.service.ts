import {
  ADVANCED_HTML_AGENT_MANIFEST,
  GUIDED_REWRITE_AGENT_MANIFEST,
  replaceBuiltInAgentDefinitions,
  type BuiltInAgentManifest,
} from "@marinara-engine/shared";
import { capabilityPackageManager } from "./package-manager.service.js";

export async function initializeCapabilityAgentRegistry(): Promise<void> {
  await refreshCapabilityAgentRegistry();
}

export async function refreshCapabilityAgentRegistry(): Promise<readonly BuiltInAgentManifest[]> {
  const packaged = await capabilityPackageManager.agentDefinitions();
  // Plus patch: Advanced HTML and Guided Rewrite live in code, not in downloaded packages.
  const definitions: BuiltInAgentManifest[] = [...packaged];
  for (const manifest of [ADVANCED_HTML_AGENT_MANIFEST, GUIDED_REWRITE_AGENT_MANIFEST]) {
    if (!definitions.some((agent) => agent.id === manifest.id)) definitions.push(manifest);
  }
  replaceBuiltInAgentDefinitions(definitions);
  return definitions;
}
