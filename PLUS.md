# Marinara Engine Plus

A fork of [Pasta-Devs/Marinara-Engine](https://github.com/Pasta-Devs/Marinara-Engine) `staging`, with a few patches on top.

## Branches and remotes

- `upstream` = Pasta-Devs/Marinara-Engine (where updates come from)
- `origin` = ouTPhaze/Marinara-Engine-Plus (backup of this fork)
- `plus` = upstream `staging` + the patches below. **Stay on this branch.**

## Launching

Use **`Start Plus.bat`**. If Marinara is already running it just opens the browser. Otherwise it checks whether the code changed since the last build (`plus-needs-rebuild.mjs`, which reads git's files directly), forces a rebuild if so, and launches through `Start - logged.bat`, so every run leaves a log in `logs/`.

## Updating

1. Close Marinara.
2. Run `Update Plus.bat`. It fetches upstream `staging` and shows the incoming commits, flagging any that touch launcher/updater/install/dependency files (`.bat`/`.ps1`/`.sh`, `scripts/` except tests, `win/`, `patches/`, `package.json`, pnpm files, `updates.routes.ts`, Dockerfiles). It merges only after you press **Y**; **N** changes nothing. Then it runs Marinara's data-format check and snapshot, merges, then pushes `plus` to the fork.
   On a conflict it undoes the merge and changes nothing.
3. Launch with `start.bat`. (Updater forces the rebuild, since start.bat's own stale-build check doesn't fire on this install. After changing code by hand, launch with `Start - rebuild local.bat` instead.)
   `.env` has `AUTO_UPDATE_ENABLED=false`, so start.bat never resets the branch.

Do **not** use the in-app updater on this branch. (It refuses to run on a non-main/staging branch anyway.)

## Patches

(The old local CYOA Guided reroll patch was dropped on 2026-12-08: upstream shipped it as Guided re-roll, #10425.)

### Chats button beside Home
The top bar's Chats button sits next to Home (left group) instead of leading the panel buttons. Small edit in `packages/client/src/components/layout/TopBar.tsx`: on phones and the compact header too, it stays a visible button beside Home instead of a row in the More menu.

### Unleashed mode (`MARINARA_UNLEASHED=true` in `.env`)
One switch that removes the training wheels. Set it to `false` (or delete the line) and restart to get stock behaviour back.
When it's on:

- `ENABLE_EXTERNAL_EXTENSIONS`, `CUSTOM_TOOL_SCRIPT_ENABLED` and `ENABLE_CUSTOM_AGENT_REPOS` all count as on.
- Professor Mari's Personal Extensions may use `full_page_access`: they run as a normal script in the page and can call Marinara's own API (chats, generation, agents).
- Mari's extension creates/updates are approved and enabled automatically.
- Mari may edit External Extensions and set `enabled`/`approvedHash` through raw DB actions.
- Executable custom tools Mari writes (script/webhook) are no longer forced disabled or stripped of hidden chat context.
- Mari may edit agent Home widgets.
- Mari's prompt gets an "UNLEASHED MODE" block telling her these rules override her skills.

These stay locked on purpose: Mari can't edit Models/Connections (stored API keys) or push notifications.
Server-runtime extensions still can't run on Windows (Marinara has no OS sandbox there, and their API has no chat/LLM access anyway), so use client extensions with `full_page_access`.

Code: every change is gated on `isUnleashedEnabled()` (`packages/server/src/config/runtime-config.ts`) so merges stay small:
`personal-extension-storage.service.ts`, `mari-db.service.ts`, `workspace-agent.service.ts`.

**Risk:** with this on, anything Mari or an extension writes runs with full access to the Marinara page and API. Don't import random extensions while it's on.

## Advanced HTML agent
New Roleplay misc agent `advanced-html`, registered in code (not a downloaded package) in
`server/src/services/capability-packages/capability-agent-registry.service.ts`.
- Definition, feature list, default prompt and prompt builder: `packages/shared/src/plus/advanced-html.ts`.
- Per-chat feature switches live in chat metadata `advancedHtmlFeatures` (feature id -> bool; missing ids use defaults),
  shown in its card in Chat Settings -> Agents (`client/.../agents/AdvancedHtmlSettings.tsx`).
- The server copies the switches into the agent's settings (`applyAdvancedHtmlChatSettings` in
  `prose-guardian-settings.ts`); `resolveAgentPromptTemplate` (shared `types/agent.ts`) appends the
  `<advanced_html_features>` block, so generation, retries and cost estimates all see it.
- Joins the built-in rewrite pipeline next to Prose Guardian / Continuity / Immersive HTML (shared hold-for-rewrite,
  merged editor request, held message + show-original in `use-generate.ts`).
- Message HTML limits it is written for: no JS, SVG, CSS `content:`, external fonts/URLs or `!important`;
  `<style>` + `@keyframes` and `<details>` work.

## Advanced CYOA + always-visible re-roll

Extends the stock CYOA agent (still type `cyoa`, so every upstream CYOA path keeps working) instead of adding a new agent.

- **Always-visible bar**: `client/src/components/chat/CyoaChoices.tsx` no longer hides when there are no choices. If the CYOA agent is on in the chat (`enableAgents` + `activeAgentIds` has `cyoa`) and the last message is the AI's, the bar stays with Re-roll / Guided / Advanced and a "No choices this time" line (re-roll disabled while agents are still running for that chat). Fixes a failed CYOA run leaving no way to retry.
- **Advanced button** opens `AdvancedCyoaPanel.tsx`: on/off per chat, exact choice count (1-8), a direction per choice slot (with suggestions), a style note for all choices, length. Saved in chat metadata `advancedCyoa`. "Save & re-roll" applies it immediately.
- **Presets**: ui.store `advancedCyoaPresets` (persisted + synced, so they follow you across devices). Loading a preset turns Advanced on.
- **Prompt**: `shared/src/plus/advanced-cyoa.ts` `buildAdvancedCyoaBlock` → `<advanced_cyoa_rules>`; set as `agentContext.memory._advancedCyoa` in `generate.routes.ts` (CYOA block) and `generate/retry-agents-route.ts` (re-rolls); pushed into the turn in `agent-executor.ts` right before `<cyoa_guidance>`, so a Guided re-roll still stacks on top.
- After merges: if upstream moves the `_lastCyoaChoices` injection or the `if (choices.length === 0) return null` line, re-apply there.

## Guided Rewrite agent

Replaces Professor Mari's old custom agent (type `custom-guided-rewrite`, a `/rewrite <n>: ...` slash command) and her
"Rewrite Helper" panel extension (`mari-rewrite-helper`); both are deleted on startup by
`server/src/services/plus/remove-legacy-guided-rewrite.ts` (startup phase `plus.legacy-guided-rewrite`).

- **Button**: "Guided Rewrite" (pen icon) on every message's action bar, roleplay (`ChatMessage.tsx`) and conversation
  (`ConversationMessageActions.tsx`). Action id `guidedRewrite`, pinned after Regenerate by default; pins saved before it
  existed get it added once (`lib/message-action-pins.ts`), and unpinning stores a `!guidedRewrite` marker so it stays in More.
- **Prompt box**: `components/chat/GuidedRewriteModal.tsx` — instruction, quick-idea chips, Ctrl+Enter.
- **Agent**: built-in manifest `guided-rewrite` in `shared/src/plus/guided-rewrite.ts`, registered in
  `capability-agent-registry.service.ts` beside Advanced HTML. `execution: "host"`, so it shows in Agents (model, prompt,
  `contextSize` 12, `maxTokens` 8192, `temperature` 0.7, `rerunAgents` true) but never runs in the generation pipeline.
  No model picked → the default agents model.
- **Route**: `POST /api/plus/guided-rewrite { chatId, messageId, instruction }` (`server/src/routes/plus-guided-rewrite.routes.ts`):
  sends the agent prompt + the last `contextSize` visible messages + the target + instruction, saves the result with
  `chats.addSwipe` (new active swipe; the original is one swipe back), and returns which agents to rerun.
- **Agent rerun**: the client then calls `retryAgents` (same as Rerun trackers) for the target, or for the next assistant
  reply when a user message was rewritten (none after it → no rerun). `forMessageId` only when it isn't the latest reply.
  Reruns the chat's active agents except pre-generation ones, host/feature agents, text-rewrite agents (Prose Guardian,
  Continuity, Immersive/Advanced HTML, custom `text_rewrite`), Illustrator, and CYOA unless it is the latest reply.

## Story Progress window

The user's "Story Progress Tracker" custom agent (custom_tracker_update; fields Tier, Phase, Phase Description, Next Phase,
Next Phase Description, Last Beat, Modification Goal, Resistance) gets its own chat control window:
`client/src/components/chat/StoryProgressWindow.tsx`, mounted in `ChatRoleplaySurface.tsx` beside the Tracker window.

- Bubble in the top-right control row (slot = package toolbars + 3); opens a window, minimizing folds it back. Phones get a sheet.
- Shows only when the chat has agents on and the agent active. The agent is found by name (case-insensitive) or
  `plusStoryProgress: true` in its settings, so it survives a rename if that flag is set.
- Shows Tier, Phase (with a segment bar parsed from "Phase n/m"), descriptions, next phase, last beat, goal, resistance
  (red dot on the bubble when resistance isn't "none").
- Edit rewrites those fields in `playerStats.customTrackerFields` (other custom tracker fields are kept);
  Re-roll runs `retryAgents(chatId, [agentType])`.
- The agent itself (prompt + structure) is unchanged and still edited in Agents.
