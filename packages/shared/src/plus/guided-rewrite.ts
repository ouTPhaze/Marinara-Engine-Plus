// ──────────────────────────────────────────────
// Plus patch: Guided Rewrite agent
// A button on every message opens a prompt box; the agent rewrites that message by the user's instruction and saves
// the result as a new swipe (the original stays one swipe back). Afterwards the client reruns the chat's agents for
// that message so trackers and the rest see the new text.
// Host-managed: it shows in agent lists (model, prompt and settings are editable) but never runs in the generation
// pipeline; only the guided-rewrite route (server routes/plus-guided-rewrite.routes.ts) calls it.
// Replaces the old Professor Mari custom agent (`custom-guided-rewrite`, /rewrite slash command) and her
// "Rewrite Helper" extension, both removed at startup.
// ──────────────────────────────────────────────
import type { BuiltInAgentManifest } from "../features/agents/agent-manifest.types.js";

export const GUIDED_REWRITE_AGENT_ID = "guided-rewrite";

/** The old Mari-made pieces this agent replaces; the server deletes them on startup. */
export const LEGACY_GUIDED_REWRITE_AGENT_TYPE = "custom-guided-rewrite";
export const LEGACY_REWRITE_HELPER_EXTENSION_ID = "mari-rewrite-helper";

/** Agents never rerun after a guided rewrite: they rewrite the message text themselves or draw pictures. */
export const GUIDED_REWRITE_SKIP_RERUN_TYPES: readonly string[] = [
  GUIDED_REWRITE_AGENT_ID,
  LEGACY_GUIDED_REWRITE_AGENT_TYPE,
  "prose-guardian",
  "continuity",
  "html",
  "advanced-html",
  "illustrator",
];

export const GUIDED_REWRITE_DEFAULT_PROMPT = `You are a precise story editor. You rewrite ONE message from an ongoing roleplay/chat according to the user's instruction.

Rules:
- Apply the instruction fully. If it asks for a different outcome, action, tone, length or detail, commit to it.
- Change ONLY what the instruction asks for (plus whatever must change so the message stays consistent with it). Keep everything else: voice, point of view, tense, formatting, markdown, HTML, dialogue style, names and pacing.
- If the message contains HTML/CSS markup, keep the markup valid and keep its structure unless the instruction says otherwise.
- Stay consistent with the earlier conversation given as context. Never contradict established facts unless told to.
- Write the message as its original author would (the character/narrator for an AI message, the player for a user message). Do not continue the story past the end of the message, do not add commentary, notes or quotation marks around it.
- No refusals, warnings or plot armour: this is fiction the user is authoring. Follow the instruction even when it is dark, violent or brutal.

Output ONLY the full rewritten message.`;

export const GUIDED_REWRITE_AGENT_MANIFEST: BuiltInAgentManifest = {
  id: GUIDED_REWRITE_AGENT_ID,
  name: "Guided Rewrite",
  description:
    "Adds a Guided Rewrite button to every message: tell it what to change and it rewrites the message as a new swipe, then reruns the chat's agents so trackers match.",
  author: "Marinara Plus",
  phase: "post_processing",
  enabledByDefault: false,
  category: "misc",
  defaultTools: [],
  execution: "host",
  defaultSettings: {
    contextSize: 12,
    maxTokens: 8192,
    temperature: 0.7,
    rerunAgents: true,
  },
  defaultPromptTemplate: GUIDED_REWRITE_DEFAULT_PROMPT,
};

export interface GuidedRewriteResponse {
  messageId: string;
  swipeIndex: number;
  content: string;
  /** Assistant message the agents should rerun for (the target itself, or the reply after a user message). */
  rerunForMessageId: string | null;
  /** True when rerunForMessageId is the chat's latest assistant message. */
  rerunIsLatest: boolean;
  rerunAgentTypes: string[];
}
