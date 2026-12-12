import {
  ADVANCED_HTML_AGENT_ID,
  ADVANCED_HTML_AGENT_MANIFEST,
  replaceBuiltInAgentDefinitions,
  type BuiltInAgentManifest,
} from "@marinara-engine/shared";
import { capabilityPackageManager } from "./package-manager.service.js";

export async function initializeCapabilityAgentRegistry(): Promise<void> {
  await refreshCapabilityAgentRegistry();
}

export async function refreshCapabilityAgentRegistry(): Promise<readonly BuiltInAgentManifest[]> {
  const packaged = await capabilityPackageManager.agentDefinitions();
  // Plus patch: Advanced HTML lives in code, not in a downloaded package.
  const definitions = packaged.some((agent) => agent.id === ADVANCED_HTML_AGENT_ID)
    ? packaged
    : [...packaged, ADVANCED_HTML_AGENT_MANIFEST];
  replaceBuiltInAgentDefinitions(definitions);
  return definitions;
}
