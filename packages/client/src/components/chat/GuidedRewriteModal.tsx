// ──────────────────────────────────────────────
// Plus patch: Guided Rewrite
// The prompt box behind the Guided Rewrite message button. Sends the instruction to /api/plus/guided-rewrite (which
// saves the rewrite as a new swipe), then reruns the chat's agents for that message so trackers see the new text.
// See shared/src/plus/guided-rewrite.ts.
// ──────────────────────────────────────────────
import { useRef, useState } from "react";
import { PenLine } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import type { GuidedRewriteResponse } from "@marinara-engine/shared";
import { api } from "../../lib/api-client";
import { chatKeys } from "../../lib/chat-keys";
import { useGenerate } from "../../hooks/use-generate";
import { useChatStore } from "../../stores/chat.store";
import { Modal } from "../ui/Modal";
import { Spinner } from "../ui/Spinner";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";

const QUICK_IDEAS = [
  "Make it shorter",
  "More detail and description",
  "More brutal and violent",
  "Less purple prose",
  "Change the outcome: ",
  "Different tone: ",
];

export interface GuidedRewriteTarget {
  id: string;
  chatId: string;
  role: string;
  content: string;
}

export function GuidedRewriteModal({ target, onClose }: { target: GuidedRewriteTarget; onClose: () => void }) {
  const qc = useQueryClient();
  const { retryAgents } = useGenerate();
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const preview = target.content
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: chatKeys.messages(target.chatId) }),
      qc.invalidateQueries({ queryKey: [...chatKeys.all, "swipes", target.id] }),
    ]);
  };

  const submit = async () => {
    const text = instruction.trim();
    if (!text || busy) return;
    if (useChatStore.getState().abortControllers.has(target.chatId)) {
      toast.error("Wait for the current generation or agent run to finish first.");
      return;
    }
    setBusy(true);
    let result: GuidedRewriteResponse;
    try {
      result = await api.post<GuidedRewriteResponse>("/plus/guided-rewrite", {
        chatId: target.chatId,
        messageId: target.id,
        instruction: text,
      });
    } catch (error) {
      setBusy(false);
      toast.error(error instanceof Error && error.message ? error.message : "Guided Rewrite failed");
      return;
    }
    await refresh();
    onClose();

    const types = result.rerunAgentTypes;
    if (!result.rerunForMessageId || types.length === 0) {
      toast.success("Rewritten. The original is one swipe back.");
      return;
    }
    toast.success(`Rewritten. Rerunning ${types.length} agent${types.length === 1 ? "" : "s"}…`);
    try {
      const ok = await retryAgents(
        target.chatId,
        types,
        result.rerunIsLatest ? undefined : { forMessageId: result.rerunForMessageId },
      );
      if (!ok) toast.warning("The rewrite saved, but the agents didn't rerun. Use Rerun trackers to try again.");
    } finally {
      await refresh();
    }
  };

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title="Guided Rewrite"
      width="max-w-lg"
      initialFocusRef={inputRef}
      closeButtonClassName="max-sm:hidden"
      chatFloatingPanel
      closeDisabled={busy}
      footer={
        <>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={!instruction.trim() || busy}
            className={SHEET_BUTTON_PRIMARY}
          >
            {busy ? <Spinner size="sm" /> : <PenLine size="0.875rem" />}
            {busy ? "Rewriting…" : "Rewrite"}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className={SHEET_BUTTON_QUIET}>
            Cancel
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="line-clamp-3 rounded-lg border border-[var(--border)] bg-[var(--muted)]/20 p-2.5 text-xs leading-relaxed text-[var(--muted-foreground)]">
          {preview || "(no text)"}
        </p>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[var(--foreground)]">What should change?</span>
          <textarea
            ref={inputRef}
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                void submit();
              }
            }}
            maxLength={4000}
            rows={4}
            disabled={busy}
            placeholder="e.g. She doesn't forgive him; she draws the knife instead. Keep the rest."
            className="min-h-24 w-full resize-y rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-3 text-sm leading-relaxed text-[var(--foreground)] outline-none max-sm:text-base placeholder:text-[var(--muted-foreground)]/50 focus:border-[var(--primary)]/45 focus:ring-1 focus:ring-[var(--primary)]/25"
          />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_IDEAS.map((idea) => (
            <button
              key={idea}
              type="button"
              disabled={busy}
              onClick={() => {
                setInstruction((current) => (current.trim() ? `${current.trim()} ${idea}` : idea));
                inputRef.current?.focus();
              }}
              className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[0.6875rem] text-[var(--muted-foreground)] transition-colors hover:border-[var(--primary)]/45 hover:text-[var(--foreground)]"
            >
              {idea.replace(/: $/, "…")}
            </button>
          ))}
        </div>
        <p className="text-[0.625rem] text-[var(--muted-foreground)]/70">
          Saved as a new swipe, so the original is one swipe back. Agents rerun afterwards
          {target.role === "user" ? " for the reply that follows" : ""}. Ctrl+Enter to send. Model and prompt: Agents →
          Guided Rewrite.
        </p>
      </div>
    </Modal>
  );
}
