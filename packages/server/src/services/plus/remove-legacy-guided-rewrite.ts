// ──────────────────────────────────────────────
// Plus patch: remove the old Professor Mari "Guided Rewrite" pieces
// The custom agent (type `custom-guided-rewrite`, /rewrite slash command) and the "Rewrite Helper" panel extension
// were replaced by the built-in Guided Rewrite agent (shared/src/plus/guided-rewrite.ts). Runs on every start and
// does nothing once they are gone.
// ──────────────────────────────────────────────
import type { FastifyBaseLogger } from "fastify";
import { LEGACY_GUIDED_REWRITE_AGENT_TYPE, LEGACY_REWRITE_HELPER_EXTENSION_ID } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createPersonalExtensionsStorage } from "../extensions/personal-extension-storage.service.js";

export async function removeLegacyGuidedRewrite(db: DB, log: FastifyBaseLogger): Promise<void> {
  try {
    const agents = createAgentsStorage(db);
    const configs = (await agents.list()) as Array<{ id: string; type: string }>;
    for (const config of configs.filter((agent) => agent.type === LEGACY_GUIDED_REWRITE_AGENT_TYPE)) {
      await agents.remove(config.id);
      log.info("[plus] Removed the old custom Guided Rewrite agent (%s)", config.id);
    }
  } catch (error) {
    log.warn({ err: error }, "[plus] Could not remove the old custom Guided Rewrite agent");
  }
  try {
    const extensions = createPersonalExtensionsStorage(db);
    const existing = await extensions.getById(LEGACY_REWRITE_HELPER_EXTENSION_ID);
    if (existing) {
      await extensions.remove(LEGACY_REWRITE_HELPER_EXTENSION_ID);
      log.info("[plus] Removed the old Rewrite Helper extension");
    }
  } catch (error) {
    log.warn({ err: error }, "[plus] Could not remove the old Rewrite Helper extension");
  }
}
