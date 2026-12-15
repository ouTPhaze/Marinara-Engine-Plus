// ──────────────────────────────────────────────
// Plus patch: Guided Rewrite
// POST /api/plus/guided-rewrite { chatId, messageId, instruction }
// Rewrites one message with the Guided Rewrite agent's model and prompt, saves it as a new swipe (the original stays
// one swipe back) and tells the client which agents to rerun for which assistant message.
// See shared/src/plus/guided-rewrite.ts.
// ──────────────────────────────────────────────
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  BUILT_IN_AGENTS,
  GUIDED_REWRITE_AGENT_ID,
  GUIDED_REWRITE_DEFAULT_PROMPT,
  GUIDED_REWRITE_SKIP_RERUN_TYPES,
  PROVIDERS,
  isAgentConfigDeleted,
  localAuthProviderBaseUrl,
  mergeBuiltInAgentSettings,
  parseAgentSettingsRecord,
  type GuidedRewriteResponse,
} from "@marinara-engine/shared";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { createLLMProvider } from "../services/llm/provider-registry.js";
import { isMessageHiddenFromAI } from "./generate/generate-route-utils.js";

const guidedRewriteSchema = z.object({
  chatId: z.string().min(1),
  messageId: z.string().min(1),
  instruction: z.string().trim().min(1).max(4000),
});

function httpError(statusCode: number, message: string) {
  return Object.assign(new Error(message), { statusCode });
}

function parseRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function numberSetting(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Strip one code fence or one pair of quotes that wraps the whole reply, and a stray "Rewritten message:" label. */
function cleanRewrite(text: string): string {
  let out = text.trim();
  const fence = out.match(/^```[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n?```$/);
  if (fence) out = fence[1]!.trim();
  out = out.replace(/^(?:rewritten message|rewrite|revised message)\s*:\s*\n?/i, "");
  return out.trim();
}

function frame(text: string, marker: string): string {
  // Keep message text from closing the frame early.
  return text.replace(new RegExp(`^${marker}`, "gm"), `${marker.slice(0, -1)} ${marker.slice(-1)}`);
}

export async function plusGuidedRewriteRoutes(app: FastifyInstance) {
  const agents = createAgentsStorage(app.db);
  const chats = createChatsStorage(app.db);
  const connections = createConnectionsStorage(app.db);
  const characters = createCharactersStorage(app.db);

  app.post("/guided-rewrite", async (req): Promise<GuidedRewriteResponse> => {
    const input = guidedRewriteSchema.parse(req.body);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw httpError(404, "Chat not found");
    const allMessages = await chats.listMessages(input.chatId);
    const targetIndex = allMessages.findIndex((message) => message.id === input.messageId);
    const target = allMessages[targetIndex];
    if (!target) throw httpError(404, "Message not found in this chat");
    if (!target.content.trim()) throw httpError(400, "This message has no text to rewrite");

    // The agent's own config (model, prompt, settings) if the user edited it; otherwise the built-in defaults.
    const config = (await agents.getByType(GUIDED_REWRITE_AGENT_ID)) as {
      connectionId?: string | null;
      promptTemplate?: string | null;
      settings?: unknown;
      enabled?: unknown;
    } | null;
    if (config && isAgentConfigDeleted(config.settings)) {
      throw httpError(400, "The Guided Rewrite agent was deleted. Restore it in Agents to use the button.");
    }
    if (config && (config.enabled === false || config.enabled === "false")) {
      throw httpError(400, "The Guided Rewrite agent is turned off in Agents.");
    }
    const settings = mergeBuiltInAgentSettings(GUIDED_REWRITE_AGENT_ID, config?.settings);
    const systemPrompt = config?.promptTemplate?.trim() || GUIDED_REWRITE_DEFAULT_PROMPT;
    const contextSize = numberSetting(settings.contextSize, 12, 0, 100);
    const maxTokens = numberSetting(settings.maxTokens, 8192, 256, 65536);
    const temperature = numberSetting(settings.temperature, 0.7, 0, 2);

    const conn = config?.connectionId
      ? await connections.getWithKey(config.connectionId)
      : ((await connections.getDefaultForAgents()) ?? null);
    if (!conn) {
      throw httpError(
        400,
        config?.connectionId
          ? "The Guided Rewrite agent's model is unavailable. Pick another in Agents → Guided Rewrite."
          : "No model for Guided Rewrite: pick one in Agents → Guided Rewrite, or set a default agents model.",
      );
    }
    let baseUrl = conn.baseUrl;
    if (!baseUrl) baseUrl = PROVIDERS[conn.provider as keyof typeof PROVIDERS]?.defaultBaseUrl ?? "";
    if (!baseUrl) baseUrl = localAuthProviderBaseUrl(conn.provider) ?? "";
    if (!baseUrl) throw httpError(400, "No base URL configured for the Guided Rewrite model");
    const provider = createLLMProvider(
      conn.provider,
      baseUrl,
      conn.apiKey,
      conn.maxContext,
      conn.openrouterProvider,
      conn.maxTokensOverride,
      conn.claudeFastMode === "true",
      conn.treatAsLocalEndpoint === "true",
      conn.defaultParameters,
      conn.id,
    );

    // Speaker names for the transcript.
    const nameCache = new Map<string, string>();
    const speakerName = async (message: (typeof allMessages)[number]): Promise<string> => {
      if (message.role === "user") return "User";
      if (message.role === "narrator" || message.role === "system") return "Narrator";
      const id = message.characterId;
      if (!id) return "Assistant";
      if (!nameCache.has(id)) {
        let name = "Assistant";
        try {
          const row = await characters.getById(id);
          const parsed = row ? (JSON.parse(row.data) as { name?: unknown }) : null;
          if (typeof parsed?.name === "string" && parsed.name.trim()) name = parsed.name.trim();
        } catch {
          /* keep the generic label */
        }
        nameCache.set(id, name);
      }
      return nameCache.get(id)!;
    };

    const earlier = allMessages
      .slice(0, targetIndex)
      .filter((message) => message.content.trim() && !isMessageHiddenFromAI(message))
      .slice(-contextSize);
    const transcript: string[] = [];
    for (const message of earlier) {
      transcript.push(`[${await speakerName(message)}]\n${message.content.trim()}`);
    }
    const author = await speakerName(target);
    const userContent =
      (transcript.length
        ? `Earlier conversation (context only, do not output):\n<<<CONTEXT\n${frame(transcript.join("\n\n"), "CONTEXT>>>")}\nCONTEXT>>>\n\n`
        : "") +
      `Message to rewrite (written by ${author}${target.role === "user" ? ", the player" : ""}):\n<<<MESSAGE\n${frame(
        target.content,
        "MESSAGE>>>",
      )}\nMESSAGE>>>\n\n` +
      `Instruction from the user: ${input.instruction}\n\nReturn the full rewritten message only.`;

    const result = await provider.chatComplete(
      [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
      { model: conn.model, temperature, maxTokens },
    );
    const rewritten = cleanRewrite(result.content ?? "");
    if (!rewritten) throw httpError(502, "The model returned an empty rewrite");

    const swipe = await chats.addSwipe(target.id, rewritten);
    req.log.info(
      "[plus] Guided Rewrite saved swipe %d on message %s (%d → %d chars)",
      swipe.index,
      target.id,
      target.content.length,
      rewritten.length,
    );

    // Which assistant message the agents should rerun for: the target, or the first reply after a user message.
    const anchor =
      target.role === "assistant"
        ? target
        : allMessages.slice(targetIndex + 1).find((message) => message.role === "assistant");
    const latestAssistant = [...allMessages].reverse().find((message) => message.role === "assistant");

    const metadata = parseRecord(chat.metadata);
    const activeAgentIds = Array.isArray(metadata.activeAgentIds)
      ? metadata.activeAgentIds.filter((id): id is string => typeof id === "string")
      : [];
    const rerunAgentTypes: string[] = [];
    if (anchor && !!metadata.enableAgents && settings.rerunAgents !== false) {
      const configs = (await agents.list()) as Array<{ type: string; phase?: string; settings?: unknown }>;
      for (const type of activeAgentIds) {
        if (GUIDED_REWRITE_SKIP_RERUN_TYPES.includes(type) || rerunAgentTypes.includes(type)) continue;
        const builtIn = BUILT_IN_AGENTS.find((agent) => agent.id === type);
        const custom = builtIn ? null : configs.find((agent) => agent.type === type);
        const phase = builtIn?.phase ?? custom?.phase;
        // Before-reply agents shape the next reply, not this one.
        if (phase === "pre_generation") continue;
        // Host/feature agents (Storyboard, packages) run their own workflows.
        if (builtIn?.execution === "host" || builtIn?.execution === "feature") continue;
        // A custom agent that rewrites message text would undo the user's rewrite.
        if (custom && parseAgentSettingsRecord(custom.settings).resultType === "text_rewrite") continue;
        // CYOA choices only matter on the newest reply.
        if (type === "cyoa" && anchor.id !== latestAssistant?.id) continue;
        rerunAgentTypes.push(type);
      }
    }

    return {
      messageId: target.id,
      swipeIndex: swipe.index,
      content: rewritten,
      rerunForMessageId: anchor?.id ?? null,
      rerunIsLatest: !!anchor && anchor.id === latestAssistant?.id,
      rerunAgentTypes,
    };
  });
}
