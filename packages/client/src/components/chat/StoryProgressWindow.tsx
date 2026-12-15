// ──────────────────────────────────────────────
// Plus patch: Story Progress window
// The "Story Progress Tracker" custom agent writes its status (Tier, Phase, Next Phase, …) into the chat's custom
// tracker fields, which used to show only inside the tracker editor. This gives it its own button in the chat's
// top-right control row that unfolds into a window with the current status; minimizing folds it back into the
// button. Every field is editable here, and Re-roll reruns just this agent on the latest reply.
// The agent is found by name ("Story Progress Tracker") or by `plusStoryProgress: true` in its settings, and the
// window shows only in chats that have it switched on.
// ──────────────────────────────────────────────
import { useMemo, useState } from "react";
import { Check, Pencil, Route, RefreshCw, X } from "lucide-react";
import type { CustomTrackerField } from "@marinara-engine/shared";
import { useAgentConfigs, type AgentConfigRow } from "../../hooks/use-agents";
import { useGameStatePatcher } from "../../hooks/use-game-state-patcher";
import { useGenerate } from "../../hooks/use-generate";
import { useGameStateStore } from "../../stores/game-state.store";
import { useAgentStore } from "../../stores/agent.store";
import { useChatStore } from "../../stores/chat.store";
import { cn } from "../../lib/utils";
import { ChatControlWindow } from "./ChatControlWindow";

export const STORY_PROGRESS_WINDOW_ID = "control:plus-story-progress";
export const STORY_PROGRESS_AGENT_NAME = "Story Progress Tracker";

/** The agent's fields, in the order the window shows them. Any other custom tracker fields are left alone. */
const STORY_FIELDS = [
  "Tier",
  "Phase",
  "Phase Description",
  "Next Phase",
  "Next Phase Description",
  "Last Beat",
  "Modification Goal",
  "Resistance",
] as const;
type StoryField = (typeof STORY_FIELDS)[number];
const LONG_FIELDS = new Set<StoryField>(["Phase Description", "Next Phase Description"]);

function isStoryProgressAgent(agent: AgentConfigRow): boolean {
  if (agent.name.trim().toLowerCase() === STORY_PROGRESS_AGENT_NAME.toLowerCase()) return true;
  try {
    return JSON.parse(agent.settings || "{}")?.plusStoryProgress === true;
  } catch {
    return false;
  }
}

/** The Story Progress agent's type when it is switched on in this chat, else null. */
export function useStoryProgressAgentType(enabledAgentTypes: Set<string>): string | null {
  const { data: agents = [] } = useAgentConfigs();
  return useMemo(() => {
    const agent = agents.find((candidate) => isStoryProgressAgent(candidate) && enabledAgentTypes.has(candidate.type));
    return agent?.type ?? null;
  }, [agents, enabledAgentTypes]);
}

function readFields(fields: CustomTrackerField[]): Record<StoryField, string> {
  const out = {} as Record<StoryField, string>;
  for (const name of STORY_FIELDS) {
    const match = fields.find((field) => field.name.trim().toLowerCase() === name.toLowerCase());
    out[name] = match?.value?.trim() ?? "";
  }
  return out;
}

/** "Phase 3/5 — …" → 3 of 5. */
function readPhaseProgress(phase: string): { current: number; total: number } | null {
  const match = phase.match(/(\d+)\s*\/\s*(\d+)/);
  if (!match) return null;
  const current = Number(match[1]);
  const total = Number(match[2]);
  return total > 0 && current >= 0 ? { current: Math.min(current, total), total } : null;
}

