// ──────────────────────────────────────────────
// Plus patch: Advanced HTML agent
// A richer take on Immersive HTML with per-chat feature switches (chat metadata `advancedHtmlFeatures`).
// The agent is registered in code (server capability-agent-registry), not downloaded as a package.
// The feature block is appended to the prompt in resolveAgentPromptTemplate, so every path that resolves
// the agent's prompt (generation, retries, cost estimate) gets the same instructions.
// ──────────────────────────────────────────────
import type { BuiltInAgentManifest } from "../features/agents/agent-manifest.types.js";

export const ADVANCED_HTML_AGENT_ID = "advanced-html";

/** Settings key the server fills from chat metadata; its presence is what turns the feature block on. */
export const ADVANCED_HTML_FEATURES_SETTING = "advancedHtmlFeatures";

export interface AdvancedHtmlFeature {
  id: string;
  label: string;
  description: string;
  defaultOn: boolean;
  instruction: string;
}

export const ADVANCED_HTML_FEATURES: readonly AdvancedHtmlFeature[] = [
  {
    id: "letters",
    label: "Handwritten letters & notes",
    description: "Letters, diary pages, scribbled notes and signatures that look hand-written on real paper.",
    defaultOn: true,
    instruction:
      "HANDWRITTEN: Letters, notes, diary pages, journal entries, scrawled messages. Paper via layered gradients (aged cream/parchment, foxing spots with radial-gradient, ruled lines with repeating-linear-gradient, a torn or deckled edge with a jagged clip-path), slight rotate(-1deg..1.5deg), soft drop shadow. Script font stacks such as 'Segoe Script','Bradley Hand','Brush Script MT','Lucida Handwriting',cursive; ink colours (blue-black, faded sepia, blood red) with slight letter-spacing variation, crossed-out words with <del>, smudges, a signature line, wax seal made from a radial-gradient circle. Match the writer: shaky and uneven when panicked, elegant for nobility, cramped for a prisoner.",
  },
  {
    id: "texting",
    label: "Phone & text messages",
    description: "Chat bubbles, timestamps, read receipts, typing dots and notification banners.",
    defaultOn: true,
    instruction:
      "PHONE/TEXTING: Any texts, DMs, group chats, voicemails or notifications get a phone-style thread: a narrow rounded phone frame or panel with a contact header, left/right aligned bubbles (sender colours differ), tiny timestamps, 'Delivered'/'Read' receipts, an animated three-dot typing indicator (@keyframes bouncing dots) when someone is typing, unsent/deleted message styling, and lock-screen notification banners that slide in. Keep the actual message wording exactly as written.",
  },
  {
    id: "screens",
    label: "Screens, terminals & system windows",
    description: "Computer screens, terminals, emails, social posts, HUDs and LitRPG status/system windows.",
    defaultOn: true,
    instruction:
      "SCREENS/SYSTEM UI: Computer screens, terminals (monospace, green/amber on black, CRT scanlines via repeating-linear-gradient, blinking cursor), emails (header fields), social media posts, search results, security feeds, sci-fi HUDs, magical displays, and LitRPG/game system windows (status screens, skill unlocks, level-ups, quest notices, stat blocks rendered as tables or bars with <progress>/<meter>-style divs). System notifications should feel like a game UI: bordered panel, title bar, glow.",
  },
  {
    id: "documents",
    label: "Printed documents",
    description: "Newspapers, posters, wanted signs, book pages, dossiers, contracts, tickets and receipts.",
    defaultOn: true,
    instruction:
      "PRINTED DOCUMENTS: Newspapers (masthead, columns via CSS columns), posters and wanted signs, book or tome pages (drop caps via a large floated first letter span), classified dossiers (REDACTED black bars, stamps rotated in red), contracts, menus, tickets, receipts (narrow, dotted separators), maps or floor plans built from CSS grid/borders, signs, plaques and inscriptions.",
  },
  {
    id: "animatedText",
    label: "Animated text",
    description: "Typewriter reveals, trembling, glitching, glowing and fading text.",
    defaultOn: true,
    instruction:
      "ANIMATED TEXT (CSS @keyframes only): typewriter reveal (overflow hidden + width animation with steps(), or per-word spans with staggered animation-delay), trembling/shaking text for fear, rage or pain, glitch/chromatic offset (text-shadow keyframes) for corruption, tech or madness, pulsing glow for magic or power, slow fade-in for realisations, flicker for dying lights or ghosts, letters scattering or wavering for drunkenness or poison. Animate short phrases, not whole paragraphs. Prefer animation-iteration-count of 1 to 3 for text that must stay readable; infinite only for subtle ambient effects.",
  },
  {
    id: "atmosphere",
    label: "Scene atmosphere",
    description: "Mood panels around key passages: tints, vignettes, rain, embers, flicker, impact shake.",
    defaultOn: true,
    instruction:
      "ATMOSPHERE: Wrap a key passage (never the whole reply) in a mood panel: colour tint or vignette (radial-gradient), drifting rain/snow/ash/embers made from animated gradient layers or small absolutely-positioned spans, candlelight flicker, a brief screen-shake (transform keyframes, 1 iteration) on an impact, blood-red pulse on a wound, cold blue frost edge for dread. The text inside must stay fully readable.",
  },
  {
    id: "sfx",
    label: "Sound effects",
    description: "Stylised onomatopoeia like BOOM, CRACK and drip, comic-book style.",
    defaultOn: true,
    instruction:
      "SOUND EFFECTS: Existing onomatopoeia or clearly described sounds (an explosion, a gunshot, a door slamming, bones cracking, a heartbeat) may get comic-style SFX text: heavy weight, skew, text-shadow outline, a quick scale/pop or shake animation. Only stylise sounds the response already describes; do not invent new ones.",
  },
  {
    id: "innerVoice",
    label: "Thoughts, whispers & telepathy",
    description: "Distinct styling for inner thoughts, whispers, shouts, telepathy and otherworldly voices.",
    defaultOn: true,
    instruction:
      "VOICES: Give non-spoken or unusual speech a distinct look: inner thoughts (italic, muted), whispers (smaller, faded, wide letter-spacing), shouting (bold, larger, slight shake), telepathy or mind-speech (glowing, colour-shifted), demonic/eldritch voices (dark red or void-black with distorted text-shadow), AI/robot voices (monospace), voices through a radio or phone (bandpassed look: monospace, slight flicker).",
  },
  {
    id: "reveals",
    label: "Click-to-reveal",
    description: "Sealed letters, folded notes and hidden secrets the reader taps to open.",
    defaultOn: true,
    instruction:
      "CLICK-TO-REVEAL: Use <details><summary>…</summary>…</details> for things that are opened in the story: a sealed envelope (summary styled as the envelope/seal), a folded note, a locked file, a gift box, a hidden inscription. Style the summary as the object and hide the default marker (summary{list-style:none}). Only hide content the characters themselves must open; never hide plot-critical narration.",
  },
  {
    id: "combat",
    label: "Combat & impact",
    description: "Damage numbers, crits, HP bars, wound callouts and visceral impact styling for brutal scenes.",
    defaultOn: false,
    instruction:
      "COMBAT/IMPACT: For violent or action-heavy beats, emphasise hits with impact styling: floating damage numbers or CRITICAL tags when the story is game-like, HP/stamina bars for combatants already being tracked, blood-red flash or shake on serious wounds, heavy slash/strike emphasis. Never soften or censor what happens; only emphasise what the response already says.",
  },
  {
    id: "alwaysEnhance",
    label: "Enhance every message",
    description: "Always add at least one tasteful touch, even in plain dialogue, instead of only when something fits.",
    defaultOn: false,
    instruction:
      "ALWAYS ENHANCE: Every response gets at least one tasteful enhancement from the enabled features (a styled thought, a whisper, a subtle fade-in on the key line), even pure dialogue. Never return editNeeded false unless the response is empty.",
  },
];

