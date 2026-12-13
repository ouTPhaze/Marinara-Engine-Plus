// ──────────────────────────────────────────────
// Plus patch: Advanced CYOA
// Per-chat rules for the stock CYOA agent (chat metadata `advancedCyoa`): an exact number of choices,
// a standing direction for each choice slot ("friendly", "submissive", ...), a style note for all of them,
// and a length. The server turns these into an <advanced_cyoa_rules> block in the CYOA agent's turn
// (normal generation and re-rolls alike). Presets are saved in the synced UI settings (`advancedCyoaPresets`).
// ──────────────────────────────────────────────

export const ADVANCED_CYOA_METADATA_KEY = "advancedCyoa";
export const ADVANCED_CYOA_MIN_CHOICES = 1;
export const ADVANCED_CYOA_MAX_CHOICES = 8;
const MAX_TEXT = 500;

export type AdvancedCyoaLength = "default" | "short" | "medium" | "long";

export interface AdvancedCyoaSettings {
  /** Off = the stock CYOA agent behaves exactly as upstream ships it. */
  enabled: boolean;
  /** Exact number of choices to generate. */
  count: number;
  /** One standing direction per choice slot; blank = the model's pick. Always ADVANCED_CYOA_MAX_CHOICES long. */
  slots: string[];
  /** Applies to every choice (tone, POV, things to avoid...). */
  style: string;
  length: AdvancedCyoaLength;
}

export interface AdvancedCyoaPreset {
  id: string;
  name: string;
  settings: AdvancedCyoaSettings;
}

export const DEFAULT_ADVANCED_CYOA_SETTINGS: AdvancedCyoaSettings = {
  enabled: false,
  count: 4,
  slots: Array.from({ length: ADVANCED_CYOA_MAX_CHOICES }, () => ""),
  style: "",
  length: "default",
};

const LENGTHS: readonly AdvancedCyoaLength[] = ["default", "short", "medium", "long"];

function text(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MAX_TEXT) : "";
}

export function readAdvancedCyoaSettings(value: unknown): AdvancedCyoaSettings {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const count = Number(raw.count);
  const rawSlots = Array.isArray(raw.slots) ? raw.slots : [];
  return {
    enabled: raw.enabled === true,
    count: Number.isFinite(count)
      ? Math.min(ADVANCED_CYOA_MAX_CHOICES, Math.max(ADVANCED_CYOA_MIN_CHOICES, Math.round(count)))
      : DEFAULT_ADVANCED_CYOA_SETTINGS.count,
    slots: Array.from({ length: ADVANCED_CYOA_MAX_CHOICES }, (_, i) => text(rawSlots[i])),
    style: text(raw.style),
    length: LENGTHS.includes(raw.length as AdvancedCyoaLength) ? (raw.length as AdvancedCyoaLength) : "default",
  };
}

export function readAdvancedCyoaPresets(value: unknown): AdvancedCyoaPreset[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const preset = entry as Record<string, unknown>;
    const name = typeof preset.name === "string" ? preset.name.trim().slice(0, 80) : "";
    const id = typeof preset.id === "string" && preset.id ? preset.id : "";
    if (!name || !id) return [];
    return [{ id, name, settings: readAdvancedCyoaSettings(preset.settings) }];
  });
}

const LENGTH_RULES: Record<Exclude<AdvancedCyoaLength, "default">, string> = {
  short: "Keep each choice's text to one short sentence.",
  medium: "Make each choice's text 1-2 sentences.",
  long: "Make each choice's text a fuller 2-4 sentence action/dialogue beat.",
};

/** The prompt block for the CYOA agent's turn, or "" when Advanced CYOA is off for the chat. */
export function buildAdvancedCyoaBlock(value: unknown): string {
  const settings = readAdvancedCyoaSettings(value);
  if (!settings.enabled) return "";
  const lines = [
    "<advanced_cyoa_rules>",
    "The player configured these rules for the choices. They OVERRIDE any conflicting count, length or style instruction above.",
    `- Return EXACTLY ${settings.count} choice${settings.count === 1 ? "" : "s"} in the "choices" array, in this order:`,
  ];
  for (let i = 0; i < settings.count; i += 1) {
    const direction = settings.slots[i]?.trim();
    lines.push(`  ${i + 1}. ${direction ? direction : "(your pick: make it different from the others)"}`);
  }
  lines.push(
    "- Each numbered choice must clearly follow its direction while still fitting the current scene, characters and the player persona. Reflect the direction in the label.",
  );
  if (settings.style.trim()) lines.push(`- Applies to every choice: ${settings.style.trim()}`);
  if (settings.length !== "default") lines.push(`- ${LENGTH_RULES[settings.length]}`);
  lines.push("</advanced_cyoa_rules>");
  return lines.join("\n");
}