export function StoryProgressWindow({
  chatId,
  agentType,
  slot,
  phoneSlot,
  isStreaming,
}: {
  chatId: string;
  agentType: string;
  slot: number;
  phoneSlot: number;
  isStreaming: boolean;
}) {
  const gameState = useGameStateStore((s) => (s.current?.chatId === chatId ? s.current : null));
  const refreshing = useGameStateStore((s) => s.isRefreshing);
  const agentsBusy = useAgentStore((s) => s.processingChatIds.includes(chatId));
  const { patchPlayerStats } = useGameStatePatcher(chatId, "plus-story-progress");
  const { retryAgents } = useGenerate();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<StoryField, string> | null>(null);
  const [rerolling, setRerolling] = useState(false);

  const storedFields = gameState?.playerStats?.customTrackerFields;
  const allFields: CustomTrackerField[] = Array.isArray(storedFields) ? storedFields : [];
  const values = readFields(allFields);
  const hasStatus = STORY_FIELDS.some((name) => values[name]);
  const progress = readPhaseProgress(values.Phase);
  const busy = isStreaming || agentsBusy || refreshing || rerolling;
  const resistance = values.Resistance;
  const resisting = !!resistance && !/^(none|no|n\/a|-)$/i.test(resistance);

  const startEdit = () => {
    setDraft({ ...values });
    setEditing(true);
  };
  const saveEdit = () => {
    if (!draft) return;
    // Keep every other custom tracker field as it is; replace or add ours in place.
    const next = allFields.map((field) => ({ ...field }));
    for (const name of STORY_FIELDS) {
      const value = draft[name].trim();
      const index = next.findIndex((field) => field.name.trim().toLowerCase() === name.toLowerCase());
      if (index >= 0) next[index] = { ...next[index]!, value };
      else if (value) next.push({ name, value });
    }
    patchPlayerStats("customTrackerFields", next);
    setEditing(false);
    setDraft(null);
  };
  const reroll = async () => {
    if (busy || useChatStore.getState().abortControllers.has(chatId)) return;
    setRerolling(true);
    try {
      await retryAgents(chatId, [agentType]);
    } finally {
      setRerolling(false);
    }
  };

  const inputClass =
    "w-full rounded-md border border-[var(--border)] bg-[var(--secondary)] px-2 py-1 text-xs text-[var(--foreground)] outline-none focus:border-[var(--primary)]/50";

  return (
    <ChatControlWindow
      id={STORY_PROGRESS_WINDOW_ID}
      title="Story Progress"
      icon={<Route size={14} />}
      slot={slot}
      phoneSlot={phoneSlot}
      width={340}
      height={380}
      helpTarget="agent-controls"
      bubbleBadge={
        resisting ? (
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--destructive,#e5484d)]" />
        ) : undefined
      }
    >
      <div className="flex flex-col gap-2.5 p-3 text-xs">
        <div className="flex items-center gap-1.5">
          {editing ? (
            <>
              <button
                type="button"
                onClick={saveEdit}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--primary)] px-2 py-1 text-[0.6875rem] font-semibold text-[var(--primary-foreground)]"
              >
                <Check size={12} /> Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraft(null);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[0.6875rem] text-[var(--muted-foreground)]"
              >
                <X size={12} /> Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={startEdit}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[0.6875rem] text-[var(--muted-foreground)] hover:text-[var(--foreground)] disabled:opacity-50"
              >
                <Pencil size={12} /> Edit
              </button>
              <button
                type="button"
                onClick={() => void reroll()}
                disabled={busy}
                title="Rerun the Story Progress Tracker on the latest reply"
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[0.6875rem] text-[var(--muted-foreground)] hover:text-[var(--foreground)] disabled:opacity-50"
              >
                <RefreshCw size={12} className={cn(rerolling && "animate-spin")} /> Re-roll
              </button>
            </>
          )}
          {busy && !editing && (
            <span className="ml-auto text-[0.625rem] text-[var(--muted-foreground)]">Updating…</span>
          )}
        </div>

        {editing && draft ? (
          <div className="flex flex-col gap-2">
            {STORY_FIELDS.map((name) => (
              <label key={name} className="flex flex-col gap-0.5">
                <span className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  {name}
                </span>
                {LONG_FIELDS.has(name) ? (
                  <textarea
                    rows={2}
                    value={draft[name]}
                    onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
                    className={cn(inputClass, "resize-y leading-relaxed")}
                  />
                ) : (
                  <input
                    type="text"
                    value={draft[name]}
                    onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
                    className={inputClass}
                  />
                )}
              </label>
            ))}
          </div>
        ) : !hasStatus ? (
          <p className="text-[var(--muted-foreground)]">
            No status yet. It fills in after the tracker's next run, or press Re-roll or Edit.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              {values.Tier && (
                <div className="text-sm font-semibold leading-tight text-[var(--foreground)]">{values.Tier}</div>
              )}
              {values.Phase && <div className="font-medium text-[var(--primary)]">{values.Phase}</div>}
              {progress && (
                <div className="flex gap-0.5" aria-label={`Phase ${progress.current} of ${progress.total}`}>
                  {Array.from({ length: progress.total }, (_, index) => (
                    <span
                      key={index}
                      className={cn(
                        "h-1.5 flex-1 rounded-sm",
                        index < progress.current ? "bg-[var(--primary)]" : "bg-[var(--muted)]",
                      )}
                    />
                  ))}
                </div>
              )}
              {values["Phase Description"] && (
                <p className="leading-relaxed text-[var(--foreground)]/85">{values["Phase Description"]}</p>
              )}
            </div>

            {(values["Next Phase"] || values["Next Phase Description"]) && (
              <div className="rounded-md border border-[var(--border)] bg-[var(--muted)]/30 p-2">
                <div className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  Next
                </div>
                {values["Next Phase"] && <div className="font-medium">{values["Next Phase"]}</div>}
                {values["Next Phase Description"] && (
                  <p className="leading-relaxed text-[var(--muted-foreground)]">{values["Next Phase Description"]}</p>
                )}
              </div>
            )}

            <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
              {(["Last Beat", "Modification Goal", "Resistance"] as const).map((name) =>
                values[name] ? (
                  <div key={name} className="contents">
                    <dt className="text-[var(--muted-foreground)]">{name}</dt>
                    <dd
                      className={cn(
                        "text-[var(--foreground)]",
                        name === "Resistance" && resisting && "font-semibold text-[var(--destructive,#e5484d)]",
                      )}
                    >
                      {values[name]}
                    </dd>
                  </div>
                ) : null,
              )}
            </dl>
          </>
        )}
      </div>
    </ChatControlWindow>
  );
}