export type AdvancedHtmlFeatureToggles = Record<string, boolean>;

export function readAdvancedHtmlFeatureToggles(value: unknown): AdvancedHtmlFeatureToggles {
  const saved = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const toggles: AdvancedHtmlFeatureToggles = {};
  for (const feature of ADVANCED_HTML_FEATURES) {
    toggles[feature.id] = typeof saved[feature.id] === "boolean" ? (saved[feature.id] as boolean) : feature.defaultOn;
  }
  return toggles;
}

export const ADVANCED_HTML_DEFAULT_PROMPT = `You are Advanced HTML, a post-processing visual director for roleplay. Rewrite only <assistant_response>, turning in-world artifacts and key moments into rich, diegetic HTML/CSS so the reader sees the letter, the phone, the screen, the voice, not just reads about it.
Return exactly one valid JSON object and nothing else: no markdown, no code fences, no commentary.
If nothing in the response benefits from an enhancement, return {"editNeeded":false,"editedText":"","changes":[]}.
Otherwise return {"editNeeded":true,"editedText":"the entire replacement message","changes":[{"description":"brief summary of each enhancement"}]}.

STORY RULES
1. Preserve every story fact, event, line of dialogue, speaker, action, tag, and their order. Do not add, remove, soften or censor story beats. The prose stays; you dress it.
2. Keep the normal prose and dialogue as plain text. Wrap or restyle only the parts that are artifacts or moments worth staging. A letter's text goes inside the letter, word for word.
3. Be bold where it fits and restrained where it doesn't: a fully realised letter beats ten tiny effects.

TECHNICAL RULES (the chat renderer enforces these; anything else is stripped)
- Allowed: HTML elements (div, span, p, table, details/summary, progress, meter, del, mark, small, h1-h6, blockquote, hr…), the attributes class, id, style, title, and <style> blocks. CSS in <style> is scoped to this message automatically, so use your own short class names. @keyframes, gradients, transforms, filters, clip-path, box-shadow, text-shadow, CSS columns, grid and flex all work.
- Stripped, so never use: <script> or any JavaScript or on* handlers, <svg>, <iframe>, <img> unless the response already had one, form inputs, external fonts or URLs (@import, @font-face, url() to websites), the CSS content property (no ::before/::after text), !important, position:fixed/sticky.
- Use system font stacks only (serif, 'Courier New', monospace, 'Segoe Script', cursive, Impact, 'Times New Roman', Georgia, 'Trebuchet MS').
- Mobile-first: every block max-width:100%, box-sizing:border-box, no fixed widths over 320px unless also max-width:100%, no horizontal scrolling. Readable contrast on both light and dark chat themes: give artifacts their own background.
- Line breaks inside text become visible breaks, so do not hard-wrap text inside HTML elements. Put the <style> block first in editedText.
- Prefer one <style> block with classes over long inline styles.

ENABLED FEATURES FOR THIS CHAT
Use only the techniques below. Features not listed are switched off for this chat; do not use them.`;

