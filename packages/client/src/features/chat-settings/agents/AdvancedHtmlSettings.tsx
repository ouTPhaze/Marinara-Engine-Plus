// Plus patch: Advanced HTML's per-chat feature switches, shown in the agent's card in Chat Settings → Agents.
import { ADVANCED_HTML_FEATURES, readAdvancedHtmlFeatureToggles } from "@marinara-engine/shared";
import { AgentSettingsToggle } from "../../../components/chat/AgentSettingsControls";

export function AdvancedHtmlSettings({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (next: Record<string, boolean>) => void;
}) {
  const toggles = readAdvancedHtmlFeatureToggles(value);
  const enabledCount = ADVANCED_HTML_FEATURES.filter((feature) => toggles[feature.id]).length;
  const setAll = (on: boolean) =>
    onChange(Object.fromEntries(ADVANCED_HTML_FEATURES.map((feature) => [feature.id, on])));
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
          Features · {enabledCount}/{ADVANCED_HTML_FEATURES.length} on
        </p>
        <div className="flex gap-1">
          <button
            type="button"
            className="rounded px-2 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] hover:text-[var(--foreground)]"
            onClick={() => setAll(true)}
          >
            All on
          </button>
          <button
            type="button"
            className="rounded px-2 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] hover:text-[var(--foreground)]"
            onClick={() => setAll(false)}
          >
            All off
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ADVANCED_HTML_FEATURES.map((feature) => (
          <AgentSettingsToggle
            key={feature.id}
            label={feature.label}
            description={feature.description}
            enabled={toggles[feature.id] === true}
            onToggle={() => onChange({ ...toggles, [feature.id]: !toggles[feature.id] })}
          />
        ))}
      </div>
    </div>
  );
}
