// ──────────────────────────────────────────────
// Plus patch: Advanced CYOA panel
// Edits a chat's Advanced CYOA rules (exact choice count, a standing direction per choice slot, a style note,
// length) and the saved presets. Shown in a modal from the CYOA choices bar.
// ──────────────────────────────────────────────
import { useState } from "react";
import { Save, Trash2 } from "lucide-react";
import {
  ADVANCED_CYOA_MAX_CHOICES,
  ADVANCED_CYOA_MIN_CHOICES,
  readAdvancedCyoaSettings,
  type AdvancedCyoaLength,
  type AdvancedCyoaPreset,
  type AdvancedCyoaSettings,
} from "@marinara-engine/shared";
import { AgentSettingsToggle } from "./AgentSettingsControls";
import { generateClientId } from "../../lib/utils";

const SLOT_SUGGESTIONS = [
  "Friendly",
  "Flirty",
  "Submissive",
  "Dominant",
  "Defiant",
  "Cautious",
  "Bold / reckless",
  "Funny",
  "Sarcastic",
  "Clever / manipulative",
  "Violent",
  "Investigate / ask questions",
  "Advance the plot",
  "Vulnerable / emotional",
  "Walk away",
];

const LENGTH_OPTIONS: Array<{ value: AdvancedCyoaLength; label: string }> = [
  { value: "default", label: "Agent default" },
  { value: "short", label: "Short (1 sentence)" },
  { value: "medium", label: "Medium (1-2 sentences)" },
  { value: "long", label: "Long (2-4 sentences)" },
];

const INPUT =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none max-sm:text-base placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--primary)]/45 focus:ring-1 focus:ring-[var(--primary)]/25";
const SMALL_BUTTON =
  "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[0.625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40";
const LABEL = "text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]";

export function AdvancedCyoaPanel({
  value,
  onChange,
  presets,
  onPresetsChange,
}: {
  value: AdvancedCyoaSettings;
  onChange: (next: AdvancedCyoaSettings) => void;
  presets: AdvancedCyoaPreset[];
  onPresetsChange: (next: AdvancedCyoaPreset[]) => void;
}) {
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [presetName, setPresetName] = useState("");
  const selectedPreset = presets.find((preset) => preset.id === selectedPresetId) ?? null;

  const patch = (partial: Partial<AdvancedCyoaSettings>) => onChange({ ...value, ...partial });
  const setSlot = (index: number, direction: string) =>
    patch({ slots: value.slots.map((slot, i) => (i === index ? direction : slot)) });

  const loadPreset = (id: string) => {
    setSelectedPresetId(id);
    const preset = presets.find((entry) => entry.id === id);
    if (!preset) return;
    setPresetName(preset.name);
    // Loading a preset also switches Advanced CYOA on: that is what a preset is for.
    onChange({ ...readAdvancedCyoaSettings(preset.settings), enabled: true });
  };

  const savePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    const settings = readAdvancedCyoaSettings(value);
    const existing = presets.find((preset) => preset.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      onPresetsChange(presets.map((preset) => (preset.id === existing.id ? { ...preset, name, settings } : preset)));
      setSelectedPresetId(existing.id);
      return;
    }
    const id = generateClientId();
    onPresetsChange([...presets, { id, name, settings }]);
    setSelectedPresetId(id);
  };

  const deletePreset = () => {
    if (!selectedPreset) return;
    onPresetsChange(presets.filter((preset) => preset.id !== selectedPreset.id));
    setSelectedPresetId("");
    setPresetName("");
  };

  const nameMatchesExisting = presets.some((preset) => preset.name.toLowerCase() === presetName.trim().toLowerCase());

  return (
    <div className="flex flex-col gap-3">
      <AgentSettingsToggle
        label="Use Advanced CYOA in this chat"
        description="Exact number of choices and a standing direction for each one. Applies to every new set and every re-roll."
        enabled={value.enabled}
        onToggle={() => patch({ enabled: !value.enabled })}
      />

      {/* Presets */}
      <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] p-2.5">
        <span className={LABEL}>Presets</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={selectedPresetId}
            onChange={(event) => loadPreset(event.target.value)}
            className={`${INPUT} min-w-0 flex-1`}
            aria-label="Load a preset"
          >
            <option value="">{presets.length ? "Load a preset…" : "No presets saved yet"}</option>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name} · {preset.settings.count}
              </option>
            ))}
          </select>
          <button type="button" className={SMALL_BUTTON} onClick={deletePreset} disabled={!selectedPreset}>
            <Trash2 size="0.625rem" />
            Delete
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={presetName}
            onChange={(event) => setPresetName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") savePreset();
            }}
            maxLength={80}
            placeholder="Preset name"
            className={`${INPUT} min-w-0 flex-1`}
          />
          <button type="button" className={SMALL_BUTTON} onClick={savePreset} disabled={!presetName.trim()}>
            <Save size="0.625rem" />
            {nameMatchesExisting ? "Overwrite" : "Save as preset"}
          </button>
        </div>
      </div>

      <div className={value.enabled ? "flex flex-col gap-3" : "pointer-events-none flex flex-col gap-3 opacity-45"}>
        {/* Count + length */}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className={LABEL}>Number of choices</span>
            <div className="flex items-center gap-1">
              {Array.from(
                { length: ADVANCED_CYOA_MAX_CHOICES - ADVANCED_CYOA_MIN_CHOICES + 1 },
                (_, i) => i + ADVANCED_CYOA_MIN_CHOICES,
              ).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => patch({ count: n })}
                  aria-pressed={value.count === n}
                  className={
                    value.count === n
                      ? "h-7 w-7 rounded-md bg-[var(--primary)] text-xs font-semibold text-[var(--primary-foreground)]"
                      : "h-7 w-7 rounded-md text-xs text-[var(--muted-foreground)] ring-1 ring-[var(--border)] hover:text-[var(--foreground)]"
                  }
                >
                  {n}
                </button>
              ))}
            </div>
          </label>
          <label className="flex min-w-40 flex-1 flex-col gap-1">
            <span className={LABEL}>Length</span>
            <select
              value={value.length}
              onChange={(event) => patch({ length: event.target.value as AdvancedCyoaLength })}
              className={INPUT}
            >
              {LENGTH_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Per-slot directions */}
        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>Direction for each choice (blank = model's pick)</span>
          <datalist id="advanced-cyoa-slot-suggestions">
            {SLOT_SUGGESTIONS.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
          {Array.from({ length: value.count }, (_, index) => (
            <div key={index} className="flex items-center gap-2">
              <span className="w-5 shrink-0 text-right text-xs font-semibold text-[var(--muted-foreground)]">
                {index + 1}
              </span>
              <input
                type="text"
                list="advanced-cyoa-slot-suggestions"
                value={value.slots[index] ?? ""}
                onChange={(event) => setSlot(index, event.target.value)}
                maxLength={500}
                placeholder="e.g. friendly response, submissive response, threaten them…"
                className={INPUT}
              />
            </div>
          ))}
        </div>

        <label className="flex flex-col gap-1">
          <span className={LABEL}>Applies to every choice (optional)</span>
          <textarea
            value={value.style}
            onChange={(event) => patch({ style: event.target.value })}
            maxLength={500}
            rows={2}
            placeholder="e.g. Stay in my character's sarcastic voice. Never have me apologise."
            className={`${INPUT} min-h-14 resize-y leading-relaxed`}
          />
        </label>
      </div>
    </div>
  );
}