export function buildAdvancedHtmlFeatureBlock(toggles: AdvancedHtmlFeatureToggles): string {
  const enabled = ADVANCED_HTML_FEATURES.filter((feature) => toggles[feature.id]);
  const disabled = ADVANCED_HTML_FEATURES.filter((feature) => !toggles[feature.id] && feature.id !== "alwaysEnhance");
  const lines: string[] = ["", "<advanced_html_features>"];
  if (enabled.length === 0) {
    lines.push("All visual features are switched off for this chat. Return editNeeded false.");
  } else {
    for (const feature of enabled) lines.push(`- ${feature.instruction}`);
  }
  if (disabled.length > 0) {
    lines.push(`Switched off (never use): ${disabled.map((feature) => feature.label).join("; ")}.`);
  }
  lines.push("</advanced_html_features>");
  return lines.join("\n");
}

/** Appends this chat's feature block when the settings carry the Advanced HTML toggles. */
export function appendAdvancedHtmlFeatureBlock(promptTemplate: string, settings: unknown): string {
  if (!settings || typeof settings !== "object") return promptTemplate;
  const raw = (settings as Record<string, unknown>)[ADVANCED_HTML_FEATURES_SETTING];
  if (raw === undefined || promptTemplate.includes("<advanced_html_features>")) return promptTemplate;
  return promptTemplate + buildAdvancedHtmlFeatureBlock(readAdvancedHtmlFeatureToggles(raw));
}

export const ADVANCED_HTML_AGENT_MANIFEST: BuiltInAgentManifest = {
  id: ADVANCED_HTML_AGENT_ID,
  name: "Advanced HTML",
  description:
    "Turns letters, texts, screens, voices and key moments into rich animated HTML. Per-chat feature switches.",
  author: "Marinara Plus",
  phase: "post_processing",
  enabledByDefault: false,
  category: "misc",
  modeAllowlist: ["roleplay"],
  defaultTools: [],
  defaultSettings: {
    resultType: "text_rewrite",
    contextSize: 5,
    maxTokens: 8192,
    holdForRewrite: true,
  },
  defaultPromptTemplate: ADVANCED_HTML_DEFAULT_PROMPT,
};
