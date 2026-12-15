// ──────────────────────────────────────────────
// Message actions: which ones sit on the bar, and in what order
//
// A message shows its pinned actions in the saved order, then a More button with every other action that applies to
// it, in the order below. Each chat mode keeps its own pins (synced, so every device agrees). The ids are what the
// setting stores, so renaming one drops it from everyone's pins.
// ──────────────────────────────────────────────

export type MessageActionMode = "roleplay" | "conversation";

/** Every Roleplay action, in the order More lists them. */
export const ROLEPLAY_MESSAGE_ACTION_IDS = [
  "copy",
  "edit",
  "regenerate",
  "guidedRewrite", // Plus patch
  "delete",
  "translate",
  "speak",
  "voice",
  "rewrite",
  "marks",
  "conversationStart",
  "hideFromAi",
  "peekPrompt",
  "storedGuidance",
  "reasoning",
  "branch",
  "cloneScene",
] as const;

/** Every Conversation action, in the order More lists them. */
export const CONVERSATION_MESSAGE_ACTION_IDS = [
  "reply",
  "react",
  "copy",
  "edit",
  "regenerate",
  "guidedRewrite", // Plus patch
  "translate",
  "speak",
  "voice",
  "marks",
  "hideFromAi",
  "peekPrompt",
  "storedGuidance",
  "reasoning",
  "branch",
  "delete",
  // The texting layout of a Roleplay surface (ChatMessage) also offers these.
  "rewrite",
  "conversationStart",
  "cloneScene",
] as const;

export type MessageActionPins = Record<MessageActionMode, string[]>;

export const MESSAGE_ACTION_IDS: Record<MessageActionMode, readonly string[]> = {
  roleplay: ROLEPLAY_MESSAGE_ACTION_IDS,
  conversation: CONVERSATION_MESSAGE_ACTION_IDS,
};

export const DEFAULT_MESSAGE_ACTION_PINS: MessageActionPins = {
  roleplay: ["copy", "edit", "regenerate", "guidedRewrite", "peekPrompt", "reasoning", "branch", "delete"],
  conversation: ["reply", "react", "copy", "edit", "regenerate", "guidedRewrite", "peekPrompt", "reasoning", "branch"],
};

// Plus patch: Guided Rewrite starts on the bar even for pins saved before it existed. Unpinning it stores this
// marker instead, so it stays in More from then on.
const GUIDED_REWRITE_ACTION_ID = "guidedRewrite";
const GUIDED_REWRITE_UNPINNED_MARKER = "!guidedRewrite";

function withGuidedRewritePin(pins: string[]): string[] {
  if (pins.includes(GUIDED_REWRITE_ACTION_ID) || pins.includes(GUIDED_REWRITE_UNPINNED_MARKER)) return pins;
  const after = pins.indexOf("regenerate");
  const next = [...pins];
  next.splice(after < 0 ? next.length : after + 1, 0, GUIDED_REWRITE_ACTION_ID);
  return next;
}

function normalizeModePins(mode: MessageActionMode, value: unknown): string[] {
  // A mode never saved keeps the defaults; an empty list is a choice (everything in More) and stays empty.
  if (!Array.isArray(value)) return [...DEFAULT_MESSAGE_ACTION_PINS[mode]];
  const known = MESSAGE_ACTION_IDS[mode];
  const pins: string[] = [];
  for (const id of value) {
    if (typeof id === "string" && (known.includes(id) || id === GUIDED_REWRITE_UNPINNED_MARKER) && !pins.includes(id))
      pins.push(id);
  }
  return withGuidedRewritePin(pins);
}

/** Reads saved pins: unknown ids and repeats go, a missing mode gets its defaults. */
export function normalizeMessageActionPins(value: unknown): MessageActionPins {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    roleplay: normalizeModePins("roleplay", record.roleplay),
    conversation: normalizeModePins("conversation", record.conversation),
  };
}

/** Splits the actions that apply to one message into the bar (saved order) and More (canonical order). */
export function splitMessageActions<T extends { id: string }>(
  mode: MessageActionMode,
  available: readonly T[],
  pins: readonly string[],
): { bar: T[]; more: T[] } {
  const byId = new Map(available.map((action) => [action.id, action]));
  const bar = pins.flatMap((id) => {
    const action = byId.get(id);
    return action ? [action] : [];
  });
  const order = MESSAGE_ACTION_IDS[mode];
  const rank = (id: string) => {
    const index = order.indexOf(id);
    return index < 0 ? order.length : index;
  };
  const more = available.filter((action) => !pins.includes(action.id)).sort((a, b) => rank(a.id) - rank(b.id));
  return { bar, more };
}

/** Pins an action at the end of the bar, or unpins it. */
export function toggleMessageActionPin(pins: readonly string[], id: string): string[] {
  if (id === GUIDED_REWRITE_ACTION_ID) {
    // Plus patch: remember an unpin, or normalizing would put it straight back.
    const rest = pins.filter((pinned) => pinned !== id && pinned !== GUIDED_REWRITE_UNPINNED_MARKER);
    return pins.includes(id) ? [...rest, GUIDED_REWRITE_UNPINNED_MARKER] : [...rest, id];
  }
  return pins.includes(id) ? pins.filter((pinned) => pinned !== id) : [...pins, id];
}

/**
 * Moves pinned action `id` among the pins this message shows (`visible`, in bar order) to insertion point `to`
 * (0 = first, visible.length = last; the drop and Alt+arrow both count before removing it). Pins this message doesn't
 * show keep their slots, so reordering on one message never shuffles actions another message shows.
 */
export function reorderMessageActionPins(
  pins: readonly string[],
  visible: readonly string[],
  id: string,
  to: number,
): string[] {
  const from = visible.indexOf(id);
  if (from < 0) return [...pins];
  const order = visible.filter((pinned) => pinned !== id);
  const at = Math.max(0, Math.min(to > from ? to - 1 : to, order.length));
  order.splice(at, 0, id);
  let next = 0;
  return pins.map((pinned) => (visible.includes(pinned) ? order[next++]! : pinned));
}
